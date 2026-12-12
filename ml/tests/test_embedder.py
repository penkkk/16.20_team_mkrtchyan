from dataclasses import replace
import subprocess

import grpc
import pytest
from grpc_health.v1 import health_pb2, health_pb2_grpc

from library_ml.adapters.grpc import EmbeddingClient
from library_ml.config import Settings
from library_ml.embedder.server import SERVICE, EmbeddingService, create_server


class Model:
    version = "fixture@revision"

    def validate(self, texts):
        if any(len(text.split()) > 10 for text in texts):
            raise ValueError("Too many tokens")

    def encode(self, texts):
        return [[1.0] + [0.0] * 1023 for _ in texts]


@pytest.fixture
def client(settings):
    server = create_server(settings, Model())
    port = server.add_insecure_port("127.0.0.1:0")
    server.start()
    client = EmbeddingClient(replace(settings, target=f"127.0.0.1:{port}"))
    yield client
    client.close()
    server.stop(0).wait()


def test_real_grpc_transport_and_health(client):
    reply = client.encode(["hello", "world"])
    assert reply.model_version == "fixture@revision"
    assert [len(item.values) for item in reply.embeddings] == [1024, 1024]
    result = health_pb2_grpc.HealthStub(client.channel).Check(
        health_pb2.HealthCheckRequest(service=SERVICE), timeout=5,
    )
    assert result.status == health_pb2.HealthCheckResponse.SERVING


def test_wrong_token(client):
    client.settings = replace(client.settings, token="wrong")
    with pytest.raises(grpc.RpcError) as error:
        client.encode(["hello"])
    assert error.value.code() == grpc.StatusCode.UNAUTHENTICATED


@pytest.mark.parametrize("texts", [[], [""], ["   "], ["x"] * 5, ["word " * 11]])
def test_bad_input(client, texts):
    with pytest.raises(grpc.RpcError) as error:
        client.encode(texts)
    assert error.value.code() == grpc.StatusCode.INVALID_ARGUMENT


def test_busy_model_rejects_without_growing_inference_queue(settings):
    service = EmbeddingService(settings, Model())
    service.lock.acquire()

    class Context:
        def invocation_metadata(self):
            return [("authorization", "Bearer test-token")]

        def abort(self, code, message):
            assert code == grpc.StatusCode.RESOURCE_EXHAUSTED
            raise RuntimeError("busy")

    from library_ml.generated.embedding.v1.embedding_pb2 import EncodeRequest
    with pytest.raises(RuntimeError, match="busy"):
        service.Encode(EncodeRequest(texts=["hello"]), Context())


def test_missing_token_fails_startup(monkeypatch, tmp_path):
    monkeypatch.setenv("ML_ENV_FILE", str(tmp_path / "absent"))
    monkeypatch.delenv("EMBEDDING_SERVICE_TOKEN", raising=False)
    with pytest.raises(ValueError, match="TOKEN"):
        Settings.from_env()


def test_tls_transport_verifies_certificate(settings, monkeypatch, tmp_path):
    cert, key = tmp_path / "server.crt", tmp_path / "server.key"
    subprocess.run([
        "openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
        "-subj", "/CN=localhost", "-addext", "subjectAltName=IP:127.0.0.1,DNS:localhost",
        "-keyout", str(key), "-out", str(cert),
    ], check=True, capture_output=True)
    monkeypatch.setenv("EMBEDDING_TLS_CERT", str(cert))
    monkeypatch.setenv("EMBEDDING_TLS_KEY", str(key))
    monkeypatch.setenv("EMBEDDING_TLS_CA", str(cert))
    settings = replace(settings, tls=True)
    server = create_server(settings, Model())
    credentials = grpc.ssl_server_credentials(((key.read_bytes(), cert.read_bytes()),))
    port = server.add_secure_port("127.0.0.1:0", credentials)
    server.start()
    client = EmbeddingClient(replace(settings, target=f"127.0.0.1:{port}"))
    try:
        assert len(client.encode(["hello"]).embeddings[0].values) == 1024
    finally:
        client.close()
        server.stop(0).wait()

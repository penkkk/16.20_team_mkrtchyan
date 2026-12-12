"""BGE-M3 dense embeddings, one model instance per process."""

import hmac
import logging
import os
import signal
import threading
from concurrent import futures
from pathlib import Path

import grpc
from grpc_health.v1 import health, health_pb2, health_pb2_grpc

from library_ml.config import Settings
from library_ml.generated.embedding.v1 import embedding_pb2, embedding_pb2_grpc

SERVICE = "embedding.v1.EmbeddingService"
LOG = logging.getLogger(__name__)


class DenseModel:
    def __init__(self, settings):
        import torch
        from sentence_transformers import SentenceTransformer

        torch.set_num_threads(int(os.getenv("MODEL_CPU_THREADS", "2")))
        self.settings = settings
        self.model = SentenceTransformer(
            settings.model, revision=settings.revision, device=settings.device,
            trust_remote_code=False,
        )
        self.model.max_seq_length = settings.max_tokens
        if self.model.get_sentence_embedding_dimension() != 1024:
            raise ValueError("The embedding model must return 1024 dimensions")
        self.version = f"bge-m3@{settings.revision}"

    def validate(self, texts):
        for text in texts:
            tokens = self.model.tokenizer.encode(text, add_special_tokens=True, truncation=False)
            if len(tokens) > self.settings.max_tokens:
                raise ValueError("Text exceeds EMBEDDING_MAX_TOKENS; split it into smaller chunks")

    def encode(self, texts):
        return self.model.encode(
            texts, batch_size=self.settings.batch_size,
            normalize_embeddings=True, convert_to_numpy=True,
            show_progress_bar=False,
        )


class EmbeddingService(embedding_pb2_grpc.EmbeddingServiceServicer):
    def __init__(self, settings, model):
        self.settings = settings
        self.model = model
        self.lock = threading.Lock()

    def Encode(self, request, context):
        token = dict(context.invocation_metadata()).get("authorization", "")
        if not hmac.compare_digest(token, f"Bearer {self.settings.token}"):
            context.abort(grpc.StatusCode.UNAUTHENTICATED, "Invalid service token")
        texts = list(request.texts)
        if not texts or len(texts) > self.settings.batch_size:
            context.abort(grpc.StatusCode.INVALID_ARGUMENT, "Invalid batch size")
        if any(not text.strip() or len(text) > 65536 for text in texts):
            context.abort(grpc.StatusCode.INVALID_ARGUMENT, "Empty or oversized text")
        # Bound concurrent inference: a long indexing queue must not exhaust RAM.
        if not self.lock.acquire(blocking=False):
            context.abort(grpc.StatusCode.RESOURCE_EXHAUSTED, "Model is busy; retry later")
        try:
            if not context.is_active():
                context.abort(grpc.StatusCode.CANCELLED, "Request cancelled")
            try:
                self.model.validate(texts)
            except ValueError as exc:
                context.abort(grpc.StatusCode.INVALID_ARGUMENT, str(exc))
            vectors = self.model.encode(texts)
            return embedding_pb2.EncodeResponse(
                model_version=self.model.version,
                embeddings=[embedding_pb2.Embedding(values=vector) for vector in vectors],
            )
        finally:
            self.lock.release()


def create_server(settings, model):
    server = grpc.server(
        futures.ThreadPoolExecutor(max_workers=4),
        options=[("grpc.max_receive_message_length", 1024 * 1024)],
    )
    embedding_pb2_grpc.add_EmbeddingServiceServicer_to_server(
        EmbeddingService(settings, model), server,
    )
    readiness = health.HealthServicer()
    health_pb2_grpc.add_HealthServicer_to_server(readiness, server)
    readiness.set(SERVICE, health_pb2.HealthCheckResponse.SERVING)
    if settings.tls:
        key = Path(os.environ["EMBEDDING_TLS_KEY"]).read_bytes()
        cert = Path(os.environ["EMBEDDING_TLS_CERT"]).read_bytes()
        port = server.add_secure_port(settings.bind, grpc.ssl_server_credentials(((key, cert),)))
    else:
        port = server.add_insecure_port(settings.bind)
    if not port:
        raise RuntimeError(f"Cannot bind embedding server to {settings.bind}")
    return server


def main():
    logging.basicConfig(level=logging.INFO)
    settings = Settings.from_env()
    LOG.info("Loading BGE-M3 revision=%s device=%s", settings.revision, settings.device)
    model = DenseModel(settings)
    server = create_server(settings, model)
    stop = threading.Event()
    for sig in (signal.SIGTERM, signal.SIGINT):
        signal.signal(sig, lambda *_: stop.set())
    server.start()
    LOG.info("Embedding gRPC server ready on %s", settings.bind)
    stop.wait()
    server.stop(grace=15).wait()


if __name__ == "__main__":
    main()

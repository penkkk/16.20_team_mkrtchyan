"""Shared transport, including optional TLS for cross-host connections."""

import os
from pathlib import Path

import grpc

from library_ml.generated.embedding.v1 import embedding_pb2, embedding_pb2_grpc


def channel(settings):
    options = [("grpc.max_receive_message_length", 8 * 1024 * 1024)]
    if settings.tls:
        ca_path = os.getenv("EMBEDDING_TLS_CA")
        ca = Path(ca_path).read_bytes() if ca_path else None
        return grpc.secure_channel(settings.target, grpc.ssl_channel_credentials(ca), options)
    return grpc.insecure_channel(settings.target, options)


class EmbeddingClient:
    def __init__(self, settings):
        self.settings = settings
        self.channel = channel(settings)
        self.stub = embedding_pb2_grpc.EmbeddingServiceStub(self.channel)

    def encode(self, texts):
        return self.stub.Encode(
            embedding_pb2.EncodeRequest(texts=texts),
            metadata=(("authorization", f"Bearer {self.settings.token}"),),
            timeout=self.settings.timeout,
        )

    def close(self):
        self.channel.close()

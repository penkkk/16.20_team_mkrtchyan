"""Docker readiness probe: successful only after the actual model has loaded."""

import os
from dataclasses import replace

from grpc_health.v1 import health_pb2, health_pb2_grpc

from library_ml.adapters.grpc import channel
from library_ml.config import Settings
from library_ml.embedder.server import SERVICE


def main():
    settings = Settings.from_env()
    # A probe inside the container connects to the server's own listener.
    target = os.getenv("EMBEDDING_HEALTH_TARGET", "127.0.0.1:50051")
    with channel(replace(settings, target=target)) as connection:
        result = health_pb2_grpc.HealthStub(connection).Check(
            health_pb2.HealthCheckRequest(service=SERVICE), timeout=5,
        )
        if result.status != health_pb2.HealthCheckResponse.SERVING:
            raise SystemExit(1)


if __name__ == "__main__":
    main()

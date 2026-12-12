"""Environment-based configuration shared by container and native entry points."""

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

MODEL_REVISION = "5617a9f61b028005a4858fdac845db406aefb181"


def load_environment():
    # Explicit file is useful for native execution; Docker supplies env directly.
    path = os.getenv("ML_ENV_FILE")
    if path:
        load_dotenv(path, override=False)
    else:
        load_dotenv(Path(__file__).resolve().parents[2] / ".env", override=False)


def flag(name, default=False):
    value = os.getenv(name, str(default)).lower()
    if value not in {"true", "false", "1", "0"}:
        raise ValueError(f"{name} must be true or false")
    return value in {"true", "1"}


@dataclass(frozen=True)
class Settings:
    target: str
    bind: str
    token: str
    tls: bool
    model: str
    revision: str
    device: str
    batch_size: int
    max_tokens: int
    timeout: float

    @classmethod
    def from_env(cls):
        load_environment()
        value = cls(
            target=os.getenv("EMBEDDING_GRPC_TARGET", "127.0.0.1:50051"),
            bind=os.getenv("EMBEDDING_GRPC_BIND", "0.0.0.0:50051"),
            token=os.getenv("EMBEDDING_SERVICE_TOKEN", ""),
            tls=flag("EMBEDDING_TLS_ENABLED"),
            model=os.getenv("MODEL_PATH", "BAAI/bge-m3"),
            revision=os.getenv("MODEL_REVISION", MODEL_REVISION),
            device=os.getenv("MODEL_DEVICE", "cpu"),
            batch_size=int(os.getenv("EMBEDDING_BATCH_SIZE", "4")),
            max_tokens=int(os.getenv("EMBEDDING_MAX_TOKENS", "1024")),
            timeout=float(os.getenv("EMBEDDING_TIMEOUT_SECONDS", "120")),
        )
        if not value.token:
            raise ValueError("EMBEDDING_SERVICE_TOKEN is required")
        if not value.revision or value.device not in {"cpu", "cuda", "mps"}:
            raise ValueError("Set MODEL_REVISION and MODEL_DEVICE=cpu/cuda/mps")
        if value.batch_size < 1 or not 8 <= value.max_tokens <= 8192 or value.timeout <= 0:
            raise ValueError("Invalid embedding batch size, token limit or timeout")
        return value

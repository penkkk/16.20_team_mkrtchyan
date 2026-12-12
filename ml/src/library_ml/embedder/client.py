"""A small real gRPC client for native/container smoke checks."""

import argparse
import json

from library_ml.adapters.grpc import EmbeddingClient
from library_ml.config import Settings


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("text", nargs="+", help="Texts to embed")
    args = parser.parse_args()
    client = EmbeddingClient(Settings.from_env())
    try:
        result = client.encode(args.text)
        print(json.dumps({
            "model_version": result.model_version,
            "count": len(result.embeddings),
            "dimensions": [len(item.values) for item in result.embeddings],
        }))
    finally:
        client.close()


if __name__ == "__main__":
    main()

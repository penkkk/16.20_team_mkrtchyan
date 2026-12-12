"""Exercise a throwaway copy of the complete local stack, including real S3."""

import argparse
import json
import math
import subprocess
import time
import uuid
from pathlib import Path
from urllib.request import urlopen

import boto3
import grpc
import psycopg
from botocore.config import Config
from psycopg.conninfo import conninfo_to_dict

from conftest import pdf_bytes
from library_ml.adapters.grpc import EmbeddingClient
from library_ml.config import MODEL_REVISION, Settings


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--project", required=True)
    args = parser.parse_args()
    if not args.project.startswith("itlib-local-smoke-"):
        raise SystemExit("Use a dedicated itlib-local-smoke-* Compose project")
    root = Path(__file__).resolve().parents[2]
    command = [
        "docker", "compose", "--env-file", "backend/.env", "-p", args.project,
        "-f", "docker-compose.yml", "-f", "ml/tests/local-stack.yml",
    ]

    def compose(*arguments):
        return subprocess.check_output(command + list(arguments), cwd=root, text=True)

    def port(service, container_port):
        return int(compose("port", service, str(container_port)).strip().rsplit(":", 1)[1])

    config = json.loads(compose("config", "--format", "json"))
    environment = config["services"]["app"]["environment"]
    embedding_env = config["services"]["embedder"]["environment"]
    for path in ("/", "/ping"):
        with urlopen(f"http://127.0.0.1:{port('traefik', 80)}{path}", timeout=10) as reply:
            assert reply.status == 200
    print("Frontend and Go API: OK", flush=True)

    settings = Settings(
        target=f"127.0.0.1:{port('embedder', 50051)}", bind="", tls=False,
        token=embedding_env["EMBEDDING_SERVICE_TOKEN"], model="BAAI/bge-m3",
        revision=MODEL_REVISION, device="cpu", batch_size=4, max_tokens=1024, timeout=120,
    )
    client = EmbeddingClient(settings)
    print("Waiting for the real BGE-M3 endpoint...", flush=True)
    grpc.channel_ready_future(client.channel).result(timeout=1800)
    response = client.encode(["How does PostgreSQL indexing work?"])
    vector = list(response.embeddings[0].values)
    assert len(vector) == 1024 and abs(math.sqrt(sum(v * v for v in vector)) - 1) < 0.001
    print(f"BGE-M3: normalized vector(1024), revision={response.model_version}", flush=True)

    database = conninfo_to_dict(environment["DATABASE_URL"])
    database.update(host="127.0.0.1", port=str(port("postgres", 5432)))
    s3 = boto3.client(
        "s3", endpoint_url=f"http://127.0.0.1:{port('garage', 3900)}",
        region_name=environment.get("S3_REGION", "garage"), aws_access_key_id=environment["GARAGE_DEFAULT_ACCESS_KEY"],
        aws_secret_access_key=environment["GARAGE_DEFAULT_SECRET_KEY"],
        config=Config(signature_version="s3v4", s3={"addressing_style": "path"}),
    )
    key = f"ml-smoke/{uuid.uuid4()}.pdf"
    bucket = environment.get("S3_BOOKS_BUCKET", "books")
    book_id = None
    try:
        s3.put_object(Bucket=bucket, Key=key, Body=pdf_bytes.__wrapped__(), ContentType="application/pdf")
        with psycopg.connect(**database) as conn:
            book_id = conn.execute("""
                INSERT INTO books(title,author,description,access_level,level,topic,book_key,cover_key)
                VALUES ('Smoke test','Test','Test','free','beginner','Test',%s,%s) RETURNING id
            """, (key, key)).fetchone()[0]
        deadline = time.monotonic() + 180
        while time.monotonic() < deadline:
            with psycopg.connect(**database) as conn:
                state, error = conn.execute("SELECT state,error FROM index_jobs WHERE book_id=%s", (book_id,)).fetchone()
            if state == "indexed":
                break
            if state in {"failed", "not_supported"}:
                raise AssertionError(f"Worker failed: {state}, {error}")
            time.sleep(2)
        else:
            raise AssertionError(f"Worker did not finish: {state}, {error}")
        with psycopg.connect(**database) as conn:
            rows = conn.execute("""
                SELECT page_number,vector_dims(embedding),model_version
                FROM book_chunks WHERE book_id=%s ORDER BY page_number
            """, (book_id,)).fetchall()
            assert [row[0] for row in rows] == [1, 2]
            assert all(row[1] == 1024 and row[2] == response.model_version for row in rows)
            hits = conn.execute("""
                SELECT count(*) FROM book_chunks WHERE book_id=%s
                  AND text_search @@ plainto_tsquery('russian','PostgreSQL')
            """, (book_id,)).fetchone()[0]
            assert hits > 0
        print("Garage PDF → queue → worker → 2 source pages and 1024-dimensional vectors + FTS: OK", flush=True)
    finally:
        if book_id:
            with psycopg.connect(**database) as conn:
                conn.execute("DELETE FROM books WHERE id=%s", (book_id,))
        s3.delete_object(Bucket=bucket, Key=key)
        client.close()


if __name__ == "__main__":
    main()

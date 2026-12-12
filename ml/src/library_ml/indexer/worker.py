"""Persistent PDF indexing worker; all durable state is in PostgreSQL."""

import logging
import os
import signal
import threading

import boto3
from botocore.config import Config

from library_ml.adapters.grpc import EmbeddingClient
from library_ml.adapters.jobs import Heartbeat, Jobs, LostLease
from library_ml.config import Settings
from library_ml.indexer.documents import UnsupportedDocument, chunks, extract_pages, load_tokenizer

LOG = logging.getLogger(__name__)


def process(job, jobs, s3, client, tokenizer, settings):
    with Heartbeat(jobs, job) as heartbeat:
        result = s3.get_object(Bucket=os.getenv("S3_BOOKS_BUCKET", "books"), Key=job["book_key"])
        max_bytes = 100 * 1024 * 1024
        with result["Body"] as body:
            if result.get("ContentLength", 0) > max_bytes:
                raise UnsupportedDocument("Document exceeds 100 MiB")
            data = body.read(max_bytes + 1)
        if len(data) > max_bytes:
            raise UnsupportedDocument("Document exceeds 100 MiB")
        pages = extract_pages(data)
        size = int(os.getenv("CHUNK_TOKENS", "512"))
        overlap = int(os.getenv("CHUNK_OVERLAP", "64"))
        if size > settings.max_tokens - 2:
            raise ValueError("CHUNK_TOKENS must leave space for special tokens")
        pending, records = [], []
        version = None

        def flush():
            nonlocal version
            heartbeat.check()
            response = client.encode([text for _, _, text in pending])
            if len(response.embeddings) != len(pending) or not response.model_version:
                raise ValueError("Invalid embedding response")
            expected = f"bge-m3@{settings.revision}"
            if response.model_version != expected:
                raise ValueError("Embedder and indexer model revisions differ")
            if version is not None and version != response.model_version:
                raise ValueError("Model version changed during indexing")
            version = response.model_version
            for (page, index, text), item in zip(pending, response.embeddings):
                records.append((page, index, text, list(item.values)))
            pending.clear()

        for page, text in pages:
            heartbeat.check()
            for index, value in enumerate(chunks(text, tokenizer, size, overlap)):
                pending.append((page, index, value))
                if len(pending) >= settings.batch_size:
                    flush()
        if pending:
            flush()
        if not records:
            raise UnsupportedDocument("PDF has no indexable text")
        heartbeat.check()
        jobs.publish(job, pages, records, version)


def main():
    logging.basicConfig(level=logging.INFO)
    settings = Settings.from_env()
    jobs = Jobs(os.environ["DATABASE_URL"])
    s3 = boto3.client(
        "s3", endpoint_url=os.environ["S3_ENDPOINT"],
        region_name=os.getenv("S3_REGION", "garage"),
        aws_access_key_id=os.getenv("S3_ACCESS_KEY") or os.environ["GARAGE_DEFAULT_ACCESS_KEY"],
        aws_secret_access_key=os.getenv("S3_SECRET_KEY") or os.environ["GARAGE_DEFAULT_SECRET_KEY"],
        config=Config(
            signature_version="s3v4", s3={"addressing_style": "path"},
            connect_timeout=10, read_timeout=60, retries={"max_attempts": 3},
        ),
    )
    stop = threading.Event()
    for sig in (signal.SIGTERM, signal.SIGINT):
        signal.signal(sig, lambda *_: stop.set())
    tokenizer = load_tokenizer(settings)
    client = EmbeddingClient(settings)
    LOG.info("Indexer ready; polling PostgreSQL for PDF jobs")
    try:
        while not stop.is_set():
            try:
                job = jobs.claim()
            except Exception as exc:
                LOG.warning("Cannot claim a job (%s); retrying", type(exc).__name__)
                stop.wait(5)
                continue
            if not job:
                stop.wait(2)
                continue
            try:
                process(job, jobs, s3, client, tokenizer, settings)
                LOG.info("Indexed book=%s", job["book_id"])
            except LostLease:
                LOG.warning("Lease lost book=%s; discarding work", job["book_id"])
            except Exception as exc:
                LOG.warning("Indexing failed book=%s (%s)", job["book_id"], type(exc).__name__)
                try:
                    jobs.fail(job, str(exc), isinstance(exc, UnsupportedDocument))
                except Exception:
                    LOG.warning("Cannot save failure; the expired lease will be retried")
    finally:
        client.close()


if __name__ == "__main__":
    main()

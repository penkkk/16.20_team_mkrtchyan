"""Run only against the dedicated throwaway *_ml_test database."""

import math
import os
import uuid
from dataclasses import replace
from io import BytesIO

import pytest
import psycopg
from psycopg.conninfo import conninfo_to_dict, make_conninfo

from library_ml.adapters.grpc import EmbeddingClient
from library_ml.adapters.jobs import Jobs, LostLease
from library_ml.indexer.documents import load_tokenizer
from library_ml.indexer.worker import process

pytestmark = pytest.mark.skipif(not os.getenv("ML_TEST_DATABASE_URL"), reason="isolated DB required")


@pytest.fixture
def jobs():
    store = Jobs(os.environ["ML_TEST_DATABASE_URL"])
    with store.connect() as conn:
        name = conn.execute("SELECT current_database() AS name").fetchone()["name"]
        assert name.endswith("_ml_test"), "Refusing to test against an application database"
    return store


@pytest.fixture
def book(jobs):
    key = str(uuid.uuid4())
    with jobs.connect() as conn:
        result = conn.execute("""
            INSERT INTO books(title,author,description,access_level,level,topic,book_key,cover_key)
            VALUES ('ML test','Test','Test','free','beginner','Test',%s,%s) RETURNING id
        """, (key, key)).fetchone()
    yield result["id"]
    with jobs.connect() as conn:
        conn.execute("DELETE FROM books WHERE id=%s", (result["id"],))


def test_claim_lease_and_atomic_publish(jobs, book):
    job = jobs.claim()
    assert job["book_id"] == book
    assert jobs.claim() is None
    assert jobs.renew(job)
    records = [(1, 0, "hello", [1.0] + [0.0] * 1023)]
    jobs.publish(job, [(1, "hello")], records, "test@1")
    with jobs.connect() as conn:
        assert conn.execute("SELECT state FROM index_jobs WHERE book_id=%s", (book,)).fetchone()["state"] == "indexed"
        assert conn.execute("SELECT vector_dims(embedding) AS dim FROM book_chunks WHERE book_id=%s", (book,)).fetchone()["dim"] == 1024
    assert not jobs.renew(job)
    with pytest.raises(LostLease):
        jobs.publish(job, [(1, "hello")], records, "test@1")


def test_expired_worker_cannot_overwrite_new_work(jobs, book):
    old = jobs.claim()
    with jobs.connect() as conn:
        conn.execute("UPDATE index_jobs SET lease_until=now()-interval '1 second' WHERE book_id=%s", (book,))
    new = jobs.claim()
    assert old["lease_token"] != new["lease_token"]
    with pytest.raises(LostLease):
        jobs.publish(old, [], [], "test@1")
    jobs.fail(new, "test failure", unsupported=True)
    with jobs.connect() as conn:
        assert conn.execute("SELECT state FROM index_jobs WHERE book_id=%s", (book,)).fetchone()["state"] == "not_supported"


def test_bad_vector_rolls_back_old_index(jobs, book):
    job = jobs.claim()
    with pytest.raises(ValueError):
        jobs.publish(job, [(1, "hello")], [(1, 0, "hello", [math.nan] * 1024)], "test@1")
    with jobs.connect() as conn:
        assert conn.execute("SELECT count(*) AS n FROM book_pages WHERE book_id=%s", (book,)).fetchone()["n"] == 0
        assert conn.execute("SELECT state FROM index_jobs WHERE book_id=%s", (book,)).fetchone()["state"] == "processing"


def test_book_file_change_invalidates_lease(jobs, book):
    old = jobs.claim()
    with jobs.connect() as conn:
        conn.execute("UPDATE books SET book_key=%s WHERE id=%s", (str(uuid.uuid4()), book))
    assert not jobs.renew(old)
    assert jobs.claim()["lease_token"] != old["lease_token"]


def test_restricted_indexer_role_can_publish_but_cannot_read_users(jobs, book):
    with jobs.connect() as conn:
        conn.execute("CREATE ROLE restricted_indexer LOGIN PASSWORD 'test-only-password'")
        conn.execute("GRANT USAGE ON SCHEMA public TO restricted_indexer")
        conn.execute("GRANT SELECT (id,book_key) ON books TO restricted_indexer")
        conn.execute("GRANT SELECT,INSERT,UPDATE,DELETE ON index_jobs,book_pages,book_chunks TO restricted_indexer")
    params = conninfo_to_dict(jobs.dsn)
    params.update(user="restricted_indexer", password="test-only-password")
    restricted = Jobs(make_conninfo(**params))
    job = restricted.claim()
    restricted.publish(job, [(1, "hello")], [(1, 0, "hello", [1.0] + [0.0] * 1023)], "test@1")
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        with restricted.connect() as conn:
            conn.execute("SELECT * FROM auth.users")
    with jobs.connect() as conn:
        conn.execute("DROP OWNED BY restricted_indexer")
        conn.execute("DROP ROLE restricted_indexer")


@pytest.mark.skipif(not os.getenv("ML_TEST_EMBEDDING_TARGET"), reason="real BGE-M3 endpoint required")
def test_real_model_pdf_to_pgvector(jobs, book, settings, pdf_bytes):
    settings = replace(
        settings, target=os.environ["ML_TEST_EMBEDDING_TARGET"],
        token=os.getenv("ML_TEST_EMBEDDING_TOKEN", "integration-test-token"), timeout=120,
    )

    class S3:
        def get_object(self, **_):
            return {"Body": BytesIO(pdf_bytes), "ContentLength": len(pdf_bytes)}

    client = EmbeddingClient(settings)
    try:
        process(jobs.claim(), jobs, S3(), client, load_tokenizer(settings), settings)
    finally:
        client.close()
    with jobs.connect() as conn:
        rows = conn.execute("SELECT page_number, vector_dims(embedding) AS dim FROM book_chunks WHERE book_id=%s ORDER BY page_number", (book,)).fetchall()
        assert [row["page_number"] for row in rows] == [1, 2]
        assert all(row["dim"] == 1024 for row in rows)

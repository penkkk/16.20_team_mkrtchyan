"""Short transactions, expiring leases and atomic publication of an index."""

import math
import threading
import uuid

import psycopg
from psycopg.rows import dict_row


class LostLease(RuntimeError):
    pass


class Jobs:
    def __init__(self, dsn, lease_seconds=300):
        self.dsn = dsn
        self.lease_seconds = lease_seconds

    def connect(self):
        return psycopg.connect(self.dsn, connect_timeout=10, row_factory=dict_row)

    def claim(self):
        token = uuid.uuid4()
        with self.connect() as conn:
            conn.execute("""
                UPDATE index_jobs SET state='failed', lease_token=NULL, lease_until=NULL,
                  error='Worker lease expired after maximum attempts', updated_at=now()
                WHERE state='processing' AND lease_until < now() AND attempts >= 5
            """)
            return conn.execute("""
                WITH candidate AS (
                    SELECT book_id FROM index_jobs
                    WHERE attempts < 5 AND (
                      (state='queued' AND next_attempt_at <= now()) OR
                      (state='processing' AND lease_until < now())
                    ) ORDER BY updated_at FOR UPDATE SKIP LOCKED LIMIT 1
                )
                UPDATE index_jobs j SET state='processing', attempts=j.attempts+1,
                  lease_token=%s, lease_until=now() + %s * interval '1 second',
                  updated_at=now(), error=NULL
                FROM candidate c, books b
                WHERE j.book_id=c.book_id AND b.id=j.book_id
                RETURNING j.book_id, j.lease_token, b.book_key
            """, (token, self.lease_seconds)).fetchone()

    def renew(self, job):
        with self.connect() as conn:
            result = conn.execute("""
                UPDATE index_jobs SET lease_until=now() + %s * interval '1 second',
                  updated_at=now()
                WHERE book_id=%s AND lease_token=%s AND state='processing'
                  AND lease_until > now()
            """, (self.lease_seconds, job["book_id"], job["lease_token"]))
            return result.rowcount == 1

    def fail(self, job, message, unsupported=False):
        with self.connect() as conn:
            conn.execute("""
                UPDATE index_jobs SET
                  state=CASE WHEN %s THEN 'not_supported'
                             WHEN attempts >= 5 THEN 'failed' ELSE 'queued' END,
                  error=%s, next_attempt_at=now() + (30 * attempts) * interval '1 second',
                  lease_token=NULL, lease_until=NULL, updated_at=now()
                WHERE book_id=%s AND lease_token=%s AND state='processing'
            """, (unsupported, message[:1000], job["book_id"], job["lease_token"]))

    def publish(self, job, pages, records, version):
        with self.connect() as conn:
            current = conn.execute("""
                SELECT book_id FROM index_jobs WHERE book_id=%s AND lease_token=%s
                  AND state='processing' AND lease_until > now() FOR UPDATE
            """, (job["book_id"], job["lease_token"])).fetchone()
            if not current:
                raise LostLease("Indexing lease was lost")
            conn.execute("DELETE FROM book_pages WHERE book_id=%s", (job["book_id"],))
            with conn.cursor() as cursor:
                cursor.executemany(
                    "INSERT INTO book_pages(book_id,page_number,text) VALUES (%s,%s,%s)",
                    [(job["book_id"], number, text) for number, text in pages],
                )
                rows = []
                for page, index, text, vector in records:
                    if len(vector) != 1024 or not all(math.isfinite(v) for v in vector):
                        raise ValueError("Invalid dense vector received from embedder")
                    literal = "[" + ",".join(str(float(v)) for v in vector) + "]"
                    rows.append((job["book_id"], page, index, text, literal, version))
                cursor.executemany("""
                    INSERT INTO book_chunks
                      (book_id,page_number,chunk_index,text,embedding,model_version)
                    VALUES (%s,%s,%s,%s,%s::vector,%s)
                """, rows)
            conn.execute("""
                UPDATE index_jobs SET state='indexed', model_version=%s, error=NULL,
                  lease_token=NULL, lease_until=NULL, updated_at=now()
                WHERE book_id=%s
            """, (version, job["book_id"]))


class Heartbeat:
    def __init__(self, jobs, job):
        self.jobs, self.job = jobs, job
        self.stop = threading.Event()
        self.lost = threading.Event()
        self.thread = threading.Thread(target=self.run, daemon=True)

    def run(self):
        while not self.stop.wait(max(1, self.jobs.lease_seconds // 3)):
            try:
                if not self.jobs.renew(self.job):
                    self.lost.set()
                    return
            except Exception:
                self.lost.set()
                return

    def __enter__(self):
        self.thread.start()
        return self

    def check(self):
        if self.lost.is_set():
            raise LostLease("Indexing lease was lost")

    def __exit__(self, *_):
        self.stop.set()
        self.thread.join(timeout=15)

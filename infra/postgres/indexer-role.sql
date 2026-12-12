-- Run interactively as the DB owner after migrations:
--   docker compose --env-file backend/.env -f docker-compose.app.yml exec -T postgres psql -U opd -d opd < infra/postgres/indexer-role.sql
-- Then set a password using psql's \password indexer command.
CREATE ROLE indexer LOGIN;
GRANT CONNECT ON DATABASE opd TO indexer;
GRANT USAGE ON SCHEMA public TO indexer;
GRANT SELECT (id, book_key) ON books TO indexer;
GRANT SELECT, INSERT, UPDATE, DELETE ON index_jobs, book_pages, book_chunks TO indexer;

DROP TRIGGER IF EXISTS book_file_updated_index ON books;
DROP TRIGGER IF EXISTS book_created_index ON books;
DROP FUNCTION IF EXISTS enqueue_book_index();
DROP TABLE IF EXISTS book_chunks;
DROP TABLE IF EXISTS book_pages;
DROP TABLE IF EXISTS index_jobs;
-- Keep the extension: other tables may also use vector.

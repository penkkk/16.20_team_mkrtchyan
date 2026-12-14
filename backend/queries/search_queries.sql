-- name: SearchContent :many
-- Both branches apply the same ACL before LIMIT. No role comes from JWT claims.
WITH viewer AS MATERIALIZED (
    SELECT u.role,
           EXISTS (SELECT 1 FROM subscriptions s WHERE s.user_id = u.id
                   AND s.cancelled_at IS NULL AND s.expires_at > now()) AS subscribed
    FROM auth.users u WHERE u.id = NULLIF(sqlc.arg(user_id)::text, '')::uuid
),
accessible AS MATERIALIZED (
    SELECT b.id, b.title, b.author, b.topic, b.access_level
    FROM books b
    WHERE (b.access_level = 'free' OR EXISTS (
        SELECT 1 FROM viewer WHERE role = 'admin' OR subscribed
    ))
      AND (sqlc.arg(book_id)::text = '' OR b.id = NULLIF(sqlc.arg(book_id)::text, '')::uuid)
      AND (sqlc.arg(topic)::text = '' OR lower(b.topic) = lower(sqlc.arg(topic)::text))
      AND EXISTS (SELECT 1 FROM index_jobs j WHERE j.book_id = b.id AND j.state = 'indexed')
),
query AS (SELECT websearch_to_tsquery('russian', sqlc.arg(query)::text) AS value),
lexical AS MATERIALIZED (
    SELECT c.book_id, c.page_number, c.chunk_index,
           ts_rank_cd(c.text_search, query.value)::float8 AS relevance
    FROM book_chunks c JOIN accessible b ON b.id = c.book_id CROSS JOIN query
    WHERE c.text_search @@ query.value
    ORDER BY relevance DESC, c.book_id, c.page_number, c.chunk_index
    LIMIT 200
),
dense AS MATERIALIZED (
    SELECT c.book_id, c.page_number, c.chunk_index,
           (c.embedding <=> sqlc.narg(query_vector)::text::vector)::float8 AS distance
    FROM book_chunks c JOIN accessible b ON b.id = c.book_id
    WHERE sqlc.narg(query_vector)::text IS NOT NULL
      AND c.model_version = sqlc.arg(model_version)::text
    ORDER BY c.embedding <=> sqlc.narg(query_vector)::text::vector
    LIMIT 200
),
ranked AS (
    SELECT book_id, page_number, chunk_index,
           0.7::float8 / (60 + row_number() OVER (ORDER BY relevance DESC, book_id, page_number, chunk_index)) AS score
    FROM lexical
    UNION ALL
    SELECT book_id, page_number, chunk_index,
           0.3::float8 / (60 + row_number() OVER (ORDER BY distance, book_id, page_number, chunk_index)) AS score
    FROM dense
    -- Filter the bounded candidates, without asking HNSW to scan for replacements.
    WHERE distance <= 0.55
),
fused AS (
    SELECT book_id, page_number, chunk_index, sum(score)::float8 AS score
    FROM ranked GROUP BY book_id, page_number, chunk_index
),
pages AS (
    SELECT *, row_number() OVER (PARTITION BY book_id, page_number ORDER BY score DESC, chunk_index) AS page_rank
    FROM fused
),
best AS (
    SELECT book_id, max(score)::float8 AS score
    FROM fused GROUP BY book_id
    ORDER BY score DESC, book_id
    LIMIT sqlc.arg(result_limit)::int OFFSET sqlc.arg(result_offset)::int
)
SELECT b.id::text AS book_id, b.title, b.author, b.topic, b.access_level, best.score,
       EXISTS (SELECT 1 FROM viewer WHERE role = 'admin') AS is_admin,
       COALESCE((
           SELECT jsonb_agg(jsonb_build_object(
               'page_number', m.page_number,
               'chunk_index', m.chunk_index,
               'score', m.score,
               'snippet', left(regexp_replace(
                   CASE WHEN c.text_search @@ query.value THEN
                       ts_headline('russian', c.text, query.value,
                           'StartSel="", StopSel="", MaxFragments=1, MinWords=15, MaxWords=45')
                   ELSE left(c.text, 500) END,
                   '[[:space:]]+', ' ', 'g'), 1000)
           ) ORDER BY m.score DESC, m.page_number)
           FROM (
               SELECT p.page_number, p.chunk_index, p.score FROM pages p
               WHERE p.book_id = b.id AND p.page_rank = 1
               ORDER BY p.score DESC, p.page_number LIMIT 3
           ) m
           JOIN book_chunks c ON c.book_id = b.id
                AND c.page_number = m.page_number AND c.chunk_index = m.chunk_index
           CROSS JOIN query
       ), '[]'::jsonb)::jsonb AS matches
FROM best JOIN accessible b ON b.id = best.book_id
ORDER BY best.score DESC, b.id;

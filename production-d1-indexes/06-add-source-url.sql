-- News Link source_url column migration
-- Adds source_url TEXT to the articles table for the News Link feature.
-- Rollback: DROP COLUMN source_url;
--
-- NOTE: Do NOT execute without explicit approval. Production D1 has
-- 3,006 articles; adding a nullable column is metadata-only in SQLite
-- (no table rewrite, no data change). Test D1 is disposable.

-- ============ PRODUCTION (nationpath-india-prod) ============
ALTER TABLE articles ADD COLUMN source_url TEXT;

-- Rollback (production):
-- ALTER TABLE articles DROP COLUMN source_url;

-- ============ TEST (nationpath-d1-test-disposable) ============
ALTER TABLE articles ADD COLUMN source_url TEXT;

-- Rollback (test):
-- ALTER TABLE articles DROP COLUMN source_url;

-- Verification after adding:
--   PRAGMA table_info(articles);  -- should include source_url
--   SELECT COUNT(*) FROM articles WHERE source_url IS NOT NULL;  -- 0 (new column)
-- Insert smoke test (test D1 only):
--   INSERT INTO articles (id, title, slug, content, status, created_at, updated_at, source_url)
--   VALUES ('art-smoke-source-url', 'Smoke', 'smoke-source-url', 'x', 'draft', datetime('now'), datetime('now'), 'https://example.com');
--   DELETE FROM articles WHERE id = 'art-smoke-source-url';
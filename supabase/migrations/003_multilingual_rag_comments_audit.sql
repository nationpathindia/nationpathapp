-- ============================================================================
-- NATION PATH INDIA — MULTILINGUAL, REVISIONS, COMMENTS, AUDIT, ELECTIONS & RAG
-- Additive, idempotent migration (run after 001 & 002 in Supabase SQL Editor)
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS cms;

-- 1. Authors / Editorial Profiles
CREATE TABLE IF NOT EXISTS cms.authors (
  id TEXT PRIMARY KEY,
  legacy_mongo_id TEXT UNIQUE,
  user_id UUID REFERENCES cms.users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  designation TEXT DEFAULT 'Correspondent',
  bio TEXT,
  avatar TEXT,
  beat TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  source_payload JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Extend Articles for 6-language support, scheduling & author profile link
ALTER TABLE cms.articles ADD COLUMN IF NOT EXISTS language TEXT NOT NULL DEFAULT 'en';
ALTER TABLE cms.articles ADD COLUMN IF NOT EXISTS author_name TEXT;
ALTER TABLE cms.articles ADD COLUMN IF NOT EXISTS no_index BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE cms.articles ADD COLUMN IF NOT EXISTS seo_keywords TEXT[] DEFAULT '{}';
CREATE INDEX IF NOT EXISTS idx_articles_language ON cms.articles(language);
CREATE INDEX IF NOT EXISTS idx_articles_legacy_mongo ON cms.articles(legacy_mongo_id);

-- 3. Article Revisions (Editorial Version History & Restore)
CREATE TABLE IF NOT EXISTS cms.article_revisions (
  id TEXT PRIMARY KEY,
  article_id TEXT NOT NULL,
  version_number INT NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  excerpt TEXT,
  content TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  edited_by TEXT NOT NULL,
  change_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_article_revisions_article ON cms.article_revisions(article_id, created_at DESC);

-- 4. Moderated Reader Comments
CREATE TABLE IF NOT EXISTS cms.article_comments (
  id TEXT PRIMARY KEY,
  article_id TEXT NOT NULL,
  user_id TEXT,
  author_name TEXT NOT NULL,
  author_email TEXT,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', -- pending | approved | hidden
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_article_comments_article ON cms.article_comments(article_id, status);

-- 5. Media Assets Library Metadata
CREATE TABLE IF NOT EXISTS cms.media_assets (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  alt_text TEXT,
  credit TEXT,
  folder TEXT NOT NULL DEFAULT 'general',
  storage TEXT NOT NULL DEFAULT 'builtin',
  mime_type TEXT NOT NULL DEFAULT 'image/jpeg',
  size_bytes INT,
  uploaded_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Election Constituencies, Candidates & Data Confidence Flag
ALTER TABLE cms.elections ADD COLUMN IF NOT EXISTS data_confidence TEXT NOT NULL DEFAULT 'official';
ALTER TABLE cms.elections ADD COLUMN IF NOT EXISTS source_payload JSONB DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS cms.constituencies (
  id TEXT PRIMARY KEY,
  legacy_mongo_id TEXT UNIQUE,
  election_id TEXT NOT NULL,
  constituency_name TEXT NOT NULL,
  constituency_code TEXT NOT NULL,
  state TEXT NOT NULL,
  reserved_category TEXT NOT NULL DEFAULT 'GEN',
  electorate_count INT,
  turnout_pct NUMERIC(5,2),
  source_payload JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(election_id, constituency_code)
);

CREATE TABLE IF NOT EXISTS cms.candidates (
  id TEXT PRIMARY KEY,
  legacy_mongo_id TEXT UNIQUE,
  election_id TEXT NOT NULL,
  constituency_code TEXT NOT NULL,
  candidate_name TEXT NOT NULL,
  party_code TEXT NOT NULL,
  alliance TEXT NOT NULL DEFAULT 'Others',
  votes INT NOT NULL DEFAULT 0,
  vote_share_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
  result_status TEXT NOT NULL DEFAULT 'leading',
  source_payload JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Security & Editorial Audit Logs
CREATE TABLE IF NOT EXISTS cms.audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT,
  actor_name TEXT NOT NULL,
  actor_role TEXT,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  summary TEXT NOT NULL,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON cms.audit_logs(created_at DESC);

-- 8. AI Newsroom RAG Knowledge Base Documents & Chunks
CREATE TABLE IF NOT EXISTS cms.rag_documents (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  source_type TEXT NOT NULL, -- text | csv | pdf | docx | url
  source_url TEXT,
  category_slug TEXT,
  language TEXT NOT NULL DEFAULT 'en',
  tags TEXT[] DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'indexed', -- indexed | processing | failed
  chunk_count INT NOT NULL DEFAULT 0,
  char_count INT NOT NULL DEFAULT 0,
  uploaded_by TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cms.rag_chunks (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES cms.rag_documents(id) ON DELETE CASCADE,
  chunk_index INT NOT NULL,
  content TEXT NOT NULL,
  token_estimate INT NOT NULL DEFAULT 0,
  embedding JSONB DEFAULT '[]'::jsonb,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_rag_chunks_doc ON cms.rag_chunks(document_id, chunk_index);

-- 9. Legacy Source Payload Columns across Migrated Tables
ALTER TABLE cms.categories ADD COLUMN IF NOT EXISTS source_payload JSONB DEFAULT '{}'::jsonb;
ALTER TABLE cms.subcategories ADD COLUMN IF NOT EXISTS source_payload JSONB DEFAULT '{}'::jsonb;
ALTER TABLE cms.users ADD COLUMN IF NOT EXISTS source_payload JSONB DEFAULT '{}'::jsonb;
ALTER TABLE cms.polls ADD COLUMN IF NOT EXISTS legacy_mongo_id TEXT UNIQUE;
ALTER TABLE cms.polls ADD COLUMN IF NOT EXISTS source_payload JSONB DEFAULT '{}'::jsonb;
ALTER TABLE cms.live_events ADD COLUMN IF NOT EXISTS source_payload JSONB DEFAULT '{}'::jsonb;
ALTER TABLE IF EXISTS cms.news_stories ADD COLUMN IF NOT EXISTS legacy_mongo_id TEXT UNIQUE;
ALTER TABLE IF EXISTS cms.news_stories ADD COLUMN IF NOT EXISTS source_payload JSONB DEFAULT '{}'::jsonb;
ALTER TABLE cms.ads ADD COLUMN IF NOT EXISTS legacy_mongo_id TEXT UNIQUE;
ALTER TABLE cms.ads ADD COLUMN IF NOT EXISTS source_payload JSONB DEFAULT '{}'::jsonb;
ALTER TABLE cms.advertisers ADD COLUMN IF NOT EXISTS legacy_mongo_id TEXT UNIQUE;
ALTER TABLE cms.advertisers ADD COLUMN IF NOT EXISTS source_payload JSONB DEFAULT '{}'::jsonb;

-- 10. Row-Level Security Policies (Public read for approved comments/constituencies; service role manages internal tables)
ALTER TABLE cms.authors ENABLE ROW LEVEL SECURITY;
ALTER TABLE cms.article_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE cms.article_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE cms.media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE cms.constituencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE cms.candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE cms.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE cms.rag_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE cms.rag_chunks ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Public read approved comments" ON cms.article_comments
    FOR SELECT USING (status = 'approved');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "Public read active authors" ON cms.authors
    FOR SELECT USING (is_active = TRUE);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "Public read constituencies" ON cms.constituencies
    FOR SELECT USING (TRUE);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "Public read candidates" ON cms.candidates
    FOR SELECT USING (TRUE);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

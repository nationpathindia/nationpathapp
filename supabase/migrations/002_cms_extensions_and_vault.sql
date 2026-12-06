-- ============================================================================
-- NATION PATH INDIA — EXTENSION TABLES, VAULT, PUSH TOKENS & MEDIA STORAGE
-- Run after 001_nationpath_full_schema.sql in Supabase SQL Editor
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS cms;

-- Trending Topics
CREATE TABLE IF NOT EXISTS cms.topics (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  article_count INT NOT NULL DEFAULT 0,
  is_trending BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Advertisers & Budgets
CREATE TABLE IF NOT EXISTS cms.advertisers (
  id TEXT PRIMARY KEY,
  company_name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  budget_inr INT NOT NULL DEFAULT 0,
  active_slots INT NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Digital Magazine Editions
CREATE TABLE IF NOT EXISTS cms.magazines (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  issue_number TEXT NOT NULL,
  published_month TEXT NOT NULL,
  cover_headline TEXT NOT NULL,
  article_ids TEXT[] DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'published',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Reader Grievances & Corrections (MIB IT Rules 2021)
CREATE TABLE IF NOT EXISTS cms.grievances (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'contact',
  article_url TEXT,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Newsletter Campaigns History
CREATE TABLE IF NOT EXISTS cms.newsletter_campaigns (
  id TEXT PRIMARY KEY,
  subject TEXT NOT NULL,
  preview_text TEXT NOT NULL,
  body_html TEXT NOT NULL,
  recipient_count INT NOT NULL DEFAULT 0,
  delivered_count INT NOT NULL DEFAULT 0,
  provider TEXT NOT NULL DEFAULT 'stored_preview',
  sent_by TEXT NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'sent'
);

-- Firebase FCM Push Notification Tokens
CREATE TABLE IF NOT EXISTS cms.push_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token TEXT NOT NULL UNIQUE,
  user_id TEXT,
  platform TEXT DEFAULT 'web',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Password Recovery Tokens (Hashed)
CREATE TABLE IF NOT EXISTS cms.password_reset_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  email TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Key/Value Hydration Snapshot for Fast Serverless / Edge Bootstrapping
CREATE TABLE IF NOT EXISTS cms.cms_kv_state (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Optional Feed URL Column on Elections
ALTER TABLE cms.elections ADD COLUMN IF NOT EXISTS feed_url TEXT;

-- Public Read Bucket for Uploaded Editorial & Poster Media (idempotent)
INSERT INTO storage.buckets (id, name, public)
VALUES ('nationpath-media', 'nationpath-media', TRUE)
ON CONFLICT (id) DO NOTHING;

DO $$ BEGIN
  CREATE POLICY "Public read nationpath media" ON storage.objects
    FOR SELECT USING (bucket_id = 'nationpath-media');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

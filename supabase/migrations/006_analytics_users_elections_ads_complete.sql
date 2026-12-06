-- ============================================================================
-- NATION PATH INDIA — COMPLETE SUPABASE SCHEMA HARDENING (006)
-- Space-optimized Analytics Rollups, Users, Subscriptions, Full Elections & Ads
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS cms;

-- 1. Space-Optimized Analytics Daily Rollups (~100+ days < 2 MB)
CREATE TABLE IF NOT EXISTS cms.analytics_daily_rollups (
  stat_key TEXT PRIMARY KEY,
  stat_date DATE NOT NULL,
  scope TEXT NOT NULL, -- 'daily_total' | 'category_daily' | 'article_daily' | 'astro_report'
  entity_id TEXT,
  entity_label TEXT,
  views INT NOT NULL DEFAULT 0,
  unique_sessions INT NOT NULL DEFAULT 0,
  clicks INT NOT NULL DEFAULT 0,
  shares INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_analytics_rollups_scope_date
  ON cms.analytics_daily_rollups(scope, stat_date DESC);

-- 2. Subscription Plans & Product Features
CREATE TABLE IF NOT EXISTS cms.subscription_plans (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  product TEXT DEFAULT 'astro',
  plan_type TEXT DEFAULT 'subscription',
  billing_cycle TEXT DEFAULT 'monthly',
  price INT NOT NULL DEFAULT 0,
  original_price INT,
  discount INT DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'INR',
  duration_days INT NOT NULL DEFAULT 30,
  features JSONB NOT NULL DEFAULT '[]'::jsonb,
  description TEXT,
  short_description TEXT,
  badge TEXT,
  is_popular BOOLEAN NOT NULL DEFAULT FALSE,
  is_recommended BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'active',
  display_order INT NOT NULL DEFAULT 0,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cms.plan_features (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  product TEXT DEFAULT 'astro',
  description TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Live & Breaking Sources Registry
CREATE TABLE IF NOT EXISTS cms.live_sources (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  source_type TEXT NOT NULL DEFAULT 'rss', -- 'live' | 'breaking' | 'rss'
  url TEXT,
  rss_url TEXT,
  api_url TEXT,
  default_segment TEXT DEFAULT 'breaking',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  priority INT NOT NULL DEFAULT 5,
  trust_level TEXT DEFAULT 'verified',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Zodiac Profiles & Astro Horoscope Archive
CREATE TABLE IF NOT EXISTS cms.zodiac_horoscopes (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  zodiac TEXT NOT NULL,
  record_type TEXT NOT NULL DEFAULT 'horoscope', -- 'zodiac' | 'horoscope' | 'intelligence'
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Schema Extensions for Users, Elections, Candidates & Election Results
ALTER TABLE cms.users
  ADD COLUMN IF NOT EXISTS source_payload JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE cms.elections
  ADD COLUMN IF NOT EXISTS party_tallies JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE cms.elections
  ADD COLUMN IF NOT EXISTS data_confidence TEXT NOT NULL DEFAULT 'official';

ALTER TABLE cms.elections
  ADD COLUMN IF NOT EXISTS source_payload JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE cms.generated_posters
  ADD COLUMN IF NOT EXISTS source_payload JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE cms.subcategories
  ADD COLUMN IF NOT EXISTS seo_title TEXT;

ALTER TABLE cms.subcategories
  ADD COLUMN IF NOT EXISTS seo_description TEXT;

-- Ensure unique constraints / indexes on election tables for idempotent upserts
CREATE UNIQUE INDEX IF NOT EXISTS idx_election_results_elec_const
  ON cms.election_results(election_id, constituency_code);

CREATE INDEX IF NOT EXISTS idx_election_results_state
  ON cms.election_results(election_id, state);

CREATE INDEX IF NOT EXISTS idx_candidates_elec_const
  ON cms.candidates(election_id, constituency_code);

CREATE INDEX IF NOT EXISTS idx_constituencies_elec
  ON cms.constituencies(election_id);

-- 6. Enable RLS + Safe Public Read Policies where appropriate
ALTER TABLE cms.subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE cms.zodiac_horoscopes ENABLE ROW LEVEL SECURITY;
ALTER TABLE cms.candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE cms.constituencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE cms.parties ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Public read active subscription plans" ON cms.subscription_plans FOR SELECT USING (status = 'active');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "Public read zodiac horoscopes" ON cms.zodiac_horoscopes FOR SELECT USING (TRUE);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "Public read parties" ON cms.parties FOR SELECT USING (TRUE);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "Public read constituencies" ON cms.constituencies FOR SELECT USING (TRUE);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "Public read candidates" ON cms.candidates FOR SELECT USING (TRUE);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================================
-- NATION PATH INDIA — COMPLETE SUPABASE (POSTGRESQL) SCHEMA MIGRATION
-- Migrates all MongoDB Prisma Models + Subscriptions + Elections + Astrology
-- + Poster Studio + Insta-Type News Stories
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE SCHEMA IF NOT EXISTS cms;

-- ============================================================================
-- 1. ENUMS
-- ============================================================================
DO $$ BEGIN
  CREATE TYPE cms.user_role AS ENUM ('superadmin', 'admin', 'editor', 'reporter', 'advertiser', 'user');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE cms.post_status AS ENUM ('pending', 'approved', 'rejected', 'draft', 'archived');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE cms.live_segment AS ENUM ('sports', 'india', 'world', 'business', 'breaking');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE cms.live_event_status AS ENUM ('draft', 'scheduled', 'live', 'paused', 'completed', 'archived');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE cms.live_update_status AS ENUM ('draft', 'scheduled', 'published', 'corrected', 'archived');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE cms.ad_placement AS ENUM (
    'homepage_top', 'homepage_after_hero', 'homepage_mid', 'homepage_after_list',
    'homepage_sidebar_top', 'homepage_sidebar_bottom', 'homepage_bottom',
    'article_top', 'article_after_hero', 'article_after_paragraph', 'article_mid', 'article_bottom',
    'category_top', 'category_after_3_posts', 'category_sidebar', 'category_bottom',
    'polls_top', 'polls_mid_listing', 'polls_after_active_poll', 'polls_bottom'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================================
-- 2. USERS, IDENTITIES & SUBSCRIPTIONS (Email-Priority + Mobile + 1 Free Chart)
-- ============================================================================
CREATE TABLE IF NOT EXISTS cms.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_mongo_id TEXT UNIQUE,
  name TEXT,
  email TEXT UNIQUE,
  mobile TEXT,
  avatar TEXT,
  password_hash TEXT,
  provider TEXT NOT NULL DEFAULT 'credentials',
  provider_id TEXT,
  role cms.user_role NOT NULL DEFAULT 'user',
  status TEXT NOT NULL DEFAULT 'active',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  free_charts_used INT NOT NULL DEFAULT 0,
  free_chart_limit INT NOT NULL DEFAULT 1,
  subscription_tier TEXT NOT NULL DEFAULT 'free', -- free | monthly_199 | yearly_1999
  subscription_expires_at TIMESTAMPTZ,
  profile JSONB DEFAULT '{}'::jsonb,
  permissions JSONB DEFAULT '{}'::jsonb,
  birth_profile JSONB DEFAULT '{}'::jsonb,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cms.user_phones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_mongo_id TEXT UNIQUE,
  user_id UUID NOT NULL REFERENCES cms.users(id) ON DELETE CASCADE,
  phone TEXT NOT NULL UNIQUE,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cms.user_emails (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_mongo_id TEXT UNIQUE,
  user_id UUID NOT NULL REFERENCES cms.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cms.user_otps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel TEXT NOT NULL DEFAULT 'email',
  phone TEXT,
  email TEXT,
  otp_hash TEXT NOT NULL,
  purpose TEXT NOT NULL DEFAULT 'login',
  attempts INT NOT NULL DEFAULT 0,
  max_attempts INT NOT NULL DEFAULT 5,
  user_id UUID REFERENCES cms.users(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cms.user_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES cms.users(id) ON DELETE CASCADE,
  plan_code TEXT NOT NULL, -- free | monthly_199 | yearly_1999
  amount_inr INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active', -- active | expired | cancelled
  payment_provider TEXT DEFAULT 'razorpay',
  provider_order_id TEXT,
  provider_payment_id TEXT,
  starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cms.astro_generation_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES cms.users(id) ON DELETE CASCADE,
  chart_input_hash TEXT NOT NULL,
  is_free_credit_used BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 3. CATEGORIES, SUBCATEGORIES & ARTICLES (Including Full Astrology & AI Fields)
-- ============================================================================
CREATE TABLE IF NOT EXISTS cms.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_mongo_id TEXT UNIQUE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  intelligence_label TEXT,
  color TEXT DEFAULT '#163C80',
  status TEXT NOT NULL DEFAULT 'active',
  priority INT NOT NULL DEFAULT 0,
  seo_title TEXT,
  seo_description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cms.subcategories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_mongo_id TEXT UNIQUE,
  category_id UUID NOT NULL REFERENCES cms.categories(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  priority INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(category_id, slug)
);

CREATE TABLE IF NOT EXISTS cms.articles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_mongo_id TEXT UNIQUE,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  content TEXT NOT NULL,
  excerpt TEXT,
  category_id UUID REFERENCES cms.categories(id) ON DELETE SET NULL,
  subcategory_id UUID REFERENCES cms.subcategories(id) ON DELETE SET NULL,
  author_id UUID REFERENCES cms.users(id) ON DELETE SET NULL,

  primary_image TEXT,
  primary_image_alt TEXT,
  images TEXT[] DEFAULT '{}',
  video_url TEXT,
  image_source TEXT,
  image_credit TEXT,

  breaking BOOLEAN NOT NULL DEFAULT FALSE,
  flash BOOLEAN NOT NULL DEFAULT FALSE,
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_editorial BOOLEAN NOT NULL DEFAULT FALSE,
  is_astrology BOOLEAN NOT NULL DEFAULT FALSE,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  is_editors_pick BOOLEAN NOT NULL DEFAULT FALSE,
  is_live BOOLEAN NOT NULL DEFAULT FALSE,
  breaking_start TIMESTAMPTZ,
  breaking_end TIMESTAMPTZ,
  homepage_priority INT NOT NULL DEFAULT 0,
  breaking_priority INT NOT NULL DEFAULT 0,

  status cms.post_status NOT NULL DEFAULT 'pending',
  published_at TIMESTAMPTZ,
  scheduled_at TIMESTAMPTZ,

  views INT NOT NULL DEFAULT 0,
  likes INT NOT NULL DEFAULT 0,
  shares INT NOT NULL DEFAULT 0,
  insightful INT NOT NULL DEFAULT 0,
  important INT NOT NULL DEFAULT 0,
  surprising INT NOT NULL DEFAULT 0,
  concerning INT NOT NULL DEFAULT 0,

  short_brief TEXT,
  background TEXT,
  why_it_matters TEXT,
  whats_next TEXT,
  key_highlights TEXT[] DEFAULT '{}',
  key_takeaways TEXT[] DEFAULT '{}',
  timeline JSONB DEFAULT '[]'::jsonb,
  expert_opinion JSONB DEFAULT '[]'::jsonb,
  fact_check JSONB DEFAULT '{}'::jsonb,
  faq_items JSONB DEFAULT '[]'::jsonb,
  source_desk JSONB DEFAULT '{}'::jsonb,
  translations JSONB DEFAULT '{}'::jsonb,
  available_languages TEXT[] DEFAULT ARRAY['en'],

  ai_generated BOOLEAN NOT NULL DEFAULT FALSE,
  ai_quality_score INT,
  ai_summary JSONB,
  astrology_payload JSONB DEFAULT '{}'::jsonb,
  source_payload JSONB DEFAULT '{}'::jsonb,
  tags TEXT[] DEFAULT '{}',
  reading_time INT DEFAULT 3,
  meta_title TEXT,
  meta_description TEXT,
  canonical_url TEXT,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_articles_status_published ON cms.articles(status, published_at DESC) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_articles_breaking ON cms.articles(breaking, breaking_priority DESC) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_articles_category ON cms.articles(category_id);

-- ============================================================================
-- 4. LIVE CENTER, RSS INGESTION, POLLS, ADS & ANALYTICS
-- ============================================================================
CREATE TABLE IF NOT EXISTS cms.live_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_mongo_id TEXT UNIQUE,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  segment cms.live_segment NOT NULL DEFAULT 'breaking',
  cover_image TEXT,
  status cms.live_event_status NOT NULL DEFAULT 'draft',
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  show_on_homepage BOOLEAN NOT NULL DEFAULT TRUE,
  show_in_live_center BOOLEAN NOT NULL DEFAULT TRUE,
  enable_automation BOOLEAN NOT NULL DEFAULT FALSE,
  update_count INT NOT NULL DEFAULT 0,
  last_update_at TIMESTAMPTZ,
  created_by_id UUID REFERENCES cms.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cms.live_updates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_mongo_id TEXT UNIQUE,
  event_id UUID NOT NULL REFERENCES cms.live_events(id) ON DELETE CASCADE,
  headline TEXT,
  content TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'update',
  status cms.live_update_status NOT NULL DEFAULT 'published',
  verification_status TEXT NOT NULL DEFAULT 'verified',
  is_breaking BOOLEAN NOT NULL DEFAULT FALSE,
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  source_name TEXT,
  source_url TEXT,
  image_url TEXT,
  author_id UUID REFERENCES cms.users(id) ON DELETE SET NULL,
  is_automated BOOLEAN NOT NULL DEFAULT FALSE,
  published_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cms.news_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_mongo_id TEXT UNIQUE,
  name TEXT NOT NULL,
  rss_url TEXT NOT NULL UNIQUE,
  category TEXT,
  region TEXT DEFAULT 'India',
  priority_weight INT NOT NULL DEFAULT 5,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cms.ingested_feeds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_mongo_id TEXT UNIQUE,
  source_id UUID REFERENCES cms.news_sources(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  source_url TEXT NOT NULL UNIQUE,
  image_url TEXT,
  priority_score INT NOT NULL DEFAULT 0,
  trending_score INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  generated_article_id UUID REFERENCES cms.articles(id) ON DELETE SET NULL,
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cms.polls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_mongo_id TEXT UNIQUE,
  question TEXT NOT NULL,
  slug TEXT UNIQUE,
  category TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  total_votes INT NOT NULL DEFAULT 0,
  published_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  created_by_id UUID REFERENCES cms.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cms.poll_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_mongo_id TEXT UNIQUE,
  poll_id UUID NOT NULL REFERENCES cms.polls(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  votes INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS cms.ads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_mongo_id TEXT UNIQUE,
  title TEXT NOT NULL,
  placement cms.ad_placement NOT NULL,
  type TEXT NOT NULL DEFAULT 'image',
  image_url TEXT,
  link TEXT,
  adsense_code TEXT,
  priority INT NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'active',
  views INT NOT NULL DEFAULT 0,
  clicks INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cms.newsletter_subscribers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 5. ELECTION AUTOMATION & INDIAN HISTORICAL RESULTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS cms.elections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  election_type TEXT NOT NULL, -- lok_sabha | vidhan_sabha
  state TEXT NOT NULL DEFAULT 'India',
  year INT NOT NULL,
  total_seats INT NOT NULL,
  majority_mark INT NOT NULL,
  turnout_pct NUMERIC(5,2),
  status TEXT NOT NULL DEFAULT 'completed', -- upcoming | live | completed
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  automation_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cms.parties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  alliance TEXT DEFAULT 'Others', -- NDA | INDIA | Others
  color_hex TEXT NOT NULL DEFAULT '#163C80',
  symbol_name TEXT
);

CREATE TABLE IF NOT EXISTS cms.election_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  election_id UUID NOT NULL REFERENCES cms.elections(id) ON DELETE CASCADE,
  constituency_name TEXT NOT NULL,
  constituency_code TEXT NOT NULL,
  state TEXT NOT NULL,
  reserved_category TEXT DEFAULT 'GEN',
  candidate_name TEXT NOT NULL,
  party_code TEXT NOT NULL REFERENCES cms.parties(code),
  alliance TEXT DEFAULT 'Others',
  votes INT NOT NULL DEFAULT 0,
  vote_share_pct NUMERIC(5,2) DEFAULT 0,
  runner_up_name TEXT,
  runner_up_party TEXT,
  margin INT NOT NULL DEFAULT 0,
  result_status TEXT NOT NULL DEFAULT 'won', -- leading | won | trailing
  is_manually_locked BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 6. ASTROLOGY PROFILES, 15 INTELLIGENCE REPORTS, POSTER STUDIO & INSTA STORIES
-- ============================================================================
CREATE TABLE IF NOT EXISTS cms.astro_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES cms.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  birth_date DATE NOT NULL,
  birth_time TEXT NOT NULL,
  birth_place TEXT NOT NULL,
  latitude NUMERIC(8,4) NOT NULL,
  longitude NUMERIC(8,4) NOT NULL,
  timezone_offset NUMERIC(4,2) NOT NULL DEFAULT 5.5,
  chart_payload JSONB NOT NULL,
  reports_payload JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cms.news_stories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  category_slug TEXT DEFAULT 'india',
  linked_article_slug TEXT,
  story_mode TEXT NOT NULL DEFAULT 'evergreen', -- ephemeral_24h | evergreen
  cover_image TEXT,
  status TEXT NOT NULL DEFAULT 'published',
  views INT NOT NULL DEFAULT 0,
  shares INT NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ,
  created_by_id UUID REFERENCES cms.users(id) ON DELETE SET NULL,
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cms.news_story_slides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  story_id UUID NOT NULL REFERENCES cms.news_stories(id) ON DELETE CASCADE,
  slide_order INT NOT NULL DEFAULT 0,
  media_type TEXT NOT NULL DEFAULT 'image',
  media_url TEXT,
  bg_color TEXT DEFAULT '#163C80',
  kicker TEXT,
  headline TEXT NOT NULL,
  caption TEXT,
  cta_label TEXT,
  cta_url TEXT,
  poll_question TEXT,
  poll_options JSONB DEFAULT '[]'::jsonb,
  duration_ms INT NOT NULL DEFAULT 6000
);

CREATE TABLE IF NOT EXISTS cms.generated_posters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  template_type TEXT NOT NULL, -- breaking | quote | election | astro | carousel
  aspect_ratio TEXT NOT NULL DEFAULT '1:1', -- 1:1 | 9:16 | 16:9
  payload JSONB NOT NULL,
  created_by_id UUID REFERENCES cms.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 7. ROW-LEVEL SECURITY (SUPABASE PUBLIC READ / ADMIN WRITE)
-- ============================================================================
ALTER TABLE cms.articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE cms.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE cms.live_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE cms.live_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE cms.elections ENABLE ROW LEVEL SECURITY;
ALTER TABLE cms.election_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE cms.news_stories ENABLE ROW LEVEL SECURITY;
ALTER TABLE cms.news_story_slides ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Public read approved articles" ON cms.articles FOR SELECT USING (status = 'approved' AND is_deleted = FALSE);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "Public read active categories" ON cms.categories FOR SELECT USING (status = 'active');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "Public read live events" ON cms.live_events FOR SELECT USING (status IN ('live', 'completed', 'scheduled'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "Public read published stories" ON cms.news_stories FOR SELECT USING (status = 'published');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================================
-- NATIONPATH INDIA — MIGRATION 004: DYNAMIC ADVERTISING MANAGEMENT SYSTEM
-- Additive, idempotent migration preserving all existing tables & data.
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS cms;

-- 1. Extend cms.advertisers with political/ECI compliance & agency metadata
ALTER TABLE IF EXISTS cms.advertisers
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS website TEXT,
  ADD COLUMN IF NOT EXISTS political_eligibility TEXT NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS eci_registration_no TEXT,
  ADD COLUMN IF NOT EXISTS notes TEXT;

-- 2. Centralized Ad Placements Inventory across all 8 sections
CREATE TABLE IF NOT EXISTS cms.ad_placements (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  section TEXT NOT NULL,
  device_scope TEXT NOT NULL DEFAULT 'all',
  desktop_size TEXT NOT NULL,
  tablet_size TEXT NOT NULL,
  mobile_size TEXT NOT NULL,
  format TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  description TEXT,
  default_paragraph_index INT,
  default_live_interval INT,
  allow_political BOOLEAN NOT NULL DEFAULT TRUE,
  allow_sponsored BOOLEAN NOT NULL DEFAULT TRUE,
  supports_exclusive BOOLEAN NOT NULL DEFAULT TRUE,
  target_category_slugs JSONB NOT NULL DEFAULT '[]'::jsonb,
  sort_order INT NOT NULL DEFAULT 100,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ad_placements_section ON cms.ad_placements(section, enabled);

-- 3. Multi-section Ad Campaigns
CREATE TABLE IF NOT EXISTS cms.ad_campaigns (
  id TEXT PRIMARY KEY,
  advertiser_id TEXT NOT NULL,
  advertiser_name TEXT NOT NULL,
  name TEXT NOT NULL,
  objective TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  approval_status TEXT NOT NULL DEFAULT 'pending',
  is_political BOOLEAN NOT NULL DEFAULT FALSE,
  is_sponsored BOOLEAN NOT NULL DEFAULT FALSE,
  is_exclusive BOOLEAN NOT NULL DEFAULT FALSE,
  sponsorship_scope TEXT,
  placement_codes JSONB NOT NULL DEFAULT '[]'::jsonb,
  sections JSONB NOT NULL DEFAULT '[]'::jsonb,
  target_category_slugs JSONB NOT NULL DEFAULT '[]'::jsonb,
  target_page_paths JSONB NOT NULL DEFAULT '[]'::jsonb,
  target_devices JSONB NOT NULL DEFAULT '["desktop","tablet","mobile"]'::jsonb,
  target_regions JSONB NOT NULL DEFAULT '[]'::jsonb,
  start_date TIMESTAMPTZ NOT NULL,
  end_date TIMESTAMPTZ NOT NULL,
  priority INT NOT NULL DEFAULT 50,
  rotation_mode TEXT NOT NULL DEFAULT 'weighted',
  weight INT NOT NULL DEFAULT 50,
  daily_cap INT,
  total_impression_cap INT,
  per_session_frequency_cap INT,
  budget_inr NUMERIC(14,2) NOT NULL DEFAULT 0,
  cpc_inr NUMERIC(10,2) NOT NULL DEFAULT 12,
  cpm_inr NUMERIC(10,2),
  spent_inr NUMERIC(14,2) NOT NULL DEFAULT 0,
  impressions INT NOT NULL DEFAULT 0,
  unique_impressions INT NOT NULL DEFAULT 0,
  clicks INT NOT NULL DEFAULT 0,
  disclosure_text TEXT,
  eci_certificate_ref TEXT,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ad_campaigns_status_dates ON cms.ad_campaigns(status, approval_status, start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_ad_campaigns_advertiser ON cms.ad_campaigns(advertiser_id);

-- 4. Multi-device Ad Creatives (Desktop / Tablet / Mobile + AdSense + Sponsored)
CREATE TABLE IF NOT EXISTS cms.ad_creatives (
  id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL REFERENCES cms.ad_campaigns(id) ON DELETE CASCADE,
  advertiser_id TEXT NOT NULL,
  title TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'image',
  desktop_image_url TEXT,
  tablet_image_url TEXT,
  mobile_image_url TEXT,
  alt_text TEXT NOT NULL,
  headline TEXT,
  description TEXT,
  cta_label TEXT,
  destination_url TEXT NOT NULL,
  adsense_slot_id TEXT,
  open_in_new_tab BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'active',
  impressions INT NOT NULL DEFAULT 0,
  unique_impressions INT NOT NULL DEFAULT 0,
  clicks INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ad_creatives_campaign ON cms.ad_creatives(campaign_id, status);

-- 5. Exclusive Sponsorship Locks
CREATE TABLE IF NOT EXISTS cms.ad_sponsorships (
  id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL REFERENCES cms.ad_campaigns(id) ON DELETE CASCADE,
  advertiser_id TEXT NOT NULL,
  advertiser_name TEXT NOT NULL,
  scope TEXT NOT NULL,
  section TEXT NOT NULL,
  target_category_slug TEXT,
  placement_codes JSONB NOT NULL DEFAULT '[]'::jsonb,
  start_date TIMESTAMPTZ NOT NULL,
  end_date TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled',
  exclusive_lock BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ad_sponsorships_dates ON cms.ad_sponsorships(scope, section, start_date, end_date);

-- 6. Campaign & Political ECI Approval Audit Trail
CREATE TABLE IF NOT EXISTS cms.ad_approvals (
  id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL,
  advertiser_id TEXT NOT NULL,
  advertiser_name TEXT NOT NULL,
  campaign_name TEXT NOT NULL,
  is_political BOOLEAN NOT NULL DEFAULT FALSE,
  eci_certificate_ref TEXT,
  eci_verified BOOLEAN NOT NULL DEFAULT FALSE,
  action TEXT NOT NULL,
  reviewer_name TEXT,
  reviewer_id TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Deduplicated Daily Analytics Rollups (Zero PII)
CREATE TABLE IF NOT EXISTS cms.ad_daily_stats (
  stat_key TEXT PRIMARY KEY,
  stat_date DATE NOT NULL,
  placement_code TEXT NOT NULL,
  section TEXT NOT NULL,
  campaign_id TEXT NOT NULL,
  creative_id TEXT NOT NULL,
  advertiser_id TEXT NOT NULL,
  device TEXT NOT NULL,
  impressions INT NOT NULL DEFAULT 0,
  unique_impressions INT NOT NULL DEFAULT 0,
  clicks INT NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_ad_daily_stats_date ON cms.ad_daily_stats(stat_date, section, campaign_id);

-- 8. Advertising System Insertion & Compliance Settings
CREATE TABLE IF NOT EXISTS cms.ad_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

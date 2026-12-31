CREATE TABLE IF NOT EXISTS ad_approvals (
  id TEXT NOT NULL PRIMARY KEY,
  campaign_id TEXT NOT NULL,
  advertiser_id TEXT NOT NULL,
  advertiser_name TEXT NOT NULL,
  campaign_name TEXT NOT NULL,
  is_political INTEGER NOT NULL,
  eci_certificate_ref TEXT,
  eci_verified INTEGER NOT NULL,
  action TEXT NOT NULL,
  reviewer_name TEXT,
  reviewer_id TEXT,
  notes TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ad_campaigns (
  id TEXT NOT NULL PRIMARY KEY,
  advertiser_id TEXT NOT NULL,
  advertiser_name TEXT NOT NULL,
  name TEXT NOT NULL,
  objective TEXT,
  status TEXT NOT NULL,
  approval_status TEXT NOT NULL,
  is_political INTEGER NOT NULL,
  is_sponsored INTEGER NOT NULL,
  is_exclusive INTEGER NOT NULL,
  sponsorship_scope TEXT,
  placement_codes TEXT NOT NULL,
  sections TEXT NOT NULL,
  target_category_slugs TEXT NOT NULL,
  target_page_paths TEXT NOT NULL,
  target_devices TEXT NOT NULL,
  target_regions TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  priority INTEGER NOT NULL,
  rotation_mode TEXT NOT NULL,
  weight INTEGER NOT NULL,
  daily_cap INTEGER,
  total_impression_cap INTEGER,
  per_session_frequency_cap INTEGER,
  budget_inr REAL NOT NULL,
  cpc_inr REAL NOT NULL,
  cpm_inr REAL,
  spent_inr REAL NOT NULL,
  impressions INTEGER NOT NULL,
  unique_impressions INTEGER NOT NULL,
  clicks INTEGER NOT NULL,
  disclosure_text TEXT,
  eci_certificate_ref TEXT,
  rejection_reason TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ad_creatives (
  id TEXT NOT NULL PRIMARY KEY,
  campaign_id TEXT NOT NULL,
  advertiser_id TEXT NOT NULL,
  title TEXT NOT NULL,
  type TEXT NOT NULL,
  desktop_image_url TEXT,
  tablet_image_url TEXT,
  mobile_image_url TEXT,
  alt_text TEXT NOT NULL,
  headline TEXT,
  description TEXT,
  cta_label TEXT,
  destination_url TEXT NOT NULL,
  adsense_slot_id TEXT,
  open_in_new_tab INTEGER NOT NULL,
  status TEXT NOT NULL,
  impressions INTEGER NOT NULL,
  unique_impressions INTEGER NOT NULL,
  clicks INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  approval_status TEXT NOT NULL,
  rejection_reason TEXT,
  reviewed_by TEXT,
  reviewed_at TEXT
);

CREATE TABLE IF NOT EXISTS ad_daily_stats (
  stat_key TEXT NOT NULL PRIMARY KEY,
  stat_date TEXT NOT NULL,
  placement_code TEXT NOT NULL,
  section TEXT NOT NULL,
  campaign_id TEXT NOT NULL,
  creative_id TEXT NOT NULL,
  advertiser_id TEXT NOT NULL,
  device TEXT NOT NULL,
  impressions INTEGER NOT NULL,
  unique_impressions INTEGER NOT NULL,
  clicks INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS ad_invoices (
  id TEXT NOT NULL PRIMARY KEY,
  invoice_number TEXT NOT NULL,
  advertiser_id TEXT NOT NULL,
  advertiser_name TEXT NOT NULL,
  status TEXT NOT NULL,
  issue_date TEXT NOT NULL,
  due_date TEXT,
  paid_at TEXT,
  subtotal_inr REAL NOT NULL,
  tax_inr REAL NOT NULL,
  total_inr REAL NOT NULL,
  paid_inr REAL NOT NULL,
  balance_inr REAL NOT NULL,
  line_items TEXT NOT NULL,
  campaign_ids TEXT NOT NULL,
  payment_reference TEXT,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ad_placements (
  id TEXT NOT NULL PRIMARY KEY,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  section TEXT NOT NULL,
  device_scope TEXT NOT NULL,
  desktop_size TEXT NOT NULL,
  tablet_size TEXT NOT NULL,
  mobile_size TEXT NOT NULL,
  format TEXT NOT NULL,
  enabled INTEGER NOT NULL,
  description TEXT,
  default_paragraph_index INTEGER,
  default_live_interval INTEGER,
  allow_political INTEGER NOT NULL,
  allow_sponsored INTEGER NOT NULL,
  supports_exclusive INTEGER NOT NULL,
  target_category_slugs TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ad_settings (
  id TEXT NOT NULL PRIMARY KEY,
  config TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ad_sponsorships (
  id TEXT NOT NULL PRIMARY KEY,
  campaign_id TEXT NOT NULL,
  advertiser_id TEXT NOT NULL,
  advertiser_name TEXT NOT NULL,
  scope TEXT NOT NULL,
  section TEXT NOT NULL,
  target_category_slug TEXT,
  placement_codes TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  status TEXT NOT NULL,
  exclusive_lock INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ads (
  id TEXT NOT NULL PRIMARY KEY,
  legacy_mongo_id TEXT,
  title TEXT NOT NULL,
  placement TEXT NOT NULL,
  type TEXT NOT NULL,
  image_url TEXT,
  link TEXT,
  adsense_code TEXT,
  priority INTEGER NOT NULL,
  status TEXT NOT NULL,
  views INTEGER NOT NULL,
  clicks INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  source_payload TEXT
);

CREATE TABLE IF NOT EXISTS advertisers (
  id TEXT NOT NULL PRIMARY KEY,
  company_name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  budget_inr INTEGER NOT NULL,
  active_slots INTEGER NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  legacy_mongo_id TEXT,
  source_payload TEXT,
  phone TEXT,
  website TEXT,
  political_eligibility TEXT NOT NULL,
  eci_registration_no TEXT,
  notes TEXT,
  gst_number TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS analytics_daily_rollups (
  stat_key TEXT NOT NULL PRIMARY KEY,
  stat_date TEXT NOT NULL,
  scope TEXT NOT NULL,
  entity_id TEXT,
  entity_label TEXT,
  views INTEGER NOT NULL,
  unique_sessions INTEGER NOT NULL,
  clicks INTEGER NOT NULL,
  shares INTEGER NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS analytics_events (
  id INTEGER NOT NULL PRIMARY KEY,
  event_id TEXT NOT NULL,
  event_name TEXT NOT NULL,
  module TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  visitor_hash TEXT,
  visitor_hash_day TEXT,
  referrer_host TEXT,
  device_class TEXT NOT NULL,
  path TEXT,
  properties TEXT NOT NULL,
  stat_date_ist TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  ingested_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS article_comments (
  id TEXT NOT NULL PRIMARY KEY,
  article_id TEXT NOT NULL,
  user_id TEXT,
  author_name TEXT NOT NULL,
  author_email TEXT,
  body TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS article_revisions (
  id TEXT NOT NULL PRIMARY KEY,
  article_id TEXT NOT NULL,
  version_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  excerpt TEXT,
  content TEXT NOT NULL,
  status TEXT NOT NULL,
  edited_by TEXT NOT NULL,
  change_note TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS article_slug_aliases (
  id TEXT NOT NULL PRIMARY KEY,
  article_id TEXT NOT NULL,
  old_slug TEXT NOT NULL,
  new_slug TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS url_redirects (
  id TEXT NOT NULL PRIMARY KEY,
  article_id TEXT NOT NULL,
  old_path TEXT NOT NULL,
  new_path TEXT NOT NULL,
  status_code INTEGER NOT NULL DEFAULT 301,
  source TEXT NOT NULL DEFAULT "url-migration-2026-11-30",
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_url_redirects_old_path ON url_redirects(old_path);
CREATE INDEX IF NOT EXISTS idx_url_redirects_article ON url_redirects(article_id);

CREATE TABLE IF NOT EXISTS articles (
  id TEXT NOT NULL PRIMARY KEY,
  legacy_mongo_id TEXT,
  title TEXT NOT NULL,
  slug TEXT NOT NULL,
  content TEXT NOT NULL,
  excerpt TEXT,
  category_id TEXT,
  subcategory_id TEXT,
  author_id TEXT,
  primary_image TEXT,
  primary_image_alt TEXT,
  images TEXT,
  video_url TEXT,
  image_source TEXT,
  image_credit TEXT,
  breaking INTEGER NOT NULL,
  flash INTEGER NOT NULL,
  featured INTEGER NOT NULL,
  is_editorial INTEGER NOT NULL,
  is_astrology INTEGER NOT NULL,
  is_deleted INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 0,
  is_editors_pick INTEGER NOT NULL,
  is_live INTEGER NOT NULL,
  breaking_start TEXT,
  breaking_end TEXT,
  homepage_priority INTEGER NOT NULL,
  breaking_priority INTEGER NOT NULL,
  status TEXT NOT NULL,
  published_at TEXT,
  scheduled_at TEXT,
  views INTEGER NOT NULL,
  likes INTEGER NOT NULL,
  shares INTEGER NOT NULL,
  insightful INTEGER NOT NULL,
  important INTEGER NOT NULL,
  surprising INTEGER NOT NULL,
  concerning INTEGER NOT NULL,
  short_brief TEXT,
  background TEXT,
  why_it_matters TEXT,
  whats_next TEXT,
  key_highlights TEXT,
  key_takeaways TEXT,
  timeline TEXT,
  expert_opinion TEXT,
  fact_check TEXT,
  faq_items TEXT,
  source_desk TEXT,
  translations TEXT,
  available_languages TEXT,
  ai_generated INTEGER NOT NULL,
  ai_quality_score INTEGER,
  ai_summary TEXT,
  astrology_payload TEXT,
  source_payload TEXT,
  tags TEXT,
  reading_time INTEGER,
  meta_title TEXT,
  meta_description TEXT,
  canonical_url TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  language TEXT NOT NULL,
  author_name TEXT,
no_index INTEGER NOT NULL,
   seo_keywords TEXT,
   is_premium INTEGER NOT NULL,
   -- Additive lifecycle columns for the 72h article retention purge.
   -- Existing tables need a one-time ALTER TABLE ADD COLUMN (nullable) plus a
   -- backfill before ARTICLE_RETENTION_PURGE_ENABLED/CONFIRM may be set; the
   -- cron fails closed while any of these are missing or unpopulated and never
   -- falls back to created_at.
   submitted_at TEXT,
   rejected_at TEXT,
   date_modified TEXT
);

CREATE TABLE IF NOT EXISTS astro_generation_logs (
  id TEXT NOT NULL PRIMARY KEY,
  user_id TEXT NOT NULL,
  chart_input_hash TEXT NOT NULL,
  is_free_credit_used INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS astro_profiles (
  id TEXT NOT NULL PRIMARY KEY,
  user_id TEXT,
  full_name TEXT NOT NULL,
  birth_date TEXT NOT NULL,
  birth_time TEXT NOT NULL,
  birth_place TEXT NOT NULL,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  timezone_offset REAL NOT NULL,
  chart_payload TEXT NOT NULL,
  reports_payload TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT NOT NULL PRIMARY KEY,
  actor_id TEXT,
  actor_name TEXT NOT NULL,
  actor_role TEXT,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  summary TEXT NOT NULL,
  metadata TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS authors (
  id TEXT NOT NULL PRIMARY KEY,
  legacy_mongo_id TEXT,
  user_id TEXT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  designation TEXT,
  bio TEXT,
  avatar TEXT,
  beat TEXT,
  public_profile INTEGER NOT NULL DEFAULT 0,
  expertise TEXT,
  location TEXT,
  social_links TEXT,
  is_active INTEGER NOT NULL,
  public_profile INTEGER NOT NULL DEFAULT 0,
  expertise TEXT,
  location TEXT,
  social_links TEXT,
  source_payload TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS candidates (
  id TEXT NOT NULL PRIMARY KEY,
  legacy_mongo_id TEXT,
  election_id TEXT NOT NULL,
  constituency_code TEXT NOT NULL,
  candidate_name TEXT NOT NULL,
  party_code TEXT NOT NULL,
  alliance TEXT NOT NULL,
  votes INTEGER NOT NULL,
  vote_share_pct REAL NOT NULL,
  result_status TEXT NOT NULL,
  source_payload TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT NOT NULL PRIMARY KEY,
  legacy_mongo_id TEXT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  description TEXT,
  intelligence_label TEXT,
  color TEXT,
  status TEXT NOT NULL,
  priority INTEGER NOT NULL,
  seo_title TEXT,
  seo_description TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  source_payload TEXT
);

CREATE TABLE IF NOT EXISTS cms_kv_meta (
  key TEXT NOT NULL PRIMARY KEY,
  updated_at TEXT NOT NULL
);
  key TEXT NOT NULL PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS constituencies (
  id TEXT NOT NULL PRIMARY KEY,
  legacy_mongo_id TEXT,
  election_id TEXT NOT NULL,
  constituency_name TEXT NOT NULL,
  constituency_code TEXT NOT NULL,
  state TEXT NOT NULL,
  reserved_category TEXT NOT NULL,
  electorate_count INTEGER,
  turnout_pct REAL,
  source_payload TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS election_alliances (
  id TEXT NOT NULL PRIMARY KEY,
  election_id TEXT NOT NULL,
  party_code TEXT NOT NULL,
  alliance TEXT NOT NULL,
  effective_from TEXT NOT NULL,
  effective_to TEXT,
  source_payload TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS election_boundaries (
  id TEXT NOT NULL PRIMARY KEY,
  constituency_code TEXT NOT NULL,
  election_type TEXT NOT NULL,
  state TEXT NOT NULL,
  boundary_version TEXT NOT NULL,
  geometry_json TEXT NOT NULL,
  properties TEXT,
  source_url TEXT,
  source_date TEXT,
  is_authoritative INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS election_import_batches (
  id TEXT NOT NULL PRIMARY KEY,
  election_id TEXT NOT NULL,
  import_type TEXT NOT NULL,
  source_url TEXT,
  source_description TEXT,
  status TEXT NOT NULL,
  total_rows INTEGER NOT NULL,
  successful_rows INTEGER NOT NULL,
  failed_rows INTEGER NOT NULL,
  error_details TEXT,
  started_by TEXT,
  started_at TEXT NOT NULL,
  completed_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS election_results (
  id TEXT NOT NULL PRIMARY KEY,
  election_id TEXT NOT NULL,
  constituency_name TEXT NOT NULL,
  constituency_code TEXT NOT NULL,
  state TEXT NOT NULL,
  reserved_category TEXT,
  candidate_name TEXT NOT NULL,
  party_code TEXT NOT NULL,
  alliance TEXT,
  votes INTEGER NOT NULL,
  vote_share_pct REAL,
  runner_up_name TEXT,
  runner_up_party TEXT,
  margin INTEGER NOT NULL,
  result_status TEXT NOT NULL,
  is_manually_locked INTEGER NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS election_schedules (
  id TEXT NOT NULL PRIMARY KEY,
  election_id TEXT NOT NULL,
  phase_name TEXT NOT NULL,
  phase_order INTEGER NOT NULL,
  notification_date TEXT,
  nomination_start_date TEXT,
  nomination_end_date TEXT,
  scrutiny_date TEXT,
  withdrawal_date TEXT,
  polling_date TEXT,
  counting_date TEXT,
  result_date TEXT,
  status TEXT NOT NULL,
  source_payload TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS elections (
  id TEXT NOT NULL PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  election_type TEXT NOT NULL,
  state TEXT NOT NULL,
  year INTEGER NOT NULL,
  total_seats INTEGER NOT NULL,
  majority_mark INTEGER NOT NULL,
  turnout_pct REAL,
  status TEXT NOT NULL,
  is_featured INTEGER NOT NULL,
  automation_enabled INTEGER NOT NULL,
  last_synced_at TEXT,
  created_at TEXT NOT NULL,
  feed_url TEXT,
  data_confidence TEXT NOT NULL,
  source_payload TEXT,
  party_tallies TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS generated_posters (
  id TEXT NOT NULL PRIMARY KEY,
  title TEXT NOT NULL,
  template_type TEXT NOT NULL,
  aspect_ratio TEXT NOT NULL,
  payload TEXT NOT NULL,
  created_by_id TEXT,
  created_at TEXT NOT NULL,
  source_payload TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS grievances (
  id TEXT NOT NULL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  type TEXT NOT NULL,
  article_url TEXT,
  message TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ingested_feeds (
  id TEXT NOT NULL PRIMARY KEY,
  legacy_mongo_id TEXT,
  source_id TEXT,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  source_url TEXT NOT NULL,
  image_url TEXT,
  priority_score INTEGER NOT NULL,
  trending_score INTEGER NOT NULL,
  status TEXT NOT NULL,
  generated_article_id TEXT,
  published_at TEXT NOT NULL,
  fetched_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS kids_learning_modules (
  id TEXT NOT NULL PRIMARY KEY,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  hindi_title TEXT,
  subject TEXT NOT NULL,
  age_group TEXT NOT NULL,
  summary TEXT NOT NULL,
  hindi_summary TEXT,
  content TEXT NOT NULL,
  cover_image TEXT,
  fun_facts TEXT NOT NULL,
  flashcards TEXT NOT NULL,
  reading_minutes INTEGER NOT NULL,
  quiz TEXT NOT NULL,
  is_featured INTEGER NOT NULL,
  published_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS kids_quiz_submissions (
  id TEXT NOT NULL PRIMARY KEY,
  lesson_id TEXT NOT NULL,
  total_questions INTEGER NOT NULL,
  correct_count INTEGER NOT NULL,
  score_percent INTEGER NOT NULL,
  submitted_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS live_events (
  id TEXT NOT NULL PRIMARY KEY,
  legacy_mongo_id TEXT,
  title TEXT NOT NULL,
  slug TEXT NOT NULL,
  description TEXT,
  segment TEXT NOT NULL,
  cover_image TEXT,
  status TEXT NOT NULL,
  is_featured INTEGER NOT NULL,
  show_on_homepage INTEGER NOT NULL,
  show_in_live_center INTEGER NOT NULL,
  enable_automation INTEGER NOT NULL,
  update_count INTEGER NOT NULL,
  last_update_at TEXT,
  created_by_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  source_payload TEXT
);

CREATE TABLE IF NOT EXISTS live_sources (
  id TEXT NOT NULL PRIMARY KEY,
  name TEXT NOT NULL,
  source_type TEXT NOT NULL,
  url TEXT,
  rss_url TEXT,
  api_url TEXT,
  default_segment TEXT,
  is_active INTEGER NOT NULL,
  priority INTEGER NOT NULL,
  trust_level TEXT,
  payload TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS live_updates (
  id TEXT NOT NULL PRIMARY KEY,
  legacy_mongo_id TEXT,
  event_id TEXT NOT NULL,
  headline TEXT,
  content TEXT NOT NULL,
  type TEXT NOT NULL,
  status TEXT NOT NULL,
  verification_status TEXT NOT NULL,
  is_breaking INTEGER NOT NULL,
  is_pinned INTEGER NOT NULL,
  source_name TEXT,
  source_url TEXT,
  image_url TEXT,
  author_id TEXT,
  is_automated INTEGER NOT NULL,
  published_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS magazines (
  id TEXT NOT NULL PRIMARY KEY,
  title TEXT NOT NULL,
  issue_number TEXT NOT NULL,
  published_month TEXT NOT NULL,
  cover_headline TEXT NOT NULL,
  article_ids TEXT,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS media_assets (
  id TEXT NOT NULL PRIMARY KEY,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  alt_text TEXT,
  credit TEXT,
  folder TEXT NOT NULL,
  storage TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER,
  uploaded_by TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS news_sources (
  id TEXT NOT NULL PRIMARY KEY,
  legacy_mongo_id TEXT,
  name TEXT NOT NULL,
  rss_url TEXT NOT NULL,
  category TEXT,
  region TEXT,
  priority_weight INTEGER NOT NULL,
  is_active INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS news_stories (
  id TEXT NOT NULL PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT NOT NULL,
  category_slug TEXT,
  linked_article_slug TEXT,
  story_mode TEXT NOT NULL,
  cover_image TEXT,
  status TEXT NOT NULL,
  views INTEGER NOT NULL,
  shares INTEGER NOT NULL,
  expires_at TEXT,
  created_by_id TEXT,
  published_at TEXT NOT NULL,
  legacy_mongo_id TEXT,
  source_payload TEXT
);

CREATE TABLE IF NOT EXISTS news_story_slides (
  id TEXT NOT NULL PRIMARY KEY,
  story_id TEXT NOT NULL,
  slide_order INTEGER NOT NULL,
  media_type TEXT NOT NULL,
  media_url TEXT,
  bg_color TEXT,
  kicker TEXT,
  headline TEXT NOT NULL,
  caption TEXT,
  cta_label TEXT,
  cta_url TEXT,
  poll_question TEXT,
  poll_options TEXT,
  duration_ms INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS newsletter_campaigns (
  id TEXT NOT NULL PRIMARY KEY,
  subject TEXT NOT NULL,
  preview_text TEXT NOT NULL,
  body_html TEXT NOT NULL,
  recipient_count INTEGER NOT NULL,
  delivered_count INTEGER NOT NULL,
  provider TEXT NOT NULL,
  sent_by TEXT NOT NULL,
  sent_at TEXT NOT NULL,
  status TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id TEXT NOT NULL PRIMARY KEY,
  email TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS parties (
  id TEXT NOT NULL PRIMARY KEY,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  alliance TEXT,
  color_hex TEXT NOT NULL,
  symbol_name TEXT
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id TEXT NOT NULL PRIMARY KEY,
  user_id TEXT NOT NULL,
  email TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payment_transactions (
  id TEXT NOT NULL PRIMARY KEY,
  user_id TEXT NOT NULL,
  plan_code TEXT NOT NULL,
  amount_inr INTEGER NOT NULL,
  currency TEXT NOT NULL,
  order_id TEXT NOT NULL,
  payment_id TEXT NOT NULL,
  signature TEXT,
  status TEXT NOT NULL,
  metadata TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  provider TEXT NOT NULL,
  claim_expires_at TEXT,
  claim_token TEXT
);

CREATE TABLE IF NOT EXISTS plan_features (
  id TEXT NOT NULL PRIMARY KEY,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  product TEXT,
  description TEXT,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS poll_options (
  id TEXT NOT NULL PRIMARY KEY,
  legacy_mongo_id TEXT,
  poll_id TEXT NOT NULL,
  text TEXT NOT NULL,
  votes INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS polls (
  id TEXT NOT NULL PRIMARY KEY,
  legacy_mongo_id TEXT,
  question TEXT NOT NULL,
  slug TEXT,
  category TEXT,
  status TEXT NOT NULL,
  total_votes INTEGER NOT NULL,
  published_at TEXT,
  expires_at TEXT,
  created_by_id TEXT,
  created_at TEXT NOT NULL,
  source_payload TEXT
);

CREATE TABLE IF NOT EXISTS push_tokens (
  id TEXT NOT NULL PRIMARY KEY,
  token TEXT NOT NULL,
  user_id TEXT,
  platform TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rag_chunks (
  id TEXT NOT NULL PRIMARY KEY,
  document_id TEXT NOT NULL,
  chunk_index INTEGER NOT NULL,
  content TEXT NOT NULL,
  token_estimate INTEGER NOT NULL,
  embedding TEXT,
  metadata TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rag_documents (
  id TEXT NOT NULL PRIMARY KEY,
  title TEXT NOT NULL,
  source_type TEXT NOT NULL,
  source_url TEXT,
  category_slug TEXT,
  language TEXT NOT NULL,
  tags TEXT,
  status TEXT NOT NULL,
  chunk_count INTEGER NOT NULL,
  char_count INTEGER NOT NULL,
  uploaded_by TEXT,
  error_message TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS subcategories (
  id TEXT NOT NULL PRIMARY KEY,
  legacy_mongo_id TEXT,
  category_id TEXT NOT NULL,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL,
  priority INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  source_payload TEXT,
  seo_title TEXT,
  seo_description TEXT
);

CREATE TABLE IF NOT EXISTS subscription_plans (
  id TEXT NOT NULL PRIMARY KEY,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  product TEXT,
  plan_type TEXT,
  billing_cycle TEXT,
  price INTEGER NOT NULL,
  original_price INTEGER,
  discount INTEGER,
  currency TEXT NOT NULL,
  duration_days INTEGER NOT NULL,
  features TEXT NOT NULL,
  description TEXT,
  short_description TEXT,
  badge TEXT,
  is_popular INTEGER NOT NULL,
  is_recommended INTEGER NOT NULL,
  status TEXT NOT NULL,
  display_order INTEGER NOT NULL,
  payload TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  plan_code TEXT,
  price_inr INTEGER,
  billing_interval TEXT,
  entitlements TEXT NOT NULL,
  is_active INTEGER NOT NULL,
  sort_order INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT NOT NULL PRIMARY KEY,
  user_id TEXT NOT NULL,
  plan_code TEXT NOT NULL,
  amount_inr INTEGER NOT NULL,
  status TEXT NOT NULL,
  cancel_at_period_end INTEGER NOT NULL,
  cancelled_at TEXT,
  starts_at TEXT NOT NULL,
  expires_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  payment_id TEXT,
  order_id TEXT
);

CREATE TABLE IF NOT EXISTS topics (
  id TEXT NOT NULL PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  article_count INTEGER NOT NULL,
  is_trending INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_emails (
  id TEXT NOT NULL PRIMARY KEY,
  legacy_mongo_id TEXT,
  user_id TEXT NOT NULL,
  email TEXT NOT NULL,
  is_verified INTEGER NOT NULL,
  verified_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_otps (
  id TEXT NOT NULL PRIMARY KEY,
  channel TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  otp_hash TEXT NOT NULL,
  purpose TEXT NOT NULL,
  attempts INTEGER NOT NULL,
  max_attempts INTEGER NOT NULL,
  user_id TEXT,
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_phones (
  id TEXT NOT NULL PRIMARY KEY,
  legacy_mongo_id TEXT,
  user_id TEXT NOT NULL,
  phone TEXT NOT NULL,
  is_verified INTEGER NOT NULL,
  verified_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_subscriptions (
  id TEXT NOT NULL PRIMARY KEY,
  user_id TEXT NOT NULL,
  plan_code TEXT NOT NULL,
  amount_inr INTEGER NOT NULL,
  status TEXT NOT NULL,
  payment_provider TEXT,
  provider_order_id TEXT,
  provider_payment_id TEXT,
  starts_at TEXT NOT NULL,
  expires_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT NOT NULL PRIMARY KEY,
  legacy_mongo_id TEXT,
  name TEXT,
  email TEXT,
  mobile TEXT,
  avatar TEXT,
  password_hash TEXT,
  provider TEXT NOT NULL,
  provider_id TEXT,
  role TEXT NOT NULL,
  status TEXT NOT NULL,
  is_active INTEGER NOT NULL,
  free_charts_used INTEGER NOT NULL,
  free_chart_limit INTEGER NOT NULL,
  subscription_tier TEXT NOT NULL,
  subscription_expires_at TEXT,
  profile TEXT,
  permissions TEXT,
  birth_profile TEXT,
  last_login_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  source_payload TEXT
);

CREATE TABLE IF NOT EXISTS webhook_events (
  id TEXT NOT NULL PRIMARY KEY,
  provider TEXT NOT NULL,
  event_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  processed INTEGER NOT NULL,
  processed_at TEXT,
  received_at TEXT NOT NULL,
  payload TEXT NOT NULL,
  error TEXT,
  claim_expires_at TEXT,
  claim_token TEXT
);

CREATE TABLE IF NOT EXISTS zodiac_horoscopes (
  id TEXT NOT NULL PRIMARY KEY,
  slug TEXT NOT NULL,
  zodiac TEXT NOT NULL,
  record_type TEXT NOT NULL,
  payload TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- INDEXES (converted names best-effort)
CREATE UNIQUE INDEX IF NOT EXISTS ad_approvals_pkey ON ad_approvals  (id);
CREATE UNIQUE INDEX IF NOT EXISTS ad_campaigns_pkey ON ad_campaigns  (id);
CREATE INDEX IF NOT EXISTS idx_ad_campaigns_advertiser ON ad_campaigns  (advertiser_id);
CREATE INDEX IF NOT EXISTS idx_ad_campaigns_status_dates ON ad_campaigns  (status, approval_status, start_date, end_date);
CREATE UNIQUE INDEX IF NOT EXISTS ad_creatives_pkey ON ad_creatives  (id);
CREATE INDEX IF NOT EXISTS idx_ad_creatives_approval_status ON ad_creatives  (approval_status);
CREATE INDEX IF NOT EXISTS idx_ad_creatives_campaign ON ad_creatives  (campaign_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS ad_daily_stats_pkey ON ad_daily_stats  (stat_key);
CREATE INDEX IF NOT EXISTS idx_ad_daily_stats_date ON ad_daily_stats  (stat_date, section, campaign_id);
CREATE UNIQUE INDEX IF NOT EXISTS ad_invoices_invoice_number_key ON ad_invoices  (invoice_number);
CREATE UNIQUE INDEX IF NOT EXISTS ad_invoices_pkey ON ad_invoices  (id);
CREATE INDEX IF NOT EXISTS idx_ad_invoices_advertiser ON ad_invoices  (advertiser_id);
CREATE INDEX IF NOT EXISTS idx_ad_invoices_invoice_number ON ad_invoices  (invoice_number);
CREATE INDEX IF NOT EXISTS idx_ad_invoices_status ON ad_invoices  (status);
CREATE UNIQUE INDEX IF NOT EXISTS ad_placements_code_key ON ad_placements  (code);
CREATE UNIQUE INDEX IF NOT EXISTS ad_placements_pkey ON ad_placements  (id);
CREATE INDEX IF NOT EXISTS idx_ad_placements_section ON ad_placements  (section, enabled);
CREATE UNIQUE INDEX IF NOT EXISTS ad_settings_pkey ON ad_settings  (id);
CREATE UNIQUE INDEX IF NOT EXISTS ad_sponsorships_pkey ON ad_sponsorships  (id);
CREATE INDEX IF NOT EXISTS idx_ad_sponsorships_dates ON ad_sponsorships  (scope, section, start_date, end_date);
CREATE UNIQUE INDEX IF NOT EXISTS ads_legacy_mongo_id_key ON ads  (legacy_mongo_id);
CREATE UNIQUE INDEX IF NOT EXISTS ads_pkey ON ads  (id);
CREATE UNIQUE INDEX IF NOT EXISTS advertisers_legacy_mongo_id_key ON advertisers  (legacy_mongo_id);
CREATE UNIQUE INDEX IF NOT EXISTS advertisers_pkey ON advertisers  (id);
CREATE INDEX IF NOT EXISTS idx_advertisers_political_eligibility ON advertisers  (political_eligibility);
CREATE INDEX IF NOT EXISTS idx_advertisers_status ON advertisers  (status);
CREATE UNIQUE INDEX IF NOT EXISTS analytics_daily_rollups_pkey ON analytics_daily_rollups  (stat_key);
CREATE INDEX IF NOT EXISTS idx_analytics_rollups_scope_date ON analytics_daily_rollups  (scope, stat_date DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_rollups_scope_entity_date ON analytics_daily_rollups  (scope, entity_id, stat_date DESC);
CREATE UNIQUE INDEX IF NOT EXISTS analytics_events_event_id_key ON analytics_events  (event_id);
CREATE UNIQUE INDEX IF NOT EXISTS analytics_events_pkey ON analytics_events  (id);
CREATE INDEX IF NOT EXISTS idx_analytics_events_entity_time ON analytics_events  (entity_type, entity_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_istdate_module ON analytics_events  (stat_date_ist, module);
CREATE INDEX IF NOT EXISTS idx_analytics_events_module_time ON analytics_events  (module, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_name_time ON analytics_events  (event_name, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_visitor_day ON analytics_events  (stat_date_ist, visitor_hash_day);
CREATE UNIQUE INDEX IF NOT EXISTS article_comments_pkey ON article_comments  (id);
CREATE INDEX IF NOT EXISTS idx_article_comments_article ON article_comments  (article_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS article_revisions_pkey ON article_revisions  (id);
CREATE INDEX IF NOT EXISTS idx_article_revisions_article ON article_revisions  (article_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS article_slug_aliases_old_slug_key ON article_slug_aliases  (old_slug);
CREATE UNIQUE INDEX IF NOT EXISTS article_slug_aliases_pkey ON article_slug_aliases  (id);
CREATE INDEX IF NOT EXISTS idx_article_slug_aliases_article ON article_slug_aliases  (article_id);
CREATE UNIQUE INDEX IF NOT EXISTS articles_legacy_mongo_id_key ON articles  (legacy_mongo_id);
CREATE UNIQUE INDEX IF NOT EXISTS articles_pkey ON articles  (id);
CREATE UNIQUE INDEX IF NOT EXISTS articles_slug_key ON articles  (slug);
CREATE INDEX IF NOT EXISTS idx_articles_breaking ON articles  (breaking, breaking_priority DESC) WHERE (is_deleted = false);
CREATE INDEX IF NOT EXISTS idx_articles_category ON articles  (category_id);
CREATE INDEX IF NOT EXISTS idx_articles_is_premium ON articles  (is_premium);
CREATE INDEX IF NOT EXISTS idx_articles_language ON articles  (language);
CREATE INDEX IF NOT EXISTS idx_articles_legacy_mongo ON articles  (legacy_mongo_id);
CREATE INDEX IF NOT EXISTS idx_articles_scheduled_at ON articles  (scheduled_at) WHERE (scheduled_at IS NOT NULL);
CREATE INDEX IF NOT EXISTS idx_articles_status_published ON articles  (status, published_at DESC) WHERE (is_deleted = false);
CREATE INDEX IF NOT EXISTS idx_articles_status_deleted_id ON articles  (status, is_deleted, id);
CREATE UNIQUE INDEX IF NOT EXISTS astro_generation_logs_pkey ON astro_generation_logs  (id);
CREATE UNIQUE INDEX IF NOT EXISTS astro_profiles_pkey ON astro_profiles  (id);
CREATE UNIQUE INDEX IF NOT EXISTS audit_logs_pkey ON audit_logs  (id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs  (created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS authors_legacy_mongo_id_key ON authors  (legacy_mongo_id);
CREATE UNIQUE INDEX IF NOT EXISTS authors_pkey ON authors  (id);
CREATE UNIQUE INDEX IF NOT EXISTS authors_slug_key ON authors  (slug);
CREATE UNIQUE INDEX IF NOT EXISTS candidates_legacy_mongo_id_key ON candidates  (legacy_mongo_id);
CREATE UNIQUE INDEX IF NOT EXISTS candidates_pkey ON candidates  (id);
CREATE INDEX IF NOT EXISTS idx_candidates_elec_const ON candidates  (election_id, constituency_code);
CREATE UNIQUE INDEX IF NOT EXISTS categories_legacy_mongo_id_key ON categories  (legacy_mongo_id);
CREATE UNIQUE INDEX IF NOT EXISTS categories_pkey ON categories  (id);
CREATE UNIQUE INDEX IF NOT EXISTS categories_slug_key ON categories  (slug);
CREATE UNIQUE INDEX IF NOT EXISTS cms_kv_state_pkey ON cms_kv_state  (key);
CREATE UNIQUE INDEX IF NOT EXISTS constituencies_election_id_constituency_code_key ON constituencies  (election_id, constituency_code);
CREATE UNIQUE INDEX IF NOT EXISTS constituencies_legacy_mongo_id_key ON constituencies  (legacy_mongo_id);
CREATE UNIQUE INDEX IF NOT EXISTS constituencies_pkey ON constituencies  (id);
CREATE INDEX IF NOT EXISTS idx_constituencies_elec ON constituencies  (election_id);
CREATE UNIQUE INDEX IF NOT EXISTS election_alliances_election_id_party_code_effective_from_key ON election_alliances  (election_id, party_code, effective_from);
CREATE UNIQUE INDEX IF NOT EXISTS election_alliances_pkey ON election_alliances  (id);
CREATE INDEX IF NOT EXISTS idx_election_alliances_election ON election_alliances  (election_id);
CREATE INDEX IF NOT EXISTS idx_election_alliances_party ON election_alliances  (party_code);
CREATE UNIQUE INDEX IF NOT EXISTS election_boundaries_constituency_code_election_type_boundar_key ON election_boundaries  (constituency_code, election_type, boundary_version);
CREATE UNIQUE INDEX IF NOT EXISTS election_boundaries_pkey ON election_boundaries  (id);
CREATE INDEX IF NOT EXISTS idx_election_boundaries_code_type ON election_boundaries  (constituency_code, election_type);
CREATE INDEX IF NOT EXISTS idx_election_boundaries_state ON election_boundaries  (state);
CREATE UNIQUE INDEX IF NOT EXISTS election_import_batches_pkey ON election_import_batches  (id);
CREATE INDEX IF NOT EXISTS idx_election_import_batches_election ON election_import_batches  (election_id);
CREATE INDEX IF NOT EXISTS idx_election_import_batches_status ON election_import_batches  (status);
CREATE UNIQUE INDEX IF NOT EXISTS election_results_pkey ON election_results  (id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_election_results_elec_const ON election_results  (election_id, constituency_code);
CREATE INDEX IF NOT EXISTS idx_election_results_state ON election_results  (election_id, state);
CREATE UNIQUE INDEX IF NOT EXISTS election_schedules_election_id_phase_name_key ON election_schedules  (election_id, phase_name);
CREATE UNIQUE INDEX IF NOT EXISTS election_schedules_pkey ON election_schedules  (id);
CREATE INDEX IF NOT EXISTS idx_election_schedules_election ON election_schedules  (election_id);
CREATE UNIQUE INDEX IF NOT EXISTS elections_pkey ON elections  (id);
CREATE UNIQUE INDEX IF NOT EXISTS elections_slug_key ON elections  (slug);
CREATE UNIQUE INDEX IF NOT EXISTS generated_posters_pkey ON generated_posters  (id);
CREATE UNIQUE INDEX IF NOT EXISTS grievances_pkey ON grievances  (id);
CREATE UNIQUE INDEX IF NOT EXISTS ingested_feeds_legacy_mongo_id_key ON ingested_feeds  (legacy_mongo_id);
CREATE UNIQUE INDEX IF NOT EXISTS ingested_feeds_pkey ON ingested_feeds  (id);
CREATE UNIQUE INDEX IF NOT EXISTS ingested_feeds_source_url_key ON ingested_feeds  (source_url);
CREATE INDEX IF NOT EXISTS idx_kids_modules_subject_age ON kids_learning_modules  (subject, age_group, is_featured DESC);
CREATE UNIQUE INDEX IF NOT EXISTS kids_learning_modules_pkey ON kids_learning_modules  (id);
CREATE UNIQUE INDEX IF NOT EXISTS kids_learning_modules_slug_key ON kids_learning_modules  (slug);
CREATE UNIQUE INDEX IF NOT EXISTS kids_quiz_submissions_pkey ON kids_quiz_submissions  (id);
CREATE UNIQUE INDEX IF NOT EXISTS live_events_legacy_mongo_id_key ON live_events  (legacy_mongo_id);
CREATE UNIQUE INDEX IF NOT EXISTS live_events_pkey ON live_events  (id);
CREATE UNIQUE INDEX IF NOT EXISTS live_events_slug_key ON live_events  (slug);
CREATE UNIQUE INDEX IF NOT EXISTS live_sources_pkey ON live_sources  (id);
CREATE UNIQUE INDEX IF NOT EXISTS live_updates_legacy_mongo_id_key ON live_updates  (legacy_mongo_id);
CREATE UNIQUE INDEX IF NOT EXISTS live_updates_pkey ON live_updates  (id);
CREATE UNIQUE INDEX IF NOT EXISTS magazines_pkey ON magazines  (id);
CREATE UNIQUE INDEX IF NOT EXISTS media_assets_pkey ON media_assets  (id);
CREATE UNIQUE INDEX IF NOT EXISTS news_sources_legacy_mongo_id_key ON news_sources  (legacy_mongo_id);
CREATE UNIQUE INDEX IF NOT EXISTS news_sources_pkey ON news_sources  (id);
CREATE UNIQUE INDEX IF NOT EXISTS news_sources_rss_url_key ON news_sources  (rss_url);
CREATE UNIQUE INDEX IF NOT EXISTS news_stories_legacy_mongo_id_key ON news_stories  (legacy_mongo_id);
CREATE UNIQUE INDEX IF NOT EXISTS news_stories_pkey ON news_stories  (id);
CREATE UNIQUE INDEX IF NOT EXISTS news_stories_slug_key ON news_stories  (slug);
CREATE UNIQUE INDEX IF NOT EXISTS news_story_slides_pkey ON news_story_slides  (id);
CREATE UNIQUE INDEX IF NOT EXISTS newsletter_campaigns_pkey ON newsletter_campaigns  (id);
CREATE UNIQUE INDEX IF NOT EXISTS newsletter_subscribers_email_key ON newsletter_subscribers  (email);
CREATE UNIQUE INDEX IF NOT EXISTS newsletter_subscribers_pkey ON newsletter_subscribers  (id);
CREATE UNIQUE INDEX IF NOT EXISTS parties_code_key ON parties  (code);
CREATE UNIQUE INDEX IF NOT EXISTS parties_pkey ON parties  (id);
CREATE UNIQUE INDEX IF NOT EXISTS password_reset_tokens_pkey ON password_reset_tokens  (id);
CREATE UNIQUE INDEX IF NOT EXISTS password_reset_tokens_token_hash_key ON password_reset_tokens  (token_hash);
CREATE INDEX IF NOT EXISTS idx_payment_transactions_payment_id ON payment_transactions  (payment_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_transactions_payment_id_unique ON payment_transactions  (payment_id);
CREATE INDEX IF NOT EXISTS idx_payment_transactions_status ON payment_transactions  (status);
CREATE INDEX IF NOT EXISTS idx_payment_transactions_user_id ON payment_transactions  (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS payment_transactions_pkey ON payment_transactions  (id);
CREATE UNIQUE INDEX IF NOT EXISTS plan_features_pkey ON plan_features  (id);
CREATE UNIQUE INDEX IF NOT EXISTS plan_features_slug_key ON plan_features  (slug);
CREATE UNIQUE INDEX IF NOT EXISTS poll_options_legacy_mongo_id_key ON poll_options  (legacy_mongo_id);
CREATE UNIQUE INDEX IF NOT EXISTS poll_options_pkey ON poll_options  (id);
CREATE UNIQUE INDEX IF NOT EXISTS polls_legacy_mongo_id_key ON polls  (legacy_mongo_id);
CREATE UNIQUE INDEX IF NOT EXISTS polls_pkey ON polls  (id);
CREATE UNIQUE INDEX IF NOT EXISTS polls_slug_key ON polls  (slug);
CREATE UNIQUE INDEX IF NOT EXISTS push_tokens_pkey ON push_tokens  (id);
CREATE UNIQUE INDEX IF NOT EXISTS push_tokens_token_key ON push_tokens  (token);
CREATE INDEX IF NOT EXISTS idx_rag_chunks_doc ON rag_chunks  (document_id, chunk_index);
CREATE UNIQUE INDEX IF NOT EXISTS rag_chunks_pkey ON rag_chunks  (id);
CREATE UNIQUE INDEX IF NOT EXISTS rag_documents_pkey ON rag_documents  (id);
CREATE UNIQUE INDEX IF NOT EXISTS subcategories_category_id_slug_key ON subcategories  (category_id, slug);
CREATE UNIQUE INDEX IF NOT EXISTS subcategories_legacy_mongo_id_key ON subcategories  (legacy_mongo_id);
CREATE UNIQUE INDEX IF NOT EXISTS subcategories_pkey ON subcategories  (id);
CREATE INDEX IF NOT EXISTS idx_subscription_plans_is_active ON subscription_plans  (is_active);
CREATE INDEX IF NOT EXISTS idx_subscription_plans_plan_code ON subscription_plans  (plan_code);
CREATE UNIQUE INDEX IF NOT EXISTS subscription_plans_pkey ON subscription_plans  (id);
CREATE UNIQUE INDEX IF NOT EXISTS subscription_plans_plan_code_key ON subscription_plans  (plan_code);
CREATE UNIQUE INDEX IF NOT EXISTS subscription_plans_slug_key ON subscription_plans  (slug);
CREATE INDEX IF NOT EXISTS idx_subscriptions_expires_at ON subscriptions  (expires_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_subscriptions_payment_id_unique ON subscriptions  (payment_id) WHERE ((payment_id IS NOT NULL) AND (payment_id <> '') AND (plan_code <> 'free'));
CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions  (status);
CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id ON subscriptions  (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_pkey ON subscriptions  (id);
CREATE UNIQUE INDEX IF NOT EXISTS topics_pkey ON topics  (id);
CREATE UNIQUE INDEX IF NOT EXISTS topics_slug_key ON topics  (slug);
CREATE UNIQUE INDEX IF NOT EXISTS user_emails_email_key ON user_emails  (email);
CREATE UNIQUE INDEX IF NOT EXISTS user_emails_legacy_mongo_id_key ON user_emails  (legacy_mongo_id);
CREATE UNIQUE INDEX IF NOT EXISTS user_emails_pkey ON user_emails  (id);
CREATE UNIQUE INDEX IF NOT EXISTS user_otps_pkey ON user_otps  (id);
CREATE UNIQUE INDEX IF NOT EXISTS user_phones_legacy_mongo_id_key ON user_phones  (legacy_mongo_id);
CREATE UNIQUE INDEX IF NOT EXISTS user_phones_phone_key ON user_phones  (phone);
CREATE UNIQUE INDEX IF NOT EXISTS user_phones_pkey ON user_phones  (id);
CREATE UNIQUE INDEX IF NOT EXISTS user_subscriptions_pkey ON user_subscriptions  (id);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_key ON users  (email);
CREATE UNIQUE INDEX IF NOT EXISTS users_legacy_mongo_id_key ON users  (legacy_mongo_id);
CREATE UNIQUE INDEX IF NOT EXISTS users_pkey ON users  (id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_webhook_events_event_id_unique ON webhook_events  (event_id);
CREATE INDEX IF NOT EXISTS idx_webhook_events_processed ON webhook_events  (processed);
CREATE UNIQUE INDEX IF NOT EXISTS idx_webhook_events_provider_event_id_unique ON webhook_events  (provider, event_id);
CREATE INDEX IF NOT EXISTS idx_webhook_events_provider_event_type ON webhook_events  (provider, event_type);
CREATE UNIQUE INDEX IF NOT EXISTS webhook_events_pkey ON webhook_events  (id);
CREATE UNIQUE INDEX IF NOT EXISTS zodiac_horoscopes_pkey ON zodiac_horoscopes  (id);
CREATE UNIQUE INDEX IF NOT EXISTS zodiac_horoscopes_slug_key ON zodiac_horoscopes  (slug);

-- Editorial assignments & feedback (Newsroom / Reporter Workspace — D1)
CREATE TABLE IF NOT EXISTS editorial_assignments (
  id TEXT NOT NULL PRIMARY KEY,
  article_id TEXT NOT NULL,
  title TEXT NOT NULL,
  reporter_id TEXT NOT NULL,
  reporter_name TEXT,
  editor_id TEXT NOT NULL,
  editor_name TEXT,
  priority TEXT NOT NULL DEFAULT 'normal',
  deadline TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_editorial_assignments_reporter ON editorial_assignments(reporter_id, status);
CREATE INDEX IF NOT EXISTS idx_editorial_assignments_article ON editorial_assignments(article_id);
CREATE INDEX IF NOT EXISTS idx_editorial_assignments_deadline ON editorial_assignments(deadline);
CREATE INDEX IF NOT EXISTS idx_editorial_assignments_status ON editorial_assignments(status);

CREATE TABLE IF NOT EXISTS editorial_feedback (
  id TEXT NOT NULL PRIMARY KEY,
  assignment_id TEXT NOT NULL,
  article_id TEXT NOT NULL,
  reporter_id TEXT NOT NULL,
  editor_id TEXT NOT NULL,
  editor_name TEXT,
  kind TEXT NOT NULL DEFAULT 'correction',
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_editorial_feedback_assignment ON editorial_feedback(assignment_id, created_at DESC);

-- Admin notifications inbox (P0 remediation: functional dashboard bell + inbox broadcast)
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT NOT NULL PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT,
  link TEXT,
  type TEXT NOT NULL DEFAULT 'admin',
  read INTEGER NOT NULL DEFAULT 0,
  actor_id TEXT,
  actor_name TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_created ON notifications(created_at DESC);

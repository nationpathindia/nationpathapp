-- ============================================================================
-- NATION PATH INDIA — UNIFIED SUPABASE KIDS LEARNING LAB SCHEMA
-- Consolidates Kids Learning Modules & Quiz Submissions into Supabase `cms` schema
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS cms;

CREATE TABLE IF NOT EXISTS cms.kids_learning_modules (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  hindi_title TEXT,
  subject TEXT NOT NULL,
  age_group TEXT NOT NULL,
  summary TEXT NOT NULL,
  hindi_summary TEXT,
  content TEXT NOT NULL,
  cover_image TEXT,
  fun_facts JSONB NOT NULL DEFAULT '[]'::jsonb,
  flashcards JSONB NOT NULL DEFAULT '[]'::jsonb,
  reading_minutes INTEGER NOT NULL DEFAULT 3,
  quiz JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cms.kids_quiz_submissions (
  id TEXT PRIMARY KEY,
  lesson_id TEXT NOT NULL,
  total_questions INTEGER NOT NULL,
  correct_count INTEGER NOT NULL,
  score_percent INTEGER NOT NULL,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_kids_modules_subject_age
  ON cms.kids_learning_modules (subject, age_group, is_featured DESC);

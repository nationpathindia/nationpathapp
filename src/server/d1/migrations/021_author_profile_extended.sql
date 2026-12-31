-- D1 migration: enhanced author profile fields.
--
-- Adds the optional profile dimensions required by the Enhanced Author Profile
-- feature: expertise, location and social_links (social_links is a JSON object
-- of platform -> URL). public_profile already exists in the deployed/test
-- schema; it is intentionally not altered here.
--
-- Apply once to a database that lacks these columns (SQLite has no
-- ADD COLUMN IF NOT EXISTS). Disposable/test environment only; production
-- requires a separate approved migration and deploy.

ALTER TABLE authors ADD COLUMN expertise TEXT;
ALTER TABLE authors ADD COLUMN location TEXT;
ALTER TABLE authors ADD COLUMN social_links TEXT;
# NationPath India — Implementation & Feature Status

This document records the preserved architecture, completed platform enhancements, setup instructions, and verified checks for **NationPath India** (`https://nationpathindia.com`), running on **Vite + React + TypeScript + Express + Supabase + Cloudflare Worker + Google Gemini**.

---

## 1. Preserved Core Architecture & Modules

All existing frontend routes, editorial branding, CMS desks, and backend services have been preserved and extended without rebuilding or converting to Next.js:

- **Frontend Shell & Editorial Design**: Multi-zone `Layout` (masthead, breaking news ticker, mobile drawer, institutional footer), `NewsHomePage` (hero cluster, breaking spotlight, feature grid, category showcases, trending/most-read, polls, web stories, e-magazine promo, newsletter), `CategoryPage`, `ArticleReaderPage`, `LiveAndTopicsPages`, `AuthAndAccountPages`, and institutional pages (`About`, `Contact`, `Editorial Policy`, `Fact Check`, `Privacy Policy`, `Terms`, `Advertise`).
- **CMS & Admin Workspaces**: `AdminCmsPage` with separate role-scoped workspaces (`superadmin`, `admin`, `editor`, `reporter`, `advertiser`), full `PostsManagerModule` with structured journalism fields (`shortBrief`, `background`, `whyItMatters`, `whatsNext`, `keyHighlights`, `keyTakeaways`), `CategoryManagerModule`, `MediaLibraryModule`, `RssAndAgencyHubModule`, `BreakingAndTrendingModule`, `AdsAndAdvertisersModule`, `UsersAndRolesModule`, `NewsletterAndPollsModule`, `AnalyticsDashboardModule` (split News vs Astro vs Advertiser analytics), `ElectionMasterModule`, `PosterStudio`, `RagKnowledgeDeskModule`, `AuditLogsAndCommentsModule`, and `SeoAndMigratorModule`.
- **Vedic Astrology Engine (`AstrologyPage` & `/api/astrology/*`)**: Sidereal Lahiri Ayanamsa birth chart calculation, **North Indian**, **South Indian**, and **East Indian** chart styles, Planetary table, Vimshottari Mahadasha/Antardasha, Daily Panchang, Ashtakoot Kundali Matching (`36`-point Gun Milan), Daily/Weekly/Monthly Horoscope, Saved Charts, and optional AI Astrological Interpretation.
- **Election Intelligence (`ElectionsPage` & `/api/elections`)**: Lok Sabha & Vidhan Sabha seat tallies, alliance coalitions, constituency drill-downs, ECI feed sync, and transparent data confidence tracking.
- **Cloudflare Worker (`src/worker.ts`) & Express Server (`server.ts`)**: Synchronized public read routes, RSS/sitemaps (`/sitemap.xml`, `/news-sitemap.xml`, `/robots.txt`, `/ads.txt`), and server-side API endpoints.

---

## 2. Completed Platform Enhancements

### A. Normalized Supabase Schema (`003`) & Diagnostics
- Added `/supabase/migrations/003_multilingual_rag_comments_audit.sql` creating normalized PostgreSQL tables:
  - `authors`, `article_revisions`, `article_comments`, `rag_documents`, `rag_chunks`, `audit_logs`, plus `articles` metadata extensions (`legacy_mongo_id`, `translations`, `source_payload`, `scheduled_at`, `deleted_at`) and `elections.data_confidence`.
- Updated `src/server/supabaseSync.ts` and `src/server/store.ts` to perform batched normalized upserts alongside `cms_kv_state` and report transparent connectivity diagnostics (`supabaseStatus: "connected" | "degraded" | "unconfigured"` + `supabaseError`) in `/api/system/status`, `/api/admin/overview`, and the Admin CMS diagnostic banner.

### B. Complete MongoDB Migration & Snapshot Backup
- Upgraded `src/server/mongoMigrator.ts` and `NationPathStore.importMongoBackup`:
  - Extended JSON unwrapping (`$oid`, `$date`, `$numberInt`, `$numberLong`, `$numberDouble`, `$numberDecimal`).
  - Cursor batch processing across categories, subcategories, authors, users, articles, polls, live events, elections, stories, ads, advertisers, and newsletters.
  - Strict `legacyMongoId`-first idempotency with automatic slug collision disambiguation and `conflictDetails` diagnostics.
  - Full source record preservation (`sourcePayload`) and reconciliation counts.
  - Full JSON snapshot backup export via `GET /api/admin/export/backup` and UI download button in `SeoAndMigratorModule`.

### C. Legacy URL Routing & Strict Public Publication Gating
- Enforced `isPublicArticleVisible` across React UI, Express (`/api/news/bootstrap`, `/api/news/articles/:slug`, `/api/news/resolve-legacy`, sitemaps), and Cloudflare Worker (`src/worker.ts`): `!isDeleted && status === "approved" && (!scheduledAt || Date.parse(scheduledAt) <= now) && Date.parse(publishedAt) <= now`, with authenticated staff `?preview=1` bypass.
- Added `LegacyRouteResolver` in `src/App.tsx` backed by `/api/news/resolve-legacy` supporting `/{category}`, `/{category}/{subcategory}`, `/{category}/{slug}`, and `/{category}/{subcategory}/{article-slug}`, plus a clean 404 fallback (`NotFoundPage`).

### D. 6-Language Platform (`ne | en | hi | bho | new | mai`) & Multilingual SEO
- Added header and mobile edition language switcher in `Layout.tsx` + `preferredLang` & `getLocalizedArticleText` in `AppContext.tsx`.
- Localized article cards, hero/featured blocks, breaking ticker, search filtering, `CategoryPage`, and `ArticleReaderPage` (including speech synthesis locale mapping and Verified Editorial vs Machine-Translated status notices).
- Extended `src/client/utils/seo.ts` to update `<html lang>`, `og:locale`, and `<link rel="alternate" hreflang="...">` links across `en-IN`, `hi-IN`, `ne-NP`, `bho-IN`, `new-NP`, `mai-IN`, and `x-default`.
- Added 6-language Translation Studio in `PostsManagerModule` with Gemini translation and editorial verification toggles.

### E. AI Newsroom & Grounded RAG Knowledge Base
- Implemented `src/server/ragEngine.ts` and server-side `@google/genai` calls in `src/server/geminiService.ts` (`gemini-4-hydrogen` & `gemini-embedding-2`):
  - Pure-Node ingestion for TXT, CSV, PDF, DOCX, raw text, and SSRF-protected public HTTP(S) URLs (blocking loopback, link-local metadata, and private IP ranges).
  - Overlapping chunking, vector + lexical hybrid search, re-indexing, and deletion.
  - Grounded research Q&A separating **Verified Source Facts**, **Unverified / Contextual Claims**, and **Editorial Analysis** with clickable document chunk citations.
  - Grounded news draft creation (always created as `status: "draft"`) and AI headline duplicate checking.

### F. Poster Studio, Revisions, Moderated Comments, Elections & Audit Logs
- **Poster Studio**: Added `"4:5"` (`1080×1350`) aspect ratio, Carousel Slide Deck builder (`single` vs `carousel` mode), per-slide editing, and batch `"All Slides"` PNG export.
- **Article Revisions**: Automatic pre-edit revision snapshots and one-click revision restore in `PostsManagerModule`.
- **Moderated Reader Comments**: Public comment submission with HTML sanitization on `ArticleReaderPage` and staff Approve/Hide/Delete moderation queue in `AuditLogsAndCommentsModule`.
- **Election Data Confidence**: Added `dataConfidence` (`"official"` vs `"projected"`) badge in `ElectionsPage` and CMS editor control in `ElectionMasterModule`.
- **Audit Logs**: Structured audit trail recording admin/editorial actions across articles, migrations, RAG documents, comments, elections, and backups.

### G. Production MongoDB Snapshot, Newspaper Front-Page & Full Vedic Astro Engine
- **Secret-Free MongoDB Snapshot & Supabase One-Click Sync (`/data/nationpath-mongo-seed.json`)**:
  - Loaded `2,867` real articles (`2,858` approved), `17` categories, subcategories, `61` RSS/agency sources, polls, newsletters, `10` posters, `8` authors, `12` zodiac profiles, and `12` daily/weekly/monthly horoscope sets cleanly into `NationPathStore` without embedding database credentials.
  - Added fast curated `/api/news/bootstrap` (`totalApprovedCount` + preview-trimmed dispatches), full-archive paginated `GET /api/news/articles` (`?category=&subcategory=&q=&page=&limit=`), and `POST /api/admin/supabase/sync-now` for immediate Supabase upsert when configured.
- **Complete Newspaper Front-Page & Category Pagination**:
  - Upgraded `NewsHomePage.tsx` with a Front-Page Hero Cluster + Wire column, horizontal 17-desk navigation bar, thumbnail-led Category Showcases, 12-sign Vedic Zodiac PNG Strip, archive-wide search, and **Load More Dispatches** pagination.
  - Upgraded `CategoryPage` to fetch paginated dispatches from `/api/news/articles` with live total counts and **Load More Articles**.
- **Warm Sacred Parchment & Gold Vedic Astro Theme + Complete Dasha Engine**:
  - Redesigned `AstrologyPage.tsx`, `src/index.css`, and Astro header styling to warm parchment `#FFF9E8`, deep brown `#3B2600`, card border `#D4AF37/20`, and gold accents `#D4AF37` / `#B8860B`.
  - Auto-computes preview Kundli on load via public `POST /api/astrology/preview` with interactive 3-level **Mahadasha → Antardasha → Pratyantardasha** drilldown (`YYYY-MM-DD`), 36-year **Yogini Dasha**, and 6-fold **Shadbala** strength table.
  - Served 12 PNG zodiac icons (`/public/zodiac/{aries..pisces}.png`), `/astro/zodiac` (`ZodiacIndexPage`), `/astro/zodiac/:sign` (`ZodiacSignDetailPage`), `/astro/panchang`, `/astro/matching`, and `/astro/horoscope` alongside `/astrology`.

---

## 3. Environment Setup & Deployment

1. Copy `.env.example` to `.env` and populate server-side keys (`GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET`, plus optional Firebase/Razorpay/Resend keys). Never expose server secrets with `VITE_`.
2. Apply Supabase SQL migrations in `/supabase/migrations/` in order:
   - `001_nationpath_full_schema.sql`
   - `002_cms_extensions_and_vault.sql`
   - `003_multilingual_rag_comments_audit.sql`
3. Development: `npm run dev` (starts Express + Vite middleware on port `3000`).
4. Production build: `npm run build` (outputs client bundle & service worker to `dist/`).
5. Production server: `npm start` (`tsx server.ts`) or Cloudflare Pages deployment via `wrangler.toml` and `src/worker.ts`.

---

## 4. Verification Summary

- `npx tsc --noEmit` (`lint_applet`) & `compile_applet`: Verified zero TypeScript or bundle errors.
- `npm run build`: Verified production Vite bundle & PWA assets in `dist/`.
- HTTP verification against `http://localhost:3000`:
  - `/api/news/bootstrap`: Verified `17` categories and `2,858+` `totalApprovedCount`.
  - `/api/news/articles?category=national&page=2&limit=12`: Verified paginated archive JSON (`total`, `totalPages`, `hasMore`).
  - `/api/astrology/preview`: Verified complete Mahadasha/Antardasha/Pratyantardasha, Yogini Dasha, and Shadbala output.
  - `/api/astrology/zodiacs`, `/api/astrology/zodiacs/aries`, `/api/astrology/horoscope`, and `/zodiac/*.png`: Verified HTTP 200 and PNG assets.
  - `/api/news/resolve-legacy`: Verified `200` on real MongoDB legacy paths and `404` on nonexistent paths.
  - `/api/system/status` & RBAC checks: Verified expected `200` and `401` responses.

<div align="center">
  <img width="1200" height="475" alt="NationPath Banner" src="https://nationpathindia.com/assets/nationpathassets/web-app-manifest-512x512.png" />
</div>

# NationPath India

Independent digital newsroom delivering breaking India and global news, live election intelligence, Vedic astrology D1–D60 reports, and ad-free student learning.

View the live publication: https://nationpathindia.com

---

## 1. Project Overview & Purpose

NationPath India is a full-stack news and intelligence platform built with Vite, React, TypeScript, Express, Supabase (PostgreSQL), Cloudflare Workers, and Google Gemini. It combines:

- A public news publication with categorized articles, legacy URL routing, sitemaps, RSS, and multilingual support (6 languages).
- A Vedic astrology engine (sidereal Lahiri Ayanamsa, D1–D60 charts, Vimshottari/Yogini dasha, Panchang, horoscopes, kundali matching).
- Election intelligence (Lok Sabha & Vidhan Sabha tallies, alliance coalitions, constituency drill-downs, ECI feed sync).
- A role-scoped CMS/admin dashboard (superadmin, admin, editor, reporter, advertiser) with article management, taxonomy, ads, subscribers, analytics, RAG knowledge base, and audit logs.
- Advertising (AdSense, AdCash, Monetag), Razorpay INR subscriptions, Firebase push notifications, and a PWA with offline support.

---

## 2. Technology Stack & Architecture

| Layer | Technology | Purpose |
|-------|-----------|---------|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, Lucide React, Motion | Client UI, routing, PWA |
| Backend | Express (Node.js), tsx | REST API server on port 3000 |
| Edge | Cloudflare Worker (`src/worker.ts`) | Public read routes, sitemaps, ads.txt, cron |
| Database | Supabase PostgreSQL (13 migrations) + in-memory `NationPathStore` | CMS data, auth, analytics, ads |
| AI | Google Gemini (`@google/genai`) | Astrology reports, translation, RAG Q&A, draft generation |
| Payments | Razorpay (INR) | Subscriptions (fails closed until keys configured) |
| Push | Firebase Cloud Messaging | Breaking-news broadcasts |
| Media | Cloudflare R2 + Unsplash/Pexels | Image storage and search |
| Testing | Custom TS test scripts (`test-*.ts`) | Poll vote, advertising, subscription, SEO, user management |

### Architecture flow

```
Client (Vite dev / dist build)
        |
   Express server (server.ts, port 3000)
        |                  \
   /api/* routes      Cloudflare Worker (src/worker.ts)
        |                  \
   Supabase PostgreSQL   Edge assets (dist/)
```

- `server.ts` is the Express app serving API routes, static assets, sitemaps, robots.txt, RSS, and ads.txt. In development it wraps Vite middleware.
- `src/worker.ts` mirrors Express auth/admin/payment routes on the Cloudflare edge and serves static assets from `dist/`.
- `src/server/store.ts` (`NationPathStore`) is the in-memory data layer seeded from MongoDB/JSON and synced to Supabase.
- `src/server/supabaseSync.ts` handles batched upserts to Supabase and connectivity diagnostics.

---

## 3. Feature & Module Overview

### Public site
- Front page hero cluster, breaking ticker, feature grid, category showcases, trending/most-read, polls, web stories, e-magazine promo, newsletter.
- `ArticleReaderPage` with structured journalism fields (shortBrief, background, whyItMatters, whatsNext, keyHighlights, keyTakeaways, expertOpinion, factCheck, sourceDesk, timeline, FAQ).
- Legacy URL resolver (`/{category}`, `/{category}/{subcategory}`, `/{category}/{slug}`, `/{category}/{subcategory}/{slug}`) backed by `/api/news/resolve-legacy`, with 404 fallback.
- Strict public publication gating: `!isDeleted && status === "approved" && (!scheduledAt || now >= scheduledAt) && publishedAt <= now`, with staff `?preview=1` bypass.
- 6-language support (`en | hi | ne | bho | new | mai`) with localized cards, hero blocks, breaking ticker, search, and hreflang SEO.
- RSS (`/rss.xml`), sitemaps (`/sitemap.xml`, `/news-sitemap.xml`), `robots.txt`, `ads.txt`.
- Mobile sticky ad bar, PWA (install prompt, offline indicator, service worker), cookie consent.

### Vedic Astrology (`/astro`, `/astrology`)
- Sidereal Lahiri Ayanamsa birth-chart calculation; North Indian, South Indian, East Indian chart styles.
- Planetary table, Vimshottari Mahadasha/Antardasha/Pratyantardasha drilldown, 36-year Yogini Dasha, 6-fold Shadbala strength table.
- Daily Panchang, Ashtakoot Kundali Matching (36-point Gun Milan), Daily/Weekly/Monthly horoscope, saved charts.
- 12 zodiac signs, `/astro/zodiac`, `/astro/zodiac/:sign`, `/astro/panchang`, `/astro/matching`, `/astro/horoscope`.
- Optional AI astrological interpretation via Gemini.

### Elections (`/elections`)
- Lok Sabha & Vidhan Sabha seat tallies, alliance coalitions, constituency drill-downs, ECI feed sync.
- `dataConfidence` badge ("official" vs "projected"), transparency tracking.

### CMS / Admin (`/admin`)
Role-scoped workspaces: superadmin, admin, editor, reporter, advertiser.
- `PostsManagerModule` — article create/edit/publish with revisions and one-click restore.
- `CategoryManagerModule`, `MediaLibraryModule`, `RssAndAgencyHubModule`, `BreakingAndTrendingModule`.
- `AdsAndAdvertisersModule`, `UsersAndRolesModule`, `NewsletterAndPollsModule`.
- `AnalyticsDashboardModule` (split News vs Astro vs Advertiser analytics).
- `ElectionMasterModule`, `PosterStudio` (4:5 aspect ratio, carousel slide decks, batch PNG export).
- `RagKnowledgeDeskModule` (ingest TXT/CSV/PDF/DOCX/URL, hybrid vector+lexical search, grounded Q&A with citations).
- `AuditLogsAndCommentsModule` (comment moderation, audit trail).
- `SeoAndMigratorModule` (SEO settings, JSON backup export/import).
- Translation Studio (6 languages, Gemini translation + editorial verification).

### Monetization
- Google AdSense (`ads.txt`, publisher meta tag), AdCash, Monetag (service-worker bridge via `public/monetag-loader.js`).
- Mobile sticky ad bar by section (homepage, article, trending, live, election, astro, category).
- Razorpay INR subscriptions (orders, verification, webhooks); fails closed (503) until keys configured.

### Kids portal (`/kids`)
- Kids learning pages, quiz, modules, games arcade.

---

## 4. Local Development Setup

### Prerequisites
- Node.js (LTS recommended)
- npm

### Steps

1. Clone the repository and install dependencies:
   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and populate it with safe placeholder values:
   ```bash
   cp .env.example .env.local
   ```
   See Section 5 for the variable list. Never commit real secret values.

3. Run the development server:
   ```bash
   npm run dev
   ```
   The Express + Vite dev server starts on `http://localhost:3000`.

4. Open `http://localhost:3000` in your browser.

### Available npm scripts

| Script | Command | Purpose |
|--------|---------|---------|
| `dev` | `tsx server.ts` | Start Express + Vite dev server (port 3000) |
| `start` | `tsx server.ts` | Start production Express server |
| `build` | `vite build` | Build client bundle + PWA assets to `dist/` |
| `build:cloudflare` | `vite build` | Build for Cloudflare Pages deployment |
| `preview` | `vite preview` | Preview production build locally |
| `clean` | `rm -rf dist server.js` | Remove build output |
| `lint` | `tsc --noEmit` | Type-check the project (no emit) |

---

## 5. Environment Variables

Copy `.env.example` to `.env.local` for local development. For production, set secrets via Cloudflare (`wrangler secret put <NAME>`) or your hosting provider — never commit real values.

All placeholder values below are safe examples; replace them with your own credentials before deployment.

| Variable | Required? | Description | Example placeholder |
|----------|-----------|-------------|---------------------|
| `APP_URL` | Yes | Public base URL | `https://staging.nationpathindia.com` |
| `NEXT_PUBLIC_BASE_URL` | Yes | Public base URL (client-side) | `https://staging.nationpathindia.com` |
| `CONTACT_EMAIL` | No | Site contact email | `info@nationpathindia.com` |
| `SECURITY_EMAIL` | No | Security contact email | `security@nationpathindia.com` |
| `DATABASE_URL` | Yes | Supabase PostgreSQL connection string | `postgresql://postgres:PASSWORD@db.PROJECT.supabase.co:5432/postgres` |
| `SUPABASE_DB_URL` | Yes | Supabase DB URL (alias of DATABASE_URL) | same as DATABASE_URL |
| `SUPABASE_URL` | Yes | Supabase project URL | `https://PROJECT.supabase.co` |
| `SUPABASE_ANON_KEY` | Yes | Supabase anon (publishable) key | `sb_publishable_YOUR_ANON_KEY` |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Supabase service role (secret) key | `sb_secret_YOUR_SERVICE_ROLE_KEY` |
| `SUPABASE_STORAGE_BUCKET` | No | Storage bucket name | `nationpath-media` |
| `ADSENSE_PUBLISHER_ID` | No | Google AdSense publisher ID | `ca-pub-XXXXXXXXXXXXXXXX` |
| `VITE_ADCASH_ZONE_ID` | No | AdCash zone ID | `YOUR_ADCASH_ZONE_ID` |
| `VITE_MONETAG_DOMAIN` | No | Monetag domain | `YOUR_MONETAG_DOMAIN` |
| `VITE_MONETAG_ZONE_ID` | No | Monetag zone ID | `YOUR_MONETAG_ZONE_ID` |
| `VITE_GA_MEASUREMENT_ID` | No | Google Analytics 4 measurement ID | `G-XXXXXXXXXX` |
| `GEMINI_API_KEY` | Optional | Google Gemini API key (astrology AI disabled if missing) | `YOUR_GEMINI_API_KEY` |
| `GEMINI_MODEL` | No | Gemini model name | `gemini-3.5-flash-lite` |
| `RESEND_API_KEY` | Optional | Resend API key (password reset disabled if missing) | `re_YOUR_RESEND_KEY` |
| `EMAIL_FROM` | No | Sender email for dispatch | `NationPath <info@nationpathindia.com>` |
| `CLOUDFLARE_ACCOUNT_ID` | Required for R2/media | Cloudflare account ID | `YOUR_CLOUDFLARE_ACCOUNT_ID` |
| `CLOUDFLARE_API_TOKEN` | Required for R2/media | Cloudflare API token | `cfat_YOUR_CLOUDFLARE_API_TOKEN` |
| `R2_ACCOUNT_ID` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` / `R2_BUCKET_NAME` | Required for media uploads | Cloudflare R2 credentials | placeholders |
| `R2_PUBLIC_URL` | No | R2 public CDN URL | `https://media.staging.nationpathindia.com` |
| `UNSPLASH_ACCESS_KEY` | Optional | Unsplash API key | `YOUR_UNSPLASH_ACCESS_KEY` |
| `PEXELS_API_KEY` | Optional | Pexels API key | `YOUR_PEXELS_API_KEY` |
| `TAVILY_API_KEY` | Optional | Tavily web research key | `tvly-dev-YOUR_TAVILY_KEY` |
| `FIREBASE_*` | Optional | Firebase project + push config | placeholders |
| `VITE_FIREBASE_*` | Optional | Firebase client config (exposed to browser) | placeholders |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET` | Required for payments | Razorpay credentials | placeholders |
| `SESSION_SECRET` | Yes | Session signing secret (64-char hex) | `YOUR_64_CHAR_HEX_SESSION_SECRET` |
| `ADMIN_BOOTSTRAP_PASSCODE` | No | Admin bootstrap passcode | `YOUR_ADMIN_BOOTSTRAP_PASSCODE` |
| `CRON_SECRET` / `LIVE_CRON_SECRET` | No | Cron authentication secrets | placeholders |
| `ELECTION_AUTO_SYNC_INTERVAL_MS` | No | Election sync interval (ms) | `60000` |

**Security notes:**
- `VITE_`-prefixed variables are exposed to the browser; never put secrets in them.
- `.env.local`, `.env.production*`, and `.dev.vars` are gitignored.
- Rotate all placeholder/default values before production.

---

## 6. Supabase & Cloudflare Integration

### Supabase (PostgreSQL)
- 13 migrations in `/supabase/migrations/` (`001` through `013`), applied in order:
  - `001_nationpath_full_schema.sql` — core schema
  - `002_cms_extensions_and_vault.sql` — CMS extensions
  - `003_multilingual_rag_comments_audit.sql` — normalized tables (authors, article_revisions, article_comments, rag_documents, rag_chunks, audit_logs) + articles extensions
  - `004_dynamic_advertising_system.sql` — advertising tables
  - `005_kids_unified_supabase.sql` — kids portal tables
  - `006_analytics_users_elections_ads_complete.sql` — analytics, users, elections, ads
  - `007_rls_hardening.sql` through `013_production_schema_completion.sql` — RLS, subscriptions, billing, service-role grants, premium column, production completion
- `src/server/supabaseSync.ts` performs batched normalized upserts and reports connectivity diagnostics (`supabaseStatus: connected | degraded | unconfigured`).
- Exposed via `/api/system/status`, `/api/admin/overview`, and the Admin CMS diagnostic banner.
- One-click sync: `POST /api/admin/supabase/sync-now`.
- Backup export: `GET /api/admin/export/backup` (full JSON snapshot).

### Cloudflare Worker (`src/worker.ts`)
- Edge entry point; mirrors Express auth/admin/payment routes.
- Serves public read routes, sitemaps (`/sitemap.xml`, `/news-sitemap.xml`), `robots.txt`, `ads.txt`.
- Cron triggers: `0 * * * *` and `35 18 * * *` (RSS sync, election sync, ad campaign reconciliation, horoscope refresh, Supabase sync).
- Assets served from `dist/` with single-page-app fallback.
- **`run_worker_first`** is configured as an array directly under `[assets]` in `wrangler.toml` for these SEO routes: `/sitemap.xml`, `/news-sitemap.xml`, `/robots.txt`, `/rss.xml`, `/ads.txt`. This ensures browser navigation requests (`Sec-Fetch-Mode: navigate`) reach the Worker instead of being served SPA `index.html`.
  - **Never use `[[assets.workers]]` syntax** — it is unsupported by Wrangler and silently ignored (produces "Unexpected fields found in assets field: workers" warning).
  - Production Worker version where fix was verified: `06068592-d7c8-4c7b-95dc-23e0024594f1`.
- AI binding (`[ai]` in `wrangler.toml`) for Workers AI.
- Secrets (`SESSION_SECRET`, etc.) set via `wrangler secret put` — never in `wrangler.toml` or committed files.

---

## 7. Security, Authentication & Access Control

- **Authentication**: Email/password registration and login (`/api/auth/register`, `/api/auth/login`), session via `SESSION_SECRET`, `/api/auth/me` to resolve current user.
- **Admin claim**: `/api/auth/claim-admin` creates the first superadmin account (email, password ≥ 8 chars, name).
- **Role-based access**: `superadmin`, `admin`, `editor`, `reporter`, `advertiser`, `user`. Admin routes guarded by `requireStaff`; advertiser routes by `requireAdvertiserOrAdmin`.
- **Password reset**: via Resend email (disabled if `RESEND_API_KEY` missing).
- **Publication gating**: only approved, non-deleted, in-date articles are publicly visible; staff preview bypass with `?preview=1`.
- **Audit logging**: structured audit trail for admin/editorial actions across articles, migrations, RAG, comments, elections, backups.
- **HTML sanitization** on comment submission; SSRF-protected public HTTP(S) URL ingestion (blocks loopback, link-local, private IP ranges).
- Razorpay webhook signature verification; payments fail closed (503) until keys configured.
- Secrets never logged or exposed to the client; `VITE_` variables are the only browser-exposed values.

---

## 8. Project Structure

```
nation-path-india/
├── README.md                      # This file
├── IMPLEMENTATION_STATUS.md       # Feature implementation status
├── package.json                   # Dependencies & npm scripts
├── tsconfig.json                  # TypeScript configuration
├── vite.config.ts                 # Vite + PWA configuration
├── wrangler.toml                  # Cloudflare Worker configuration
├── .env.example                   # Environment variable template (safe placeholders)
├── index.html                     # Application entry HTML
├── server.ts                      # Express API server (port 3000)
├── src/
│   ├── main.tsx                   # React root + PWA service-worker registration
│   ├── App.tsx                    # Client router + route-to-component mapping
│   ├── index.css                  # Global styles (Tailwind + theme tokens)
│   ├── worker.ts                  # Cloudflare Worker edge entry
│   ├── shared/types.ts            # Shared TypeScript types
│   ├── client/
│   │   ├── components/            # React components (pages, admin, widgets, ads, astro, kids, intelligence)
│   │   ├── context/AppContext.tsx # Auth, language, data, navigation context
│   │   └── utils/seo.ts           # SEO metadata (lang, og:locale, hreflang)
│   ├── server/
│   │   ├── store.ts               # NationPathStore (in-memory data layer)
│   │   ├── supabaseSync.ts        # Supabase upsert + sync
│   │   ├── astrologyEngine.ts     # Vedic chart, dasha, panchang, matching
│   │   ├── geminiService.ts       # Gemini AI calls (reports, translation, RAG, drafts)
│   │   ├── ragEngine.ts           # RAG ingestion + hybrid search
│   │   ├── adEngine.ts            # Ad resolution, impressions, clicks
│   │   ├── advertisingRoutes.ts   # Express ad routes
│   │   ├── integrations.ts        # Razorpay, Resend, FCM, Unsplash, Pexels, Tavily
│   │   ├── rssAndElectionSync.ts  # RSS + ECI feed sync
│   │   ├── seedData.ts            # MongoDB/JSON seed loading
│   │   ├── kidsStoriesCatalog*.ts # Kids story content
│   │   └── neonKidsDb.ts          # Neon kids database
│   └── assets/images/             # Unbundled image assets copied to dist/
├── supabase/migrations/           # 13 SQL migrations (001–013)
├── public/                        # Static assets (icons, zodiac PNGs, monetag-loader.js, firebase-messaging-sw.js)
├── dist/                          # Build output (gitignored)
├── dev-dist/                      # Dev build output (gitignored)
├── local-only/                    # Local reports, logs, diagnostics, scripts (gitignored)
└── test-*.ts                      # Test scripts (poll vote, advertising, subscription, SEO, user management, payments)
```

---

## 9. Operational & Maintenance Instructions

### Running locally
```bash
npm install
cp .env.example .env.local   # populate with your values
npm run dev                  # http://localhost:3000
```

### Type-checking
```bash
npm run lint                 # tsc --noEmit
```

### Building for production
```bash
npm run build                # outputs to dist/
npm run preview              # preview production build
```

### Deploying to Cloudflare Pages
1. Build: `npm run build:cloudflare`
2. Deploy via Cloudflare dashboard or Wrangler, binding assets from `dist/`.
3. Set Worker secrets: `wrangler secret put SESSION_SECRET` (and other secrets).
4. Set `[vars]` in `wrangler.toml` as needed (`NODE_ENV`, `APP_URL`, `ADSENSE_PUBLISHER_ID`).

### Applying Supabase migrations
Apply migrations in `/supabase/migrations/` in numeric order (`001` → `013`) against your Supabase project before first use or after schema changes.

### Health checks
- `GET /api/system/status` — service connectivity (Supabase, Firebase, Gemini, Razorpay, email, R2, Unsplash, Pexels, Tavily, Neon Kids).
- `GET /api/cron/status` — cron configuration and active source counts.
- `GET /robots.txt`, `GET /sitemap.xml`, `GET /news-sitemap.xml`, `GET /ads.txt` — SEO endpoints.

### Admin access
1. Sign in at `/admin` with a staff account.
2. First superadmin: claim via `/api/auth/claim-admin` (requires `ADMIN_BOOTSTRAP_PASSCODE` if set, or open registration).
3. Dashboard loads via `GET /api/admin/dashboard` (Bearer token required).

### PWA
- Registered in `src/main.tsx` via `registerSW({ immediate: true })`.
- Manifest configured in `vite.config.ts` (Live Desk, Election Hub, Vedic Astro, Kids Zone shortcuts).
- Workbox runtime caching for Google Fonts; `monetag-loader.js` imported as a non-blocking service-worker bridge.

### Logs & diagnostics
- `local-only/` contains operational scripts, reports, logs, and diagnostics (gitignored, not deployed).
- `*.log` files are gitignored.

### Engineering guardrails
- PostgREST data-access rules (projections, pagination, snapshot caching, hydration, elections, analytics): [`docs/engineering/POSTGREST_DATA_ACCESS_GUARDRAILS.md`](docs/engineering/POSTGREST_DATA_ACCESS_GUARDRAILS.md). AI agents: see `AGENTS.md` (mandatory read before data-access changes).

---

*Documentation reflects the current repository state. Secrets and real credential values are intentionally omitted; use `.env.example` placeholders.*
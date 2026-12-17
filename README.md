# Kalshi Intelligence

An independent prediction-market research, hybrid quantitative forecasting, cross-venue comparison, and performance diagnostics application. **Not affiliated with Kalshi.** Human-assisted manual analysis only — no order placement, account credentials, or automated trade execution exist anywhere in this codebase.

## Core Capabilities

- **Responsive PWA (Desktop + Android/iOS):** Installable Progressive Web App with safe offline caching (`NetworkOnly` on `/api/*` so stale market data is never misrepresented as live).
- **Live Market Discovery & Cross-Venue Intelligence:** Real-time normalized feeds from Kalshi Public Trade API v2, Polymarket Gamma API, and Manifold Markets API (explicitly labeled as non-cash Mana), with similarity matching and manual contract-equivalence review persistence.
- **Hybrid Predictive Engine:** Deterministic quantitative logit-blend model (`ki-quant-logit-blend-v1.2`) with syndicated source-group deduplication, 90% Wilson-adjusted uncertainty intervals, point-in-time SQLite snapshot persistence, and separate server-side Gemini (`gemini-4-hydrogen`) qualitative evidence synthesis.
- **Nine Research Categories:** Politics and Elections, Economics and Federal Reserve, Cryptocurrency, Sports, Weather and Climate, Technology and AI, Entertainment and Pop Culture, Business and Financial Markets, and Global Events and Geopolitics.
- **Sports Intelligence & Leakage Guard:** US-first sports workspace gating deep sports features on licensed feeds (`THE_ODDS_API_KEY`, `SPORTSDATAIO_API_KEY`, `SPORTRADAR_API_KEY`), enforcing Pregame vs Live temporal leakage validation and sport-specific settlement rules (`FINAL`, `OVERTIME`, `EXTRA_INNINGS`, `POSTPONED`, `CANCELLED`, `SUSPENDED`).
- **Performance Laboratory:** Immutable prediction ledger with out-of-sample Brier Score, Log Loss, Market Brier Skill Score, Reliability Calibration Diagram, and low-sample-size warnings (`n < 30`).
- **Manual Trade Analysis & Alerts:** Expected value, break-even probability with fees, max profit/loss, quarter-Kelly research sizing cap, +/-5% probability scenarios, liquidity/spread warnings, SQLite watchlist, and threshold alert rules.

## Quick Start

1. Copy `.env.example` to `.env` (no keys required to start; unconfigured keyed feeds stay `UNAVAILABLE`).
2. `npm install`
3. Configure `SETTINGS_ENCRYPTION_KEY` and `SETTINGS_ADMIN_TOKEN` in the hosting environment before saving provider keys in Settings. Generate independent random values; never reuse provider API keys.
4. `npm test` and `npm run typecheck`
4. `npm run dev` (serves Express API + Vite on `http://localhost:3000`)

Production build:
1. `npm run build`
2. `NODE_ENV=production npm start`

## Data Integrity & Security Rules

- `DEMO_MODE` defaults to `false`. Missing feeds show `UNAVAILABLE`, never fabricated numbers.
- Gemini never computes standalone numeric probabilities and treats external provider strings inside `<untrusted_provider_data>` delimiters strictly as untrusted data.
- Provider API keys can be supplied through server environment variables or entered in Settings > API & Data Providers; Settings-stored keys are encrypted at rest with AES-256-GCM and never returned to the browser.
- Protected by `helmet`, `express-rate-limit`, `express.json({ limit: '64kb' })`, and strict `zod` validation on every route.

See `docs/ARCHITECTURE.md`, `docs/DATA_SOURCES.md`, `docs/PROVIDER_COVERAGE.md`, `docs/MILESTONE_STATUS.md`, `docs/TEST_REPORT.md`, and `docs/API_AND_DEPLOYMENT.md` for full engineering documentation.

*Disclaimer: Kalshi Intelligence provides independent research information only, not financial advice.*


## Settings: API & Data Providers

Open **Settings & API Keys** from the left navigation (or the mobile navigation drawer). The screen provides official provider registration links and status for Gemini, The Odds API, FRED/ALFRED, CoinGecko, SportsDataIO and Sportradar.

Before saving keys through the UI, configure two server secrets:
- `SETTINGS_ENCRYPTION_KEY`: random secret, at least 32 characters. Used to derive the AES-256-GCM encryption key.
- `SETTINGS_ADMIN_TOKEN`: independent secret used to authorize changes in Settings.

Generate values with a cryptographically secure generator, for example:
```bash
openssl rand -hex 32
openssl rand -hex 32
```
Set both in Google AI Studio's server-side Secrets/environment configuration. Enter the `SETTINGS_ADMIN_TOKEN` in the Settings screen. Provider keys are encrypted in the SQLite database. The app never returns the key value. Keep `SETTINGS_ENCRYPTION_KEY` backed up separately from the database; losing it makes saved credentials unreadable.

The settings API exposes only masked status metadata. Credential mutations require a bearer admin token. Do not expose the admin token in public client code. For a public multi-user deployment, put the app behind authentication and per-user authorization before enabling shared settings.

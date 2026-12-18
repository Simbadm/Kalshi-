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
3. `npm test` and `npm run typecheck`
4. `npm run dev` (serves Express API + Vite on `http://localhost:3000`)

Production build:
1. `npm run build`
2. `NODE_ENV=production npm start`

## Data Integrity & Security Rules

- `DEMO_MODE` defaults to `false`. Missing feeds show `UNAVAILABLE`, never fabricated numbers.
- Gemini never computes standalone numeric probabilities and treats external provider strings inside `<untrusted_provider_data>` delimiters strictly as untrusted data.
- All API keys remain strictly server-side (`process.env.*`), never in browser bundles.
- Protected by `helmet`, `express-rate-limit`, `express.json({ limit: '64kb' })`, and strict `zod` validation on every route.

See `docs/ARCHITECTURE.md`, `docs/DATA_SOURCES.md`, `docs/PROVIDER_COVERAGE.md`, `docs/MILESTONE_STATUS.md`, `docs/TEST_REPORT.md`, and `docs/API_AND_DEPLOYMENT.md` for full engineering documentation.

*Disclaimer: Kalshi Intelligence provides independent research information only, not financial advice.*

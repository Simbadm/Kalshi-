# Architecture

## System Overview

Kalshi Intelligence is a full-stack TypeScript application running an Express backend (`server.ts`) paired with a Vite + React 19 + Tailwind CSS v4 Progressive Web App (`src/`).

```
Browser PWA (src/)
  ├─ Service Worker (Workbox: static assets only; /api/* strictly NetworkOnly)
  └─ REST JSON over /api/* (no secrets in browser)
        │
Express Server (server.ts)
  ├─ Security Layer: helmet, express-rate-limit (180 req/min), 64kb JSON body limit, Zod validation
  ├─ Quantitative Core (server/math/core.ts): logit blend, source deduplication, trade EV, Brier/LogLoss, sports leakage guard
  ├─ Provider Adapters (server/providers/adapters.ts & normalize.ts): Kalshi, Polymarket, Manifold, Treasury, CoinGecko, DefiLlama, Open-Meteo, NWS, gated keyed adapters
  ├─ Gemini Qualitative Analyst (server/services/gemini.ts): @google/genai gemini-4-hydrogen with untrusted-data delimiters
  └─ SQLite Persistence (server/db.ts via node:sqlite): WAL mode, immutable snapshots & prediction ledger
```

## Trust Boundaries

1. **Browser vs Server:** API keys (`GEMINI_API_KEY`, `THE_ODDS_API_KEY`, `FRED_API_KEY`, `SPORTSDATAIO_API_KEY`, `SPORTRADAR_API_KEY`) live strictly in `process.env` on the server.
2. **Untrusted Provider Content vs LLM Instructions:** External market titles, descriptions, and user evidence notes passed to Gemini are wrapped in `<untrusted_provider_data>` tags with explicit system instructions prohibiting instruction execution or numeric override.
3. **Quantitative Model vs Qualitative Synthesis:** Numeric probabilities are computed deterministically by `computeHybridProbability()`. Gemini provides structured qualitative reasoning only.
4. **No Execution Boundary:** There are zero order-placement, cancellation, or exchange authentication routes.

## Database Schema & Backup Guidance

`server/db.ts` uses Node 22 built-in `node:sqlite` (`DatabaseSync`) with `PRAGMA journal_mode = WAL` and versioned `schema_migrations`:
- `source_snapshots` (SHA-256 hashed immutable point-in-time feature/provider payloads)
- `predictions` (immutable forecast ledger; resolution updates only `outcome`, `resolution_source`, `resolved_at`, `brier_score`, `log_loss` when `outcome IS NULL`)
- `watchlist`, `alerts`, `trade_journal`, `matching_reviews`

### Backup Guidance
Use SQLite online backup or checkpointed copy:
```bash
sqlite3 data/kalshi_intel.db ".backup data/kalshi_intel_$(date +%Y%m%d).db"
```
In Cloud Run deployments, store `SQLITE_DB_PATH` on a mounted persistent volume (e.g. Cloud Storage FUSE or persistent disk / Cloud SQL migration for multi-instance scaling).

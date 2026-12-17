# API Reference, Deployment & Changelog

## API Endpoints & Examples

All `POST`/`DELETE` endpoints validate inputs with `zod` and return `400` JSON on invalid payloads.

### 1. Health & Providers
- `GET /api/health` -> `{ "status": "ok", "demoMode": false, "manualOnlyExecution": true }`
- `GET /api/providers` -> Array of provider health records with `state`, `configured`, `setupEnvVar`, `lastCheckedAt`.

### 2. Market Discovery & Cross-Venue Matching
- `GET /api/markets?category=Cryptocurrency&venue=Kalshi&limit=20`
- `GET /api/cross-venue` -> Candidate pairs with `similarityScore`, `probabilityDeltaPct`, `equivalenceWarnings`.
- `POST /api/cross-venue/review`:
```json
{
  "id": "KXFED-26DEC__manifold:abc",
  "kalshiTicker": "KXFED-26DEC",
  "externalVenue": "Manifold",
  "externalId": "manifold:abc",
  "externalTitle": "Fed cut in December?",
  "equivalenceStatus": "PARTIAL_OVERLAP",
  "discrepancyNotes": "Manifold is play-money Mana; settlement date +5d."
}
```

### 3. Hybrid Predictive Engine & Ledger
- `POST /api/predict/evaluate`:
```json
{
  "marketTicker": "KXCPI-26DEC-T3.0",
  "title": "Will December CPI YoY exceed 3.0%?",
  "category": "Economics and Federal Reserve",
  "horizon": "2026-12-15",
  "priorBaseRatePct": 55,
  "marketImpliedPct": 48,
  "externalConsensusPct": 50,
  "sampleSize": 40,
  "evidenceSignals": [
    { "sourceId": "bls", "sourceGroup": "official-bls", "label": "Shelter trend", "directionScore": 0.4, "weight": 0.7 }
  ]
}
```
- `POST /api/predict/synthesize` -> Runs deterministic quantitative model + server-side Gemini qualitative synthesis.
- `GET /api/predictions` | `POST /api/predictions` | `POST /api/predictions/:id/resolve`
- `GET /api/performance` -> Returns Brier Score, Log Loss, Market Brier Skill, calibration bins, sample-size warning.

### 4. Sports Leakage Validation
- `GET /api/sports`
- `POST /api/sports/validate-features` -> Validates `PREGAME` vs `LIVE` feature timestamps against `gameStartTimeIso`.

### 5. Manual Trade Calculator, Watchlist & Alerts
- `POST /api/trade/analyze` -> Computes EV, fees, break-even probability, scenarios, liquidity warning.
- `GET /api/trade/journal` | `POST /api/trade/journal`
- `GET /api/watchlist` | `POST /api/watchlist` | `DELETE /api/watchlist/:id`
- `GET /api/alerts` | `POST /api/alerts` | `DELETE /api/alerts/:id`

## Google Cloud Run Deployment Guide

1. **Build container** (Node 22 base image):
   ```dockerfile
   FROM node:22-slim
   WORKDIR /app
   COPY package*.json ./
   RUN npm ci --omit=dev
   COPY . .
   RUN npm run build
   ENV NODE_ENV=production
   ENV PORT=8080
   CMD ["node", "server.ts"]
   ```
2. **Configure Secrets in Google Secret Manager** (never commit `.env`):
   - `GEMINI_API_KEY`
   - Optional: `THE_ODDS_API_KEY`, `FRED_API_KEY`, `COINGECKO_API_KEY`, `SPORTSDATAIO_API_KEY`, `SPORTRADAR_API_KEY`
3. **Deploy**:
   ```bash
   gcloud run deploy kalshi-intelligence \
     --source . \
     --region us-east1 \
     --allow-unauthenticated \
     --set-env-vars DEMO_MODE=false \
     --set-secrets GEMINI_API_KEY=GEMINI_API_KEY:latest
   ```
   *Note:* For multi-replica Cloud Run persistence, point `SQLITE_DB_PATH` to a Cloud Storage FUSE mount or migrate `server/db.ts` to Cloud SQL PostgreSQL.

## Changelog & Known Limitations

- **v1.0.0:** Full 8-milestone architecture built on Node 22 + Express + `node:sqlite` + React 19 + Tailwind v4 + `vite-plugin-pwa`.
- **Known Limitations:**
  - Deep sports player props, injuries, and live play-by-play models remain `UNAVAILABLE` until `THE_ODDS_API_KEY`, `SPORTSDATAIO_API_KEY`, and `SPORTRADAR_API_KEY` are provisioned with commercial licensing.
  - Macro vintage backtesting via ALFRED requires `FRED_API_KEY`.
  - Gemini qualitative synthesis requires `GEMINI_API_KEY` in server environment variables.
  - Automated alert delivery currently records user alert rules in-app (`IN_APP`); outbound email/SMS webhook dispatchers are deferred until user notification transport credentials are configured.


## 6. Settings & encrypted provider credentials

- `GET /api/settings/providers` returns provider names, official key-registration URLs, configured flags and whether server-side encryption is ready. It never returns key values.
- `PUT /api/settings/providers/:id` accepts `{ "apiKey": "..." }` and requires `Authorization: Bearer <SETTINGS_ADMIN_TOKEN>`.
- `DELETE /api/settings/providers/:id` removes an app-stored credential and requires the same authorization header.

Before using the Settings UI, configure:
- `SETTINGS_ENCRYPTION_KEY`: independent random secret, at least 32 characters.
- `SETTINGS_ADMIN_TOKEN`: independent random secret protecting credential changes.

Generate each with `openssl rand -hex 32`; set them only in server-side hosting secrets. Settings-stored provider keys are encrypted with AES-256-GCM in SQLite. Back up the encryption key separately from the database. Losing or changing the encryption key makes stored credentials unreadable. Environment-provided keys remain supported as a fallback.

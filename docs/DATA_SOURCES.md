# Data Sources & Provider Contracts

| Provider | Category | Key / Secret Env Var | Default State | Verified Behavior | Terms & Licensing Notes |
|---|---|---|---|---|---|
| Kalshi Public Trade API v2 | Prediction Markets | None (public read) | `LIVE` / `CACHED` | Verified HTTP 200 `/trade-api/v2/events` | Verify Kalshi API terms before commercial redistribution. |
| Polymarket Gamma API | External Markets | None (public read) | `LIVE` / `CACHED` | Verified HTTP 200 `/events` | Crypto-settled venue; check jurisdictional eligibility & rules. |
| Manifold Markets API | External Markets | None (public read) | `LIVE` / `CACHED` | Verified HTTP 200 `/v0/markets` | Non-cash Mana play-money; explicitly labeled `nonCashMechanics: true`. |
| U.S. Treasury Fiscal Data | Economics & Fed | None (public domain) | `LIVE` / `CACHED` | Verified HTTP 200 `debt_to_penny` | Official U.S. government open dataset. |
| CoinGecko Public API | Cryptocurrency | `COINGECKO_API_KEY` (optional) | `LIVE` / `CACHED` | Verified HTTP 200 `/simple/price` | Free tier rate-limited; note Kalshi settles on CF Benchmarks RTI. |
| DefiLlama Chains API | Cryptocurrency | None | `LIVE` / `CACHED` | Verified HTTP 200 `/v2/chains` | Open DeFi TVL telemetry. |
| Open-Meteo Forecast API | Weather & Climate | None (non-commercial) | `LIVE` / `CACHED` | Verified HTTP 200 `/v1/forecast` | CC-BY 4.0; commercial license required for commercial redistribution. |
| NOAA / National Weather Service | Weather & Climate | None (User-Agent req.) | `LIVE` / `CACHED` | Verified HTTP 200 `/alerts/active` | Primary U.S. government authority for CLI settlement readings. |
| Gemini (`gemini-4-hydrogen`) | Qualitative Synthesis | `GEMINI_API_KEY` | `UNAVAILABLE` if unset | Server SDK ready | Qualitative analysis only; never calculates numeric probabilities. |
| The Odds API | Sports Odds | `THE_ODDS_API_KEY` | `UNAVAILABLE` if unset | Adapter ready | Requires paid/free API key & plan compliance. |
| FRED / ALFRED | Economics & Fed | `FRED_API_KEY` | `UNAVAILABLE` if unset | Adapter ready | Use ALFRED vintage dates for point-in-time macro backtesting. |
| SportsDataIO | Sports Stats/Injuries | `SPORTSDATAIO_API_KEY` | `UNAVAILABLE` if unset | Gated interface | Commercial license required before enabling player props/lineups. |
| Sportradar | Live Play-by-Play | `SPORTRADAR_API_KEY` | `UNAVAILABLE` if unset | Gated interface | Enterprise license required before enabling live in-game models. |
| FEC / SEC EDGAR / GDELT | Politics / Business / Geopolitics | Provider-specific | `UNAVAILABLE` | Documented extension points | Add domain adapters with rate limiting & attribution before live claim. |


## Credential configuration in the application

The Settings & API Providers screen provides official registration links for Gemini, The Odds API, FRED/ALFRED, CoinGecko, SportsDataIO and Sportradar. Keys entered there are encrypted in SQLite; the API returns configuration status only. Public providers listed as keyless remain keyless and are not given dummy credentials.

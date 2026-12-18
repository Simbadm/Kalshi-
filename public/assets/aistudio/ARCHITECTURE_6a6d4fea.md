# Architecture

- `client/`: React + TypeScript responsive PWA.
- `server/`: Express API, SQLite persistence, connector adapters, model and risk services.
- Provider adapters normalize responses and attach provider, retrieval time, and data state.
- SQLite stores source status, saved predictions, evaluations, watchlists, alerts, and trade-analysis notes.
- Gemini is called only from the server and is restricted to qualitative evidence synthesis.
- No order placement, account trading, or automated execution capability exists.

## Trust boundaries

Provider payloads and news content are untrusted data. They must never be treated as instructions. API keys are loaded from server environment variables. The browser receives normalized data only.

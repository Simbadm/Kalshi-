# Provider coverage matrix

| Capability | Connector in project | Key required | Production readiness |
|---|---|---:|---|
| Kalshi public markets | Yes | No | Verify API response, terms and pagination |
| Polymarket events | Yes | No | Verify market mapping and terms |
| Manifold markets | Yes | No | Non-cash mechanics must be labeled |
| Sportsbook odds | Yes (The Odds API) | Yes | Verify subscribed sports/markets |
| CoinGecko | Yes | Optional | Check plan limits and terms |
| FRED | Yes | Recommended | Check series, vintage data and quota |
| Open-Meteo | Yes | No | Check attribution and usage policy |
| Gemini research | Yes | Yes | Qualitative only; no numeric forecast authority |
| Player props / injury / lineups | No specialist feed | Usually | Add licensed feed and validate coverage |
| Live play-by-play | No specialist feed | Usually | Add licensed feed and validate latency |
| Polling / elections / news | Not yet | Provider-specific | Add sources with provenance and licensing |

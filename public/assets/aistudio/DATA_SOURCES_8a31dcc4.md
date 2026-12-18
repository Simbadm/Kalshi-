# Data sources and setup

| Source | Purpose | Credentials | Default state |
|---|---|---:|---|
| Kalshi public Trade API | Market/event discovery and quotes | No key for public endpoints | Live when reachable |
| Polymarket Gamma API | Public event discovery | No key for public endpoints | Live when reachable |
| Manifold API | Public market discovery | No key for public endpoints | Live when reachable |
| The Odds API | Sportsbook odds | API key | Unavailable until configured |
| FRED | Macroeconomic series | API key recommended | Unavailable until configured |
| CoinGecko | Crypto market data | Optional key | Live/unavailable by response |
| Open-Meteo | Weather forecast | No key for basic use | Live when reachable |
| Gemini | Evidence synthesis | API key | Unavailable until configured |

Verify API terms, rate limits, geographic restrictions, attribution, historical depth and redistribution rights before production use. SportsDataIO, Sportradar, Stats Perform/Opta, official league feeds, BLS, BEA, ALFRED, NOAA/NWS, GDELT, election authorities and other specialist feeds are extension points; do not imply they are connected until a licensed adapter is implemented and tested.

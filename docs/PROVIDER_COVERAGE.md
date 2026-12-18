# Provider Coverage Matrix

| Research Category | Market Discovery | Official / Domain Feed Connected | Quantitative Baseline | Deep Specialist Model |
|---|---|---|---|---|
| Politics and Elections | Kalshi, Polymarket, Manifold | FEC / Certified Election Feed (`UNAVAILABLE` until configured) | Yes (Logit-Blend + Snapshot) | Gated on certified polling feed |
| Economics and Federal Reserve | Kalshi, Polymarket, Manifold | U.S. Treasury Fiscal Data (`LIVE`), FRED/ALFRED (`UNAVAILABLE` without key) | Yes | ALFRED vintage backtest required |
| Cryptocurrency | Kalshi, Polymarket, Manifold | CoinGecko (`LIVE`), DefiLlama (`LIVE`) | Yes | Benchmark RTI reconciliation required |
| Sports | Kalshi, Polymarket | The Odds API (`UNAVAILABLE` without key), SportsDataIO/Sportradar (`UNAVAILABLE` gated) | Yes + Leakage Guard | Gated on licensed feeds + validation |
| Weather and Climate | Kalshi | Open-Meteo (`LIVE`), NOAA / NWS (`LIVE`) | Yes | Station-level CLI historical model extension |
| Technology and AI | Kalshi, Polymarket, Manifold | Primary registries (`UNAVAILABLE` extension point) | Yes | Manual evidence signals |
| Entertainment and Pop Culture | Kalshi, Polymarket, Manifold | Box Office / Awards (`UNAVAILABLE` gated) | Yes | Manual evidence signals |
| Business and Financial Markets | Kalshi, Polymarket, Manifold | SEC EDGAR (`UNAVAILABLE` extension point) | Yes | Filing watcher extension |
| Global Events and Geopolitics | Kalshi, Polymarket, Manifold | GDELT (`UNAVAILABLE` / timeout-guarded) | Yes | Official communique verification |

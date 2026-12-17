# Verification & Test Report — Kalshi Intelligence

## 1. Automated Unit Test Suite (`npm test`)

Command executed:
```bash
npm test
# runs: tsx --test server/math/core.test.ts server/providers/normalize.test.ts
```

### Coverage Summary (13/13 Passing)

#### Quantitative & Statistical Engine (`server/math/core.test.ts` — 7 tests)
1. `americanOddsToImpliedProb converts favorites, underdogs, and rejects invalid odds` — Verifies `-150` -> `0.6`, `+200` -> `0.3333...`, `0` -> `null`, `NaN` -> `null`.
2. `transitionDataState enforces LIVE -> CACHED -> STALE -> UNAVAILABLE and respects DEMO flag` — Verifies TTL, stale threshold, error transitions, and strict separation between `UNAVAILABLE` (`demoMode=false`) and `DEMO` (`demoMode=true`).
3. `deduplicateEvidenceGroups prevents syndicated sources from double-counting` — Verifies that correlated evidence sharing a `sourceGroup` (e.g. two AP wire syndicates) contributes once to the logit update rather than amplifying probability shifts.
4. `computeHybridProbability returns UNAVAILABLE for invalid prior and deterministic uncertainty when valid` — Verifies fail-closed `UNAVAILABLE` for out-of-range priors (`-0.2`), calibrated posterior probability, and deterministic 90% confidence intervals (`lower <= prob <= upper`).
5. `computeTradeAnalysis calculates break-even, EV, fees, and liquidity warnings accurately` — Verifies net expected value (`$8.00`), break-even probability (`48%`), max profit/loss (`+$52 / -$48`), quarter-Kelly sizing (`3.85%`), +/-5% scenario sensitivity, and low-liquidity/wide-spread warnings.
6. `Brier score, Log Loss, and sample-size warning behave properly` — Verifies exact Brier (`0.04`), Log Loss, and the `< 30` resolved sample-size warning gate.
7. `validateSportsModelFeatures blocks post-start leakage in PREGAME mode` — Verifies that any feature observed at or after `eventStartTime` (e.g. `first_quarter_epa_per_play` at `18:15Z >= 18:00Z`) triggers `status: 'BLOCKED_LEAKAGE'` in `PREGAME` mode while remaining valid in `LIVE` mode.

#### Normalization & Cross-Venue Matching (`server/providers/normalize.test.ts` — 6 tests)
8. `mapRawCategory classifies all 9 canonical categories accurately` — Verifies exact routing across all 9 canonical research categories without regex substring collisions (e.g. `'ai'` inside `'Entertainment'`).
9. `normalizeKalshiEvents parses _dollars fields and skips KXMVE combo wrappers` — Verifies `_dollars`/`_fp` field parsing and exclusion of multi-leg `KXMVE` combo parlays.
10. `normalizePolymarketEvents and normalizeManifoldMarkets attach explicit provenance and non-cash flags` — Verifies Polymarket outcome price extraction and Manifold `nonCashMechanics: true` / `volumeUsd: null` enforcement.
11. `buildCrossVenueCandidates pairs matching titles and attaches non-cash / date warnings` — Verifies cross-venue delta calculation and Mana / settlement-date mismatch warnings.
12. `normalizePolymarketEvents extracts multiple active sub-markets ordered by volume and skips closed ones` — Verifies multi-candidate Gamma event expansion and closed sub-market filtering.
13. `buildCrossVenueCandidates rejects cross-category and conflicting-candidate false positives` — Verifies that same-template contracts for different candidates (e.g. Bennett vs Netanyahu) and cross-category overlaps (e.g. Politics vs NFL Sports) are rejected.

### Exact Final `npm test` Output

```text
TAP version 13
# Subtest: americanOddsToImpliedProb converts favorites, underdogs, and rejects invalid odds
ok 1 - americanOddsToImpliedProb converts favorites, underdogs, and rejects invalid odds
# Subtest: transitionDataState enforces LIVE -> CACHED -> STALE -> UNAVAILABLE and respects DEMO flag
ok 2 - transitionDataState enforces LIVE -> CACHED -> STALE -> UNAVAILABLE and respects DEMO flag
# Subtest: deduplicateEvidenceGroups prevents syndicated sources from double-counting
ok 3 - deduplicateEvidenceGroups prevents syndicated sources from double-counting
# Subtest: computeHybridProbability returns UNAVAILABLE for invalid prior and deterministic uncertainty when valid
ok 4 - computeHybridProbability returns UNAVAILABLE for invalid prior and deterministic uncertainty when valid
# Subtest: computeTradeAnalysis calculates break-even, EV, fees, and liquidity warnings accurately
ok 5 - computeTradeAnalysis calculates break-even, EV, fees, and liquidity warnings accurately
# Subtest: Brier score, Log Loss, and sample-size warning behave properly
ok 6 - Brier score, Log Loss, and sample-size warning behave properly
# Subtest: validateSportsModelFeatures blocks post-start leakage in PREGAME mode
ok 7 - validateSportsModelFeatures blocks post-start leakage in PREGAME mode
# Subtest: mapRawCategory classifies all 9 canonical categories accurately
ok 8 - mapRawCategory classifies all 9 canonical categories accurately
# Subtest: normalizeKalshiEvents parses _dollars fields and skips KXMVE combo wrappers
ok 9 - normalizeKalshiEvents parses _dollars fields and skips KXMVE combo wrappers
# Subtest: normalizePolymarketEvents and normalizeManifoldMarkets attach explicit provenance and non-cash flags
ok 10 - normalizePolymarketEvents and normalizeManifoldMarkets attach explicit provenance and non-cash flags
# Subtest: buildCrossVenueCandidates pairs matching titles and attaches non-cash / date warnings
ok 11 - buildCrossVenueCandidates pairs matching titles and attaches non-cash / date warnings
# Subtest: normalizePolymarketEvents extracts multiple active sub-markets ordered by volume and skips closed ones
ok 12 - normalizePolymarketEvents extracts multiple active sub-markets ordered by volume and skips closed ones
# Subtest: buildCrossVenueCandidates rejects cross-category and conflicting-candidate false positives
ok 13 - buildCrossVenueCandidates rejects cross-category and conflicting-candidate false positives
1..13
# tests 13
# suites 0
# pass 13
# fail 0
```

## 2. Type Checking & Production Build

- `npm run lint` (`tsc --noEmit`, strict mode): **Passed (exit code 0, 0 errors)**.
- `npm run build` (`vite build` + PWA Service Worker `dist/sw.js` + `dist/manifest.webmanifest`): **Passed (0 errors)**.

## 3. End-to-End Headless Browser Verification (`playwright-cli`)

Verified live on `http://localhost:3000` at both Desktop (`1440x900`) and Mobile (`390x844`):
- **Console / Runtime Errors:** `Errors: 0, Warnings: 0`.
- **Overview & Provider Provenance:** Verified live connectors (`Kalshi Public Trade API v2`, `Polymarket Gamma API`, `Manifold Markets API`, `U.S. Treasury Fiscal Data`, `CoinGecko Spot Feed`, `DefiLlama On-Chain TVL`, `Open-Meteo Weather API`, `NOAA / National Weather Service`, `Gemini Qualitative Analyst` = `9 / 13 LIVE`) and honest `UNAVAILABLE` states for unconfigured keyed/licensed providers (`The Odds API`, `FRED / ALFRED`, `SportsDataIO`, `Sportradar`).
- **Markets & Cross-Venue Matching:** Verified Kalshi vs Polymarket candidate overlaps (up to `100%` exact lexical match with `6640 days` settlement-date difference warnings surfaced) and manual equivalence review controls (`EQUIVALENT`, `PARTIAL OVERLAP`, `NON EQUIVALENT`).
- **Hybrid Predictive Engine & Ledger:** Verified deterministic probability evaluation with uncertainty intervals, snapshot saving to SQLite, and Gemini qualitative synthesis separation.
- **Sports Leakage Guard:** Verified blocking of post-start features in `PREGAME` mode and explicit settlement taxonomy (`FINAL`, `OVERTIME`, `EXTRA_INNINGS`, `POSTPONED`, `CANCELLED`, `SUSPENDED`).
- **Performance Lab:** Verified immutable ledger resolution (`YES (1)` / `NO (0)`), Brier Score, Log Loss, Market Brier Skill Score, SVG Reliability Calibration plot, and `n < 30` sample-size warning.
- **Manual Trade EV & Alerts:** Verified EV, break-even probability, max profit/loss, quarter-Kelly cap, +/-5% scenarios, and absence of any order-execution endpoints.
- **Mobile PWA Layout (`390x844`):** Verified responsive stacking, `>= 44px` touch targets, and bottom navigation (`<= 15%` viewport height).


## 4. Settings & API Credential Vault (new)

Added coverage in `server/settings/secrets.test.ts` for encrypted-at-rest storage, non-disclosure in status metadata, admin-token validation, and deletion of encrypted overrides.

**Not yet executed in this editing environment:** dependency installation did not complete, so this new test and the full project build/typecheck must be run in Google AI Studio. Do not interpret the previous 13/13 report above as validation of the new settings changes.

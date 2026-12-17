import assert from 'node:assert/strict';
import test from 'node:test';
import {
  americanOddsToImpliedProb,
  computeBrierScore,
  computeHybridProbability,
  computeLogLoss,
  computePerformanceReport,
  computeTradeAnalysis,
  deduplicateEvidenceGroups,
  transitionDataState,
  validateSportsModelFeatures,
} from './core.ts';
import type { PredictionLedgerEntry } from '../../src/types.ts';

test('americanOddsToImpliedProb converts favorites, underdogs, and rejects invalid odds', () => {
  const fav = americanOddsToImpliedProb(-150);
  assert.ok(fav !== null && Math.abs(fav - 0.6) < 1e-6);

  const dog = americanOddsToImpliedProb(150);
  assert.ok(dog !== null && Math.abs(dog - 0.4) < 1e-6);

  assert.equal(americanOddsToImpliedProb(0), null);
  assert.equal(americanOddsToImpliedProb(50), null);
  assert.equal(americanOddsToImpliedProb(Number.NaN), null);
});

test('transitionDataState enforces LIVE -> CACHED -> STALE -> UNAVAILABLE and respects DEMO flag', () => {
  const base = 1_000_000;
  assert.equal(
    transitionDataState({
      fetchedAtMs: base,
      nowMs: base + 10_000,
      ttlMs: 30_000,
      staleAfterMs: 300_000,
      isError: false,
      demoMode: false,
    }),
    'LIVE'
  );
  assert.equal(
    transitionDataState({
      fetchedAtMs: base,
      nowMs: base + 45_000,
      ttlMs: 30_000,
      staleAfterMs: 300_000,
      isError: false,
      demoMode: false,
    }),
    'CACHED'
  );
  assert.equal(
    transitionDataState({
      fetchedAtMs: base,
      nowMs: base + 100_000,
      ttlMs: 30_000,
      staleAfterMs: 300_000,
      isError: true,
      demoMode: false,
    }),
    'STALE'
  );
  assert.equal(
    transitionDataState({
      fetchedAtMs: null,
      nowMs: base,
      ttlMs: 30_000,
      staleAfterMs: 300_000,
      isError: true,
      demoMode: false,
    }),
    'UNAVAILABLE'
  );
  assert.equal(
    transitionDataState({
      fetchedAtMs: null,
      nowMs: base,
      ttlMs: 30_000,
      staleAfterMs: 300_000,
      isError: true,
      demoMode: true,
    }),
    'DEMO'
  );
});

test('deduplicateEvidenceGroups prevents syndicated sources from double-counting', () => {
  const groups = deduplicateEvidenceGroups([
    { sourceId: 'ap-1', sourceGroup: 'ap-wire', label: 'AP Report', directionScore: 0.8, weight: 0.7 },
    { sourceId: 'reprint-1', sourceGroup: 'ap-wire', label: 'Syndicated Reprint A', directionScore: 0.8, weight: 0.7 },
    { sourceId: 'reprint-2', sourceGroup: 'ap-wire', label: 'Syndicated Reprint B', directionScore: 0.8, weight: 0.7 },
    { sourceId: 'official', sourceGroup: 'bls-release', label: 'BLS Primary', directionScore: -0.4, weight: 0.9 },
  ]);

  assert.equal(groups.length, 2);
  const ap = groups.find((g) => g.sourceGroup === 'ap-wire');
  assert.ok(ap);
  assert.equal(ap.rawCount, 3);
  assert.equal(ap.effectiveWeight, 0.7);
});

test('computeHybridProbability returns UNAVAILABLE for invalid prior and deterministic uncertainty when valid', () => {
  const invalid = computeHybridProbability({
    marketTicker: 'TEST',
    title: 'Invalid Prior',
    category: 'Economics and Federal Reserve',
    horizon: '2026-12-31',
    priorBaseRatePct: 0,
    marketImpliedPct: 50,
    externalConsensusPct: null,
    sampleSize: 20,
    evidenceSignals: [],
  });
  assert.equal(invalid.state, 'UNAVAILABLE');
  assert.equal(invalid.modelProbabilityPct, null);

  const valid = computeHybridProbability({
    marketTicker: 'KXCPI-26NOV',
    title: 'CPI Above 2.8%',
    category: 'Economics and Federal Reserve',
    horizon: '2026-12-10',
    priorBaseRatePct: 60,
    marketImpliedPct: 52,
    externalConsensusPct: 55,
    sampleSize: 40,
    evidenceSignals: [
      { sourceId: 'bls', sourceGroup: 'official-stat', label: 'Shelter trend', directionScore: 0.5, weight: 0.8 },
    ],
  });
  assert.equal(valid.state, 'LIVE');
  assert.ok(valid.modelProbabilityPct !== null && valid.modelProbabilityPct > 55);
  assert.ok(valid.uncertaintyLowPct !== null && valid.uncertaintyHighPct !== null);
  assert.ok(valid.uncertaintyLowPct < valid.modelProbabilityPct && valid.modelProbabilityPct < valid.uncertaintyHighPct);
});

test('computeTradeAnalysis calculates break-even, EV, fees, and liquidity warnings accurately', () => {
  const res = computeTradeAnalysis({
    ticker: 'KXFED-26DEC',
    title: 'Fed Rate Cut 25bps',
    side: 'YES',
    contracts: 100,
    entryPriceCents: 45,
    feePerContractCents: 2,
    estimatedProbPct: 60,
    bidPriceCents: 42,
    askPriceCents: 48,
    openInterestContracts: 500,
  });
  assert.equal(res.totalStakeDollars, 45);
  assert.equal(res.totalFeesDollars, 2);
  assert.equal(res.totalCostWithFeesDollars, 47);
  assert.equal(res.breakEvenProbPct, 47);
  assert.equal(res.expectedValueDollars, 13);
  assert.equal(res.maxNetProfitDollars, 53);
  assert.equal(res.spreadCents, 6);
  assert.ok(res.liquidityWarning && res.liquidityWarning.includes('spread'));
});

test('Brier score, Log Loss, and sample-size warning behave properly', () => {
  assert.equal(computeBrierScore(0.8, 1), 0.04);
  assert.equal(computeBrierScore(0.2, 0), 0.04);
  assert.ok(computeLogLoss(0.8, 1) < computeLogLoss(0.2, 1));

  const mockEntries: PredictionLedgerEntry[] = [
    {
      id: 1,
      marketTicker: 'M1',
      title: 'Test 1',
      category: 'Economics and Federal Reserve',
      modelVersion: 'v1',
      forecastTimestamp: '2026-10-01T00:00:00Z',
      horizon: '2026-11-01',
      modelProbability: 0.7,
      ciLow: 0.6,
      ciHigh: 0.8,
      marketProbability: 0.55,
      externalConsensus: null,
      featuresJson: '{}',
      snapshotRef: 'snap-1',
      evidenceSummary: 'test',
      geminiSynthesis: null,
      outcome: 1,
      resolutionSource: 'BLS',
      resolvedAt: '2026-11-02T00:00:00Z',
      brierScore: 0.09,
      logLoss: 0.356,
    },
  ];
  const report = computePerformanceReport(mockEntries);
  assert.equal(report.resolvedCount, 1);
  assert.ok(report.sampleSizeWarning && report.sampleSizeWarning.includes('minimum 30'));
  assert.equal(report.meanBrierScore, 0.09);
});

test('validateSportsModelFeatures blocks post-start leakage in PREGAME mode', () => {
  const start = '2026-11-20T19:00:00Z';
  const leaky = validateSportsModelFeatures(
    'PREGAME',
    start,
    [
      { featureName: 'rolling_epa_pregame', effectiveAtIso: '2026-11-19T12:00:00Z' },
      { featureName: 'first_quarter_yards', effectiveAtIso: '2026-11-20T19:20:00Z' },
    ],
    'SCHEDULED'
  );
  assert.equal(leaky.allowed, false);
  assert.equal(leaky.violations.length, 1);
  assert.equal(leaky.violations[0].featureName, 'first_quarter_yards');

  const clean = validateSportsModelFeatures(
    'PREGAME',
    start,
    [{ featureName: 'rolling_epa_pregame', effectiveAtIso: '2026-11-19T12:00:00Z' }],
    'POSTPONED'
  );
  assert.equal(clean.allowed, true);
  assert.ok(clean.settlementRuleGuidance.includes('POSTPONED'));
});

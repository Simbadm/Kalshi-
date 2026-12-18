import type {
  CalibrationBin,
  DataState,
  EvidenceSignalInput,
  HybridPredictionInput,
  HybridPredictionResult,
  PerformanceReport,
  PredictionLedgerEntry,
  SportsGameState,
  SportsLeakageValidationResult,
  TradeAnalysisInput,
  TradeAnalysisResult,
} from '../../src/types.ts';

export const QUANT_MODEL_VERSION = 'ki-quant-logit-blend-v1.2';

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function logit(p: number): number {
  const safe = clamp(p, 0.001, 0.999);
  return Math.log(safe / (1 - safe));
}

export function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

/**
 * Transitions provider data state cleanly based on fetch timing, cache TTL,
 * staleness threshold, error status, and explicit DEMO_MODE setting.
 */
export function transitionDataState(params: {
  fetchedAtMs: number | null;
  nowMs: number;
  ttlMs: number;
  staleAfterMs: number;
  isError: boolean;
  demoMode: boolean;
}): DataState {
  if (params.demoMode && params.fetchedAtMs === null) {
    return 'DEMO';
  }
  if (params.fetchedAtMs === null) {
    return 'UNAVAILABLE';
  }
  const ageMs = Math.max(0, params.nowMs - params.fetchedAtMs);
  if (params.isError) {
    return ageMs <= params.staleAfterMs ? 'STALE' : 'UNAVAILABLE';
  }
  if (ageMs <= params.ttlMs) {
    return 'LIVE';
  }
  if (ageMs <= params.staleAfterMs) {
    return 'CACHED';
  }
  return 'STALE';
}

/**
 * Converts American moneyline odds (e.g. -150, +130) to raw implied probability (0..1).
 * Returns null for invalid values (NaN, 0, or (-100, 100) exclusive excluding 0).
 */
export function americanOddsToImpliedProb(odds: number): number | null {
  if (!Number.isFinite(odds) || odds === 0) return null;
  if (odds > -100 && odds < 100) return null;
  if (odds < 0) {
    return (-odds) / (-odds + 100);
  }
  return 100 / (odds + 100);
}

/**
 * Deduplicates correlated/syndicated evidence sources by sourceGroup so multiple
 * outlets reprinting the same wire story are never double-counted as independent.
 */
export function deduplicateEvidenceGroups(signals: EvidenceSignalInput[]): Array<{
  sourceGroup: string;
  rawCount: number;
  effectiveWeight: number;
  meanDirection: number;
}> {
  const grouped = new Map<string, EvidenceSignalInput[]>();
  for (const s of signals) {
    const key = (s.sourceGroup || s.sourceId || 'ungrouped').trim().toLowerCase();
    const list = grouped.get(key) ?? [];
    list.push(s);
    grouped.set(key, list);
  }

  const out: Array<{
    sourceGroup: string;
    rawCount: number;
    effectiveWeight: number;
    meanDirection: number;
  }> = [];

  for (const [sourceGroup, items] of grouped.entries()) {
    const rawCount = items.length;
    let sumDir = 0;
    let maxWeight = 0;
    for (const item of items) {
      sumDir += clamp(item.directionScore, -1, 1);
      maxWeight = Math.max(maxWeight, clamp(item.weight, 0, 1));
    }
    // Effective group weight is capped at the strongest member's weight;
    // independent confirmation within the same syndicate adds zero extra weight.
    out.push({
      sourceGroup,
      rawCount,
      effectiveWeight: Number(maxWeight.toFixed(4)),
      meanDirection: Number((sumDir / rawCount).toFixed(4)),
    });
  }
  return out;
}

/**
 * Deterministic quantitative baseline forecasting model.
 * Requires a valid explicit numeric priorBaseRatePct (0.1..99.9).
 * Never delegates probability calculation to Gemini or invents missing numbers.
 */
export function computeHybridProbability(
  input: HybridPredictionInput,
  nowIso: string = new Date().toISOString(),
  snapshotRef: string = `snap-${Date.now()}`
): HybridPredictionResult {
  if (
    !Number.isFinite(input.priorBaseRatePct) ||
    input.priorBaseRatePct <= 0 ||
    input.priorBaseRatePct >= 100
  ) {
    return {
      state: 'UNAVAILABLE',
      modelVersion: QUANT_MODEL_VERSION,
      snapshotRef,
      forecastTimestamp: nowIso,
      modelProbabilityPct: null,
      uncertaintyLowPct: null,
      uncertaintyHighPct: null,
      uncertaintyMethod: 'Wilson-adjusted logit variance unavailable without valid prior',
      marketImpliedPct: input.marketImpliedPct,
      externalConsensusPct: input.externalConsensusPct,
      edgeVsMarketPct: null,
      deduplicatedGroups: [],
      unavailableReason: 'Valid priorBaseRatePct between 0.1 and 99.9 is required.',
    };
  }

  const priorP = clamp(input.priorBaseRatePct / 100, 0.001, 0.999);
  const marketP =
    input.marketImpliedPct !== null &&
    Number.isFinite(input.marketImpliedPct) &&
    input.marketImpliedPct > 0 &&
    input.marketImpliedPct < 100
      ? clamp(input.marketImpliedPct / 100, 0.001, 0.999)
      : null;

  const externalP =
    input.externalConsensusPct !== null &&
    Number.isFinite(input.externalConsensusPct) &&
    input.externalConsensusPct > 0 &&
    input.externalConsensusPct < 100
      ? clamp(input.externalConsensusPct / 100, 0.001, 0.999)
      : null;

  // Log-odds weighted blend: prior has baseline anchor, market & external add liquidity-weighted priors
  let logitSum = 0.55 * logit(priorP);
  let weightSum = 0.55;

  if (marketP !== null) {
    logitSum += 0.25 * logit(marketP);
    weightSum += 0.25;
  }
  if (externalP !== null) {
    logitSum += 0.20 * logit(externalP);
    weightSum += 0.20;
  }

  const baseLogit = logitSum / weightSum;
  const deduplicatedGroups = deduplicateEvidenceGroups(input.evidenceSignals ?? []);

  // Evidence adjustment capped cleanly in log-odds space (+/- 0.85 logits max)
  let evidenceAdjustment = 0;
  for (const g of deduplicatedGroups) {
    evidenceAdjustment += g.meanDirection * g.effectiveWeight * 0.35;
  }
  evidenceAdjustment = clamp(evidenceAdjustment, -0.85, 0.85);

  const finalP = clamp(sigmoid(baseLogit + evidenceAdjustment), 0.005, 0.995);

  // Uncertainty interval via Wilson-style effective sample variance + cross-source dispersion
  const nEff = clamp(Number.isFinite(input.sampleSize) && input.sampleSize > 0 ? input.sampleSize : 20, 5, 5000);
  const binomialSe = Math.sqrt((finalP * (1 - finalP)) / nEff);
  let dispersion = 0;
  if (marketP !== null) {
    dispersion = Math.max(dispersion, Math.abs(finalP - marketP) * 0.35);
  }
  if (externalP !== null) {
    dispersion = Math.max(dispersion, Math.abs(finalP - externalP) * 0.35);
  }
  const halfWidth = clamp(1.645 * binomialSe + dispersion + 0.015, 0.02, 0.35);
  const lowPct = Number((clamp(finalP - halfWidth, 0.001, 0.999) * 100).toFixed(2));
  const highPct = Number((clamp(finalP + halfWidth, 0.001, 0.999) * 100).toFixed(2));
  const modelPct = Number((finalP * 100).toFixed(2));
  const edgeVsMarketPct =
    marketP !== null ? Number((modelPct - marketP * 100).toFixed(2)) : null;

  return {
    state: 'LIVE',
    modelVersion: QUANT_MODEL_VERSION,
    snapshotRef,
    forecastTimestamp: nowIso,
    modelProbabilityPct: modelPct,
    uncertaintyLowPct: lowPct,
    uncertaintyHighPct: highPct,
    uncertaintyMethod: `90% interval (effective n=${nEff}, Wilson SE + cross-venue dispersion)`,
    marketImpliedPct: marketP !== null ? Number((marketP * 100).toFixed(2)) : null,
    externalConsensusPct: externalP !== null ? Number((externalP * 100).toFixed(2)) : null,
    edgeVsMarketPct,
    deduplicatedGroups,
    unavailableReason: null,
  };
}

/**
 * Manual-only trade math calculator. Computes EV, break-even probability with fees,
 * max profit/loss, spread cost, liquidity adequacy, and scenario sensitivity.
 * Never submits or executes trades.
 */
export function computeTradeAnalysis(input: TradeAnalysisInput): TradeAnalysisResult {
  const contracts = Math.max(1, Math.floor(input.contracts));
  const priceCents = clamp(input.entryPriceCents, 1, 99);
  const feeCents = clamp(input.feePerContractCents, 0, 25);
  const estProb = clamp(input.estimatedProbPct / 100, 0.001, 0.999);

  // For binary $1 contract: if user buys YES at priceCents, or NO at priceCents (representing cost of chosen side)
  const stakePerContractDollars = priceCents / 100;
  const feePerContractDollars = feeCents / 100;
  const totalStakeDollars = Number((contracts * stakePerContractDollars).toFixed(2));
  const totalFeesDollars = Number((contracts * feePerContractDollars).toFixed(2));
  const totalCostWithFeesDollars = Number((totalStakeDollars + totalFeesDollars).toFixed(2));

  const maxGrossPayoutDollars = Number((contracts * 1.0).toFixed(2));
  const maxNetProfitDollars = Number((maxGrossPayoutDollars - totalCostWithFeesDollars).toFixed(2));
  const maxLossDollars = totalCostWithFeesDollars;

  // Break-even probability: p * 1.00 = stakePerContract + feePerContract
  const breakEvenProb = clamp(stakePerContractDollars + feePerContractDollars, 0.001, 1.0);
  const breakEvenProbPct = Number((breakEvenProb * 100).toFixed(2));

  // If side is YES, win prob = estProb; if side is NO, win prob = estProb (user enters estimated prob of the selected side winning)
  const expectedPayoutDollars = contracts * estProb * 1.0;
  const expectedValueDollars = Number((expectedPayoutDollars - totalCostWithFeesDollars).toFixed(2));
  const expectedRoiPct =
    totalCostWithFeesDollars > 0
      ? Number(((expectedValueDollars / totalCostWithFeesDollars) * 100).toFixed(2))
      : 0;

  const edgePctPoints = Number(((estProb - breakEvenProb) * 100).toFixed(2));

  const spreadCents =
    input.bidPriceCents !== null && input.askPriceCents !== null
      ? Number(Math.max(0, input.askPriceCents - input.bidPriceCents).toFixed(2))
      : null;

  let liquidityWarning: string | null = null;
  if (spreadCents !== null && spreadCents >= 5) {
    liquidityWarning = `Wide bid-ask spread (${spreadCents}c). Crossing the spread materially reduces expected value.`;
  } else if (
    input.openInterestContracts !== null &&
    contracts > input.openInterestContracts * 0.1
  ) {
    liquidityWarning = `Order size (${contracts}) exceeds 10% of reported open interest (${input.openInterestContracts}). Slippage risk elevated.`;
  }

  // Quarter-Kelly fraction (capped at 10% of bankroll for research safety)
  const costPerDollar = stakePerContractDollars + feePerContractDollars;
  const netOdds = costPerDollar > 0 && costPerDollar < 1 ? (1 - costPerDollar) / costPerDollar : 0;
  const fullKelly = netOdds > 0 ? (estProb * (netOdds + 1) - 1) / netOdds : 0;
  const quarterKellyFractionPct = Number((clamp(fullKelly * 0.25, 0, 0.1) * 100).toFixed(2));

  const adverseProb = clamp(estProb - 0.05, 0.001, 0.999);
  const favorableProb = clamp(estProb + 0.05, 0.001, 0.999);

  return {
    side: input.side,
    contracts,
    entryPriceCents: priceCents,
    totalStakeDollars,
    totalFeesDollars,
    totalCostWithFeesDollars,
    maxGrossPayoutDollars,
    maxNetProfitDollars,
    maxLossDollars,
    breakEvenProbPct,
    expectedValueDollars,
    expectedRoiPct,
    edgePctPoints,
    spreadCents,
    liquidityWarning,
    quarterKellyFractionPct,
    scenarios: {
      adverseMinus5PctEvDollars: Number((contracts * adverseProb - totalCostWithFeesDollars).toFixed(2)),
      baseEvDollars: expectedValueDollars,
      favorablePlus5PctEvDollars: Number((contracts * favorableProb - totalCostWithFeesDollars).toFixed(2)),
    },
    disclaimer:
      'Manual research calculator only. Not financial advice. No automated order placement or execution is supported.',
  };
}

export function computeBrierScore(probability: number, outcome: 0 | 1): number {
  const p = clamp(probability, 0, 1);
  return Number(((p - outcome) ** 2).toFixed(6));
}

export function computeLogLoss(probability: number, outcome: 0 | 1): number {
  const p = clamp(probability, 1e-6, 1 - 1e-6);
  const loss = -(outcome * Math.log(p) + (1 - outcome) * Math.log(1 - p));
  return Number(loss.toFixed(6));
}

export function computeCalibrationBins(
  resolved: Array<{ modelProbability: number; outcome: 0 | 1 }>,
  numBins = 5
): CalibrationBin[] {
  const bins: CalibrationBin[] = [];
  const step = 1 / numBins;
  for (let i = 0; i < numBins; i++) {
    const min = Number((i * step).toFixed(2));
    const max = Number(((i + 1) * step).toFixed(2));
    const items = resolved.filter((r) => {
      if (i === numBins - 1) return r.modelProbability >= min && r.modelProbability <= max;
      return r.modelProbability >= min && r.modelProbability < max;
    });
    const count = items.length;
    const meanPredicted =
      count > 0
        ? Number((items.reduce((acc, x) => acc + x.modelProbability, 0) / count).toFixed(4))
        : null;
    const observedFrequency =
      count > 0
        ? Number((items.reduce((acc, x) => acc + x.outcome, 0) / count).toFixed(4))
        : null;
    bins.push({
      binLabel: `${Math.round(min * 100)}-${Math.round(max * 100)}%`,
      rangeMin: min,
      rangeMax: max,
      count,
      meanPredicted,
      observedFrequency,
    });
  }
  return bins;
}

export function computePerformanceReport(entries: PredictionLedgerEntry[]): PerformanceReport {
  const resolved = entries.filter(
    (e): e is PredictionLedgerEntry & { outcome: 0 | 1 } => e.outcome === 0 || e.outcome === 1
  );

  const resolvedCount = resolved.length;
  const unresolvedCount = entries.length - resolvedCount;

  const sampleSizeWarning =
    resolvedCount < 30
      ? `Low sample warning: only ${resolvedCount} resolved forecasts recorded (minimum 30 recommended for stable calibration inference).`
      : null;

  let meanBrierScore: number | null = null;
  let meanLogLoss: number | null = null;
  let marketMeanBrierScore: number | null = null;
  let brierSkillVsMarket: number | null = null;

  if (resolvedCount > 0) {
    meanBrierScore = Number(
      (
        resolved.reduce((acc, r) => acc + computeBrierScore(r.modelProbability, r.outcome), 0) /
        resolvedCount
      ).toFixed(4)
    );
    meanLogLoss = Number(
      (
        resolved.reduce((acc, r) => acc + computeLogLoss(r.modelProbability, r.outcome), 0) /
        resolvedCount
      ).toFixed(4)
    );

    const withMarket = resolved.filter((r) => r.marketProbability !== null);
    if (withMarket.length > 0) {
      marketMeanBrierScore = Number(
        (
          withMarket.reduce(
            (acc, r) => acc + computeBrierScore(r.marketProbability as number, r.outcome),
            0
          ) / withMarket.length
        ).toFixed(4)
      );
      if (marketMeanBrierScore > 0) {
        const modelOnMatched =
          withMarket.reduce(
            (acc, r) => acc + computeBrierScore(r.modelProbability, r.outcome),
            0
          ) / withMarket.length;
        brierSkillVsMarket = Number((1 - modelOnMatched / marketMeanBrierScore).toFixed(4));
      }
    }
  }

  const byModel = new Map<string, Array<PredictionLedgerEntry & { outcome: 0 | 1 }>>();
  for (const r of resolved) {
    const arr = byModel.get(r.modelVersion) ?? [];
    arr.push(r);
    byModel.set(r.modelVersion, arr);
  }

  const modelComparison = Array.from(byModel.entries()).map(([modelVersion, list]) => ({
    modelVersion,
    resolvedCount: list.length,
    meanBrierScore: Number(
      (
        list.reduce((acc, x) => acc + computeBrierScore(x.modelProbability, x.outcome), 0) /
        list.length
      ).toFixed(4)
    ),
    meanLogLoss: Number(
      (
        list.reduce((acc, x) => acc + computeLogLoss(x.modelProbability, x.outcome), 0) /
        list.length
      ).toFixed(4)
    ),
  }));

  return {
    totalPredictions: entries.length,
    resolvedCount,
    unresolvedCount,
    sampleSizeWarning,
    meanBrierScore,
    meanLogLoss,
    marketMeanBrierScore,
    brierSkillVsMarket,
    outOfSampleNote:
      'All Brier and Log Loss metrics evaluate immutable point-in-time forecasts saved prior to outcome resolution.',
    calibrationBins: computeCalibrationBins(
      resolved.map((r) => ({ modelProbability: r.modelProbability, outcome: r.outcome }))
    ),
    modelComparison,
  };
}

/**
 * Enforces strict temporal leakage boundaries between PREGAME and LIVE sports models.
 * Pregame models MUST NOT consume features with effectiveAt >= gameStartTime.
 */
export function validateSportsModelFeatures(
  mode: 'PREGAME' | 'LIVE',
  gameStartTimeIso: string,
  features: Array<{ featureName: string; effectiveAtIso: string }>,
  gameState: SportsGameState = 'SCHEDULED'
): SportsLeakageValidationResult {
  const startMs = Date.parse(gameStartTimeIso);
  const violations: SportsLeakageValidationResult['violations'] = [];

  if (Number.isNaN(startMs)) {
    violations.push({
      featureName: 'gameStartTimeIso',
      effectiveAtIso: gameStartTimeIso,
      reason: 'Invalid game start timestamp.',
    });
  } else {
    for (const f of features) {
      const fMs = Date.parse(f.effectiveAtIso);
      if (Number.isNaN(fMs)) {
        violations.push({
          featureName: f.featureName,
          effectiveAtIso: f.effectiveAtIso,
          reason: 'Invalid feature timestamp; unverified temporal origin rejected.',
        });
        continue;
      }
      if (mode === 'PREGAME' && fMs >= startMs) {
        violations.push({
          featureName: f.featureName,
          effectiveAtIso: f.effectiveAtIso,
          reason: `Data leakage violation: PREGAME feature effectiveAt (${f.effectiveAtIso}) is at or after game start (${gameStartTimeIso}).`,
        });
      }
      if (mode === 'LIVE' && fMs < startMs) {
        // Allowed for baseline context, but live model must note pregame origin
      }
    }
  }

  let settlementRuleGuidance =
    'Standard settlement: full-game official league result including overtime/extra innings unless regulation-only is explicitly specified in contract rules.';
  if (gameState === 'POSTPONED') {
    settlementRuleGuidance =
      'POSTPONED: Check contract rules for reschedule window (many prediction markets void or carry forward to rescheduled date within a fixed window).';
  } else if (gameState === 'CANCELLED') {
    settlementRuleGuidance =
      'CANCELLED: Binary event contracts typically void/settle at $1.00 or refund cost basis depending on exchange settlement terms.';
  } else if (gameState === 'SUSPENDED') {
    settlementRuleGuidance =
      'SUSPENDED: Markets remain open or paused pending official completion; never mark final until league declares official game.';
  } else if (gameState === 'OVERTIME' || gameState === 'EXTRA_INNINGS') {
    settlementRuleGuidance =
      `${gameState}: Full-game winner/total contracts include overtime/extra innings; period-specific contracts (e.g. 4th quarter / 9th inning) exclude OT unless stated.`;
  }

  return {
    allowed: violations.length === 0,
    mode,
    gameStartTimeIso,
    violations,
    settlementRuleGuidance,
  };
}

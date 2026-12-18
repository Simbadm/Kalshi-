export type DataState = 'LIVE' | 'CACHED' | 'DEMO' | 'UNAVAILABLE' | 'STALE';

export const RESEARCH_CATEGORIES = [
  'Politics and Elections',
  'Economics and Federal Reserve',
  'Cryptocurrency',
  'Sports',
  'Weather and Climate',
  'Technology and AI',
  'Entertainment and Pop Culture',
  'Business and Financial Markets',
  'Global Events and Geopolitics',
] as const;

export type ResearchCategory = (typeof RESEARCH_CATEGORIES)[number];

export type VenueName = 'Kalshi' | 'Polymarket' | 'Manifold' | 'The Odds API';

export interface SourceProvenance {
  provider: string;
  retrievedAt: string;
  effectiveAt: string | null;
  freshnessSeconds: number | null;
  state: DataState;
  cacheAgeSeconds?: number;
  nonCashMechanics?: boolean;
  note?: string;
}

export interface NormalizedMarket {
  id: string;
  ticker: string;
  eventTicker: string | null;
  venue: VenueName;
  title: string;
  subtitle: string | null;
  category: ResearchCategory;
  yesProbability: number | null; // 0..1
  yesBid: number | null; // 0..1
  yesAsk: number | null; // 0..1
  spreadCents: number | null;
  volumeUsd: number | null;
  volume24hUsd: number | null;
  openInterestUsd: number | null;
  closeTime: string | null;
  rulesSummary: string | null;
  url: string | null;
  provenance: SourceProvenance;
}

export interface CrossVenueCandidate {
  id: string;
  kalshiMarket: NormalizedMarket;
  externalMarket: NormalizedMarket;
  similarityScore: number; // 0..1
  probabilityDeltaPct: number | null; // Kalshi - External in percentage points
  equivalenceWarnings: string[];
  reviewStatus: 'UNREVIEWED' | 'EQUIVALENT' | 'PARTIAL_OVERLAP' | 'NON_EQUIVALENT';
  discrepancyNotes: string | null;
  reviewedAt: string | null;
}

export interface ProviderStatus {
  id: string;
  name: string;
  category: string;
  credentialsRequired: boolean;
  configured: boolean;
  state: DataState;
  lastCheckedAt: string | null;
  freshnessSeconds: number | null;
  termsNote: string;
  setupEnvVar: string | null;
  endpointUrl: string | null;
  errorReason: string | null;
}

export interface EvidenceSignalInput {
  sourceId: string;
  sourceGroup: string; // Used to prevent double-counting syndicated/correlated feeds
  label: string;
  directionScore: number; // -1 (strongly NO) to +1 (strongly YES)
  weight: number; // 0 to 1
}

export interface HybridPredictionInput {
  marketTicker: string;
  title: string;
  category: ResearchCategory;
  horizon: string;
  priorBaseRatePct: number; // 0.1..99.9
  marketImpliedPct: number | null; // 0.1..99.9 or null
  externalConsensusPct: number | null; // 0.1..99.9 or null
  sampleSize: number; // historical reference sample count
  evidenceSignals: EvidenceSignalInput[];
}

export interface HybridPredictionResult {
  state: DataState;
  modelVersion: string;
  snapshotRef: string;
  forecastTimestamp: string;
  modelProbabilityPct: number | null;
  uncertaintyLowPct: number | null;
  uncertaintyHighPct: number | null;
  uncertaintyMethod: string;
  marketImpliedPct: number | null;
  externalConsensusPct: number | null;
  edgeVsMarketPct: number | null;
  deduplicatedGroups: Array<{
    sourceGroup: string;
    rawCount: number;
    effectiveWeight: number;
    meanDirection: number;
  }>;
  unavailableReason: string | null;
}

export interface GeminiQualitativeSynthesis {
  state: DataState;
  modelName: string;
  generatedAt: string;
  summary: string;
  evidenceSupportingYes: string[];
  evidenceSupportingNo: string[];
  contradictionsAndGaps: string[];
  modelVsMarketExplanation: string;
  scenarios: {
    bull: string;
    base: string;
    bear: string;
  };
  keyAssumptions: string[];
  citedSourceRefs: string[];
  unavailableReason: string | null;
}

export interface PredictionLedgerEntry {
  id: number;
  marketTicker: string;
  title: string;
  category: ResearchCategory;
  modelVersion: string;
  forecastTimestamp: string;
  horizon: string;
  modelProbability: number; // 0..1
  ciLow: number | null;
  ciHigh: number | null;
  marketProbability: number | null;
  externalConsensus: number | null;
  featuresJson: string;
  snapshotRef: string;
  evidenceSummary: string;
  geminiSynthesis: string | null;
  outcome: number | null; // 0 or 1
  resolutionSource: string | null;
  resolvedAt: string | null;
  brierScore: number | null;
  logLoss: number | null;
}

export interface CalibrationBin {
  binLabel: string;
  rangeMin: number;
  rangeMax: number;
  count: number;
  meanPredicted: number | null;
  observedFrequency: number | null;
}

export interface PerformanceReport {
  totalPredictions: number;
  resolvedCount: number;
  unresolvedCount: number;
  sampleSizeWarning: string | null;
  meanBrierScore: number | null;
  meanLogLoss: number | null;
  marketMeanBrierScore: number | null;
  brierSkillVsMarket: number | null;
  outOfSampleNote: string;
  calibrationBins: CalibrationBin[];
  modelComparison: Array<{
    modelVersion: string;
    resolvedCount: number;
    meanBrierScore: number | null;
    meanLogLoss: number | null;
  }>;
}

export type SportsGameState =
  | 'SCHEDULED'
  | 'IN_PROGRESS'
  | 'HALFTIME'
  | 'OVERTIME'
  | 'EXTRA_INNINGS'
  | 'FINAL'
  | 'POSTPONED'
  | 'CANCELLED'
  | 'SUSPENDED';

export interface SportsOddsEvent {
  id: string;
  sportKey: string;
  sportLabel: string;
  commenceTime: string;
  homeTeam: string;
  awayTeam: string;
  gameState: SportsGameState;
  bookmakersCount: number;
  homeImpliedProbPct: number | null;
  awayImpliedProbPct: number | null;
  provenance: SourceProvenance;
}

export interface SportsLeakageValidationResult {
  allowed: boolean;
  mode: 'PREGAME' | 'LIVE';
  gameStartTimeIso: string;
  violations: Array<{
    featureName: string;
    effectiveAtIso: string;
    reason: string;
  }>;
  settlementRuleGuidance: string;
}

export interface CategoryFeedItem {
  id: string;
  category: ResearchCategory;
  sourceName: string;
  title: string;
  metricValue: string;
  metricUnit: string;
  effectiveAt: string | null;
  retrievedAt: string;
  state: DataState;
  url: string | null;
  note: string;
}

export interface TradeAnalysisInput {
  ticker: string;
  title: string;
  side: 'YES' | 'NO';
  contracts: number;
  entryPriceCents: number; // 1..99
  feePerContractCents: number; // 0..25
  estimatedProbPct: number; // 0.1..99.9
  bidPriceCents: number | null;
  askPriceCents: number | null;
  openInterestContracts: number | null;
}

export interface TradeAnalysisResult {
  side: 'YES' | 'NO';
  contracts: number;
  entryPriceCents: number;
  totalStakeDollars: number;
  totalFeesDollars: number;
  totalCostWithFeesDollars: number;
  maxGrossPayoutDollars: number;
  maxNetProfitDollars: number;
  maxLossDollars: number;
  breakEvenProbPct: number;
  expectedValueDollars: number;
  expectedRoiPct: number;
  edgePctPoints: number;
  spreadCents: number | null;
  liquidityWarning: string | null;
  quarterKellyFractionPct: number;
  scenarios: {
    adverseMinus5PctEvDollars: number;
    baseEvDollars: number;
    favorablePlus5PctEvDollars: number;
  };
  disclaimer: string;
}

export interface WatchlistItem {
  id: number;
  ticker: string;
  venue: string;
  title: string;
  category: ResearchCategory;
  lastProbability: number | null;
  notes: string;
  createdAt: string;
}

export interface AlertRule {
  id: number;
  ticker: string;
  title: string;
  conditionType: 'PROB_ABOVE' | 'PROB_BELOW' | 'SPREAD_BELOW';
  thresholdPct: number;
  channel: 'IN_APP' | 'WEBHOOK_MANUAL';
  active: boolean;
  lastTriggeredAt: string | null;
  createdAt: string;
}

export interface TradeJournalEntry {
  id: number;
  ticker: string;
  title: string;
  side: 'YES' | 'NO';
  contracts: number;
  entryPriceCents: number;
  feeCents: number;
  estimatedProbPct: number;
  evDollars: number;
  breakEvenPct: number;
  maxPayoutDollars: number;
  notes: string;
  createdAt: string;
}

import { z } from 'zod';
import { RESEARCH_CATEGORIES } from '../src/types.ts';

export const CategorySchema = z.enum(RESEARCH_CATEGORIES);

export const MarketsQuerySchema = z.object({
  category: CategorySchema.optional(),
  venue: z.enum(['ALL', 'Kalshi', 'Polymarket', 'Manifold']).optional(),
  search: z.string().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const CrossVenueReviewSchema = z.object({
  id: z.string().min(3).max(200),
  kalshiTicker: z.string().min(1).max(100),
  externalVenue: z.string().min(1).max(60),
  externalId: z.string().min(1).max(120),
  externalTitle: z.string().min(1).max(300),
  equivalenceStatus: z.enum(['UNREVIEWED', 'EQUIVALENT', 'PARTIAL_OVERLAP', 'NON_EQUIVALENT']),
  discrepancyNotes: z.string().max(500).nullable().optional(),
});

export const EvidenceSignalSchema = z.object({
  sourceId: z.string().min(1).max(80),
  sourceGroup: z.string().min(1).max(80),
  label: z.string().min(1).max(200),
  directionScore: z.number().min(-1).max(1),
  weight: z.number().min(0).max(1),
});

export const PredictEvaluateSchema = z.object({
  marketTicker: z.string().min(1).max(100),
  title: z.string().min(3).max(300),
  category: CategorySchema,
  horizon: z.string().min(1).max(80),
  priorBaseRatePct: z.number().gt(0).lt(100),
  marketImpliedPct: z.number().gt(0).lt(100).nullable(),
  externalConsensusPct: z.number().gt(0).lt(100).nullable(),
  sampleSize: z.number().int().min(1).max(100000).default(25),
  evidenceSignals: z.array(EvidenceSignalSchema).max(20).default([]),
});

export const PredictSynthesizeSchema = PredictEvaluateSchema.extend({
  evidenceNotes: z.string().max(2500).default(''),
  sourceReferences: z.array(z.string().max(200)).max(15).default([]),
});

export const CreatePredictionSchema = z.object({
  marketTicker: z.string().min(1).max(100),
  title: z.string().min(3).max(300),
  category: CategorySchema,
  modelVersion: z.string().min(1).max(80),
  forecastTimestamp: z.string().min(10).max(60),
  horizon: z.string().min(1).max(80),
  modelProbability: z.number().gt(0).lt(1),
  ciLow: z.number().min(0).max(1).nullable(),
  ciHigh: z.number().min(0).max(1).nullable(),
  marketProbability: z.number().min(0).max(1).nullable(),
  externalConsensus: z.number().min(0).max(1).nullable(),
  featuresJson: z.string().max(10000),
  snapshotRef: z.string().min(1).max(120),
  evidenceSummary: z.string().max(2000),
  geminiSynthesis: z.string().max(8000).nullable().optional(),
});

export const ResolvePredictionSchema = z.object({
  outcome: z.union([z.literal(0), z.literal(1)]),
  resolutionSource: z.string().min(2).max(200),
});

export const SportsLeakageSchema = z.object({
  mode: z.enum(['PREGAME', 'LIVE']),
  gameStartTimeIso: z.string().min(10).max(60),
  gameState: z.enum([
    'SCHEDULED',
    'IN_PROGRESS',
    'HALFTIME',
    'OVERTIME',
    'EXTRA_INNINGS',
    'FINAL',
    'POSTPONED',
    'CANCELLED',
    'SUSPENDED',
  ]),
  features: z
    .array(
      z.object({
        featureName: z.string().min(1).max(120),
        effectiveAtIso: z.string().min(10).max(60),
      })
    )
    .max(30),
});

export const TradeAnalysisSchema = z.object({
  ticker: z.string().min(1).max(100),
  title: z.string().min(1).max(300),
  side: z.enum(['YES', 'NO']),
  contracts: z.number().int().min(1).max(1_000_000),
  entryPriceCents: z.number().min(1).max(99),
  feePerContractCents: z.number().min(0).max(25),
  estimatedProbPct: z.number().gt(0).lt(100),
  bidPriceCents: z.number().min(0).max(100).nullable(),
  askPriceCents: z.number().min(0).max(100).nullable(),
  openInterestContracts: z.number().min(0).nullable(),
});

export const TradeJournalSchema = z.object({
  ticker: z.string().min(1).max(100),
  title: z.string().min(1).max(300),
  side: z.enum(['YES', 'NO']),
  contracts: z.number().int().min(1).max(1_000_000),
  entryPriceCents: z.number().min(1).max(99),
  feeCents: z.number().min(0).max(25),
  estimatedProbPct: z.number().gt(0).lt(100),
  evDollars: z.number(),
  breakEvenPct: z.number(),
  maxPayoutDollars: z.number(),
  notes: z.string().max(1000).default(''),
});

export const WatchlistSchema = z.object({
  ticker: z.string().min(1).max(100),
  venue: z.string().min(1).max(60),
  title: z.string().min(1).max(300),
  category: CategorySchema,
  lastProbability: z.number().min(0).max(1).nullable(),
  notes: z.string().max(500).default(''),
});

export const AlertRuleSchema = z.object({
  ticker: z.string().min(1).max(100),
  title: z.string().min(1).max(300),
  conditionType: z.enum(['PROB_ABOVE', 'PROB_BELOW', 'SPREAD_BELOW']),
  thresholdPct: z.number().min(0.1).max(99.9),
  channel: z.enum(['IN_APP', 'WEBHOOK_MANUAL']).default('IN_APP'),
});

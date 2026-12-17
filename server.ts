import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import fs from 'node:fs';
import path from 'node:path';
import type { z } from 'zod';
import {
  deleteAlert,
  deleteWatchlistItem,
  getDb,
  insertAlert,
  insertPrediction,
  insertTradeJournal,
  listAlerts,
  listPredictions,
  listTradeJournal,
  listWatchlist,
  resolvePrediction,
  saveSnapshot,
  upsertMatchingReview,
  upsertWatchlistItem,
} from './server/db.ts';
import {
  computeHybridProbability,
  computePerformanceReport,
  computeTradeAnalysis,
  validateSportsModelFeatures,
} from './server/math/core.ts';
import {
  fetchCategoryResearchFeeds,
  fetchCrossVenueMatches,
  fetchKalshiMarkets,
  fetchManifoldMarkets,
  fetchPolymarketMarkets,
  fetchSportsOdds,
  getAllProviderStatuses,
} from './server/providers/adapters.ts';
import { synthesizeEvidenceWithGemini } from './server/services/gemini.ts';
import {
  AlertRuleSchema,
  CategorySchema,
  CreatePredictionSchema,
  CrossVenueReviewSchema,
  MarketsQuerySchema,
  PredictEvaluateSchema,
  PredictSynthesizeSchema,
  ResolvePredictionSchema,
  SportsLeakageSchema,
  TradeAnalysisSchema,
  TradeJournalSchema,
  WatchlistSchema,
} from './server/validation.ts';
import type { NormalizedMarket } from './src/types.ts';
import {
  PROVIDER_SETTINGS,
  deleteProviderSecret,
  getProviderSecretStatuses,
  getProviderSecret,
  isSettingsAdminAuthorized,
  isSettingsEncryptionReady,
  saveProviderSecret,
  type ProviderSettingId,
} from './server/settings/secrets.ts';

const PORT = Number(process.env.PORT) || 3000;
const app = express();

// Initialize SQLite schema on startup
getDb();

app.disable('x-powered-by');
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    frameguard: false, // Allow Google AI Studio iframe preview
  })
);
app.use(express.json({ limit: '64kb' }));

const apiLimiter = rateLimit({
  windowMs: 60_000,
  max: 180,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many API requests; please wait a moment and retry.' },
});

app.use('/api', apiLimiter);

function parseBody<T>(schema: z.ZodType<T>, req: Request, res: Response): T | null {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({
      error: 'Validation failed',
      details: result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
    return null;
  }
  return result.data;
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'kalshi-intelligence',
    demoMode: process.env.DEMO_MODE === 'true',
    manualOnlyExecution: true,
    timestamp: new Date().toISOString(),
  });
});


// Provider credentials are encrypted at rest. The admin token protects these
// mutation routes because this app does not yet include end-user authentication.
app.get('/api/settings/providers', (_req: Request, res: Response) => {
  res.json({
    providers: getProviderSecretStatuses(),
    encryptionReady: isSettingsEncryptionReady(),
    adminTokenRequired: true,
  });
});

app.put('/api/settings/providers/:id', (req: Request, res: Response) => {
  const id = req.params.id as ProviderSettingId;
  const provider = PROVIDER_SETTINGS.find((item) => item.id === id);
  if (!provider) {
    res.status(404).json({ error: 'Unknown provider setting.' });
    return;
  }
  const authorization = req.header('authorization') || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (!isSettingsAdminAuthorized(token)) {
    res.status(401).json({ error: 'Settings administrator token is missing or invalid.' });
    return;
  }
  if (!isSettingsEncryptionReady()) {
    res.status(503).json({ error: 'Server encryption is not configured. Add SETTINGS_ENCRYPTION_KEY in the hosting environment before saving provider credentials.' });
    return;
  }
  const apiKey = typeof req.body?.apiKey === 'string' ? req.body.apiKey.trim() : '';
  if (apiKey.length < 8 || apiKey.length > 4096 || /[\r\n\0]/.test(apiKey)) {
    res.status(400).json({ error: 'Enter a valid API key (8–4096 characters, no line breaks).' });
    return;
  }
  try {
    saveProviderSecret(id, apiKey);
    res.json({ saved: true, providerId: id, message: 'Credential encrypted and saved. The raw key will not be returned.' });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Could not save provider credential.' });
  }
});

app.delete('/api/settings/providers/:id', (req: Request, res: Response) => {
  const id = req.params.id as ProviderSettingId;
  if (!PROVIDER_SETTINGS.some((item) => item.id === id)) {
    res.status(404).json({ error: 'Unknown provider setting.' });
    return;
  }
  const authorization = req.header('authorization') || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (!isSettingsAdminAuthorized(token)) {
    res.status(401).json({ error: 'Settings administrator token is missing or invalid.' });
    return;
  }
  deleteProviderSecret(id);
  res.json({ deleted: true, providerId: id, message: 'Saved credential removed. Environment-provided credentials, if any, remain active.' });
});

app.get('/api/providers', async (_req: Request, res: Response) => {
  try {
    const providers = await getAllProviderStatuses();
    res.json({
      retrievedAt: new Date().toISOString(),
      demoMode: process.env.DEMO_MODE === 'true',
      providers,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to check providers',
    });
  }
});

app.get('/api/markets', async (req: Request, res: Response) => {
  const parsed = MarketsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid query parameters', details: parsed.error.issues });
    return;
  }

  const { category, venue = 'ALL', search = '', limit = 40 } = parsed.data;
  try {
    const tasks: Array<Promise<{ markets: NormalizedMarket[] }>> = [];
    if (venue === 'ALL' || venue === 'Kalshi') tasks.push(fetchKalshiMarkets(limit));
    if (venue === 'ALL' || venue === 'Polymarket') tasks.push(fetchPolymarketMarkets(Math.min(limit, 30)));
    if (venue === 'ALL' || venue === 'Manifold') tasks.push(fetchManifoldMarkets(Math.min(limit, 30)));

    const settled = await Promise.all(tasks);
    let combined = settled.flatMap((s) => s.markets);

    if (category) {
      combined = combined.filter((m) => m.category === category);
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      combined = combined.filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          m.ticker.toLowerCase().includes(q) ||
          (m.subtitle ?? '').toLowerCase().includes(q)
      );
    }

    res.json({
      retrievedAt: new Date().toISOString(),
      count: combined.length,
      markets: combined.slice(0, limit),
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Market fetch failed',
    });
  }
});

app.get('/api/cross-venue', async (req: Request, res: Response) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const data = await fetchCrossVenueMatches();
    const candidates = search
      ? data.candidates.filter(
          (c) =>
            c.kalshiMarket.title.toLowerCase().includes(search) ||
            c.externalMarket.title.toLowerCase().includes(search)
        )
      : data.candidates;
    res.json({ ...data, candidates });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Cross-venue matching failed',
    });
  }
});

app.post('/api/cross-venue/review', (req: Request, res: Response) => {
  const body = parseBody(CrossVenueReviewSchema, req, res);
  if (!body) return;
  const saved = upsertMatchingReview({
    id: body.id,
    kalshiTicker: body.kalshiTicker,
    externalVenue: body.externalVenue,
    externalId: body.externalId,
    externalTitle: body.externalTitle,
    equivalenceStatus: body.equivalenceStatus,
    discrepancyNotes: body.discrepancyNotes ?? null,
  });
  res.json(saved);
});

app.post('/api/predict/evaluate', (req: Request, res: Response) => {
  const body = parseBody(PredictEvaluateSchema, req, res);
  if (!body) return;

  const snapshotRef = saveSnapshot('quant-features', 'LIVE', body);
  const evaluation = computeHybridProbability(body, new Date().toISOString(), snapshotRef);
  res.json(evaluation);
});

app.post('/api/predict/synthesize', async (req: Request, res: Response) => {
  const body = parseBody(PredictSynthesizeSchema, req, res);
  if (!body) return;

  const snapshotRef = saveSnapshot('quant-synthesis-input', 'LIVE', body);
  const quantResult = computeHybridProbability(body, new Date().toISOString(), snapshotRef);

  const synthesis = await synthesizeEvidenceWithGemini({
    marketTicker: body.marketTicker,
    title: body.title,
    category: body.category,
    quantResult,
    evidenceNotes: body.evidenceNotes,
    sourceReferences: body.sourceReferences,
  });

  res.json({ quantResult, synthesis });
});

app.get('/api/predictions', (_req: Request, res: Response) => {
  res.json({ predictions: listPredictions() });
});

app.post('/api/predictions', (req: Request, res: Response) => {
  const body = parseBody(CreatePredictionSchema, req, res);
  if (!body) return;

  const created = insertPrediction({
    marketTicker: body.marketTicker,
    title: body.title,
    category: body.category,
    modelVersion: body.modelVersion,
    forecastTimestamp: body.forecastTimestamp,
    horizon: body.horizon,
    modelProbability: body.modelProbability,
    ciLow: body.ciLow,
    ciHigh: body.ciHigh,
    marketProbability: body.marketProbability,
    externalConsensus: body.externalConsensus,
    featuresJson: body.featuresJson,
    snapshotRef: body.snapshotRef,
    evidenceSummary: body.evidenceSummary,
    geminiSynthesis: body.geminiSynthesis ?? null,
  });

  res.status(201).json({ prediction: created });
});

app.post('/api/predictions/:id/resolve', (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid prediction ID' });
    return;
  }
  const body = parseBody(ResolvePredictionSchema, req, res);
  if (!body) return;

  const updated = resolvePrediction(id, body.outcome, body.resolutionSource);
  if (!updated) {
    res.status(404).json({ error: 'Prediction not found' });
    return;
  }
  res.json({ prediction: updated });
});

app.get('/api/performance', (_req: Request, res: Response) => {
  const entries = listPredictions();
  const report = computePerformanceReport(entries);
  res.json(report);
});

app.get('/api/sports', async (_req: Request, res: Response) => {
  try {
    const [odds, kalshi] = await Promise.all([fetchSportsOdds(), fetchKalshiMarkets(40)]);
    const sportsMarkets = kalshi.markets.filter((m) => m.category === 'Sports');
    res.json({
      retrievedAt: new Date().toISOString(),
      oddsStatus: odds.status,
      oddsEvents: odds.events,
      kalshiSportsMarkets: sportsMarkets,
      deepModelsGated: {
        pregameAdvancedStats: {
          state: getProviderSecret('sportsdataio') ? 'CACHED' : 'UNAVAILABLE',
          reason: getProviderSecret('sportsdataio')
            ? 'Configured; verify sport-specific backtest calibration before production.'
            : 'Licensed player/injury/lineup feed (SPORTSDATAIO_API_KEY) required.',
        },
        livePlayByPlay: {
          state: getProviderSecret('sportradar') ? 'CACHED' : 'UNAVAILABLE',
          reason: getProviderSecret('sportradar')
            ? 'Configured; verify live state latency.'
            : 'Licensed play-by-play feed (SPORTRADAR_API_KEY) required.',
        },
      },
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Sports fetch failed',
    });
  }
});

app.post('/api/sports/validate-features', (req: Request, res: Response) => {
  const body = parseBody(SportsLeakageSchema, req, res);
  if (!body) return;

  const result = validateSportsModelFeatures(
    body.mode,
    body.gameStartTimeIso,
    body.features,
    body.gameState
  );
  res.json(result);
});

app.get('/api/feeds', async (req: Request, res: Response) => {
  let category: ReturnType<typeof CategorySchema.parse> | undefined;
  if (typeof req.query.category === 'string' && req.query.category.trim()) {
    const parsed = CategorySchema.safeParse(req.query.category);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid category filter' });
      return;
    }
    category = parsed.data;
  }
  const result = await fetchCategoryResearchFeeds(category);
  res.json({
    retrievedAt: new Date().toISOString(),
    items: result.items,
    statuses: result.statuses,
  });
});

app.post('/api/trade/analyze', (req: Request, res: Response) => {
  const body = parseBody(TradeAnalysisSchema, req, res);
  if (!body) return;
  const result = computeTradeAnalysis(body);
  res.json(result);
});

app.get('/api/trade/journal', (_req: Request, res: Response) => {
  res.json({ entries: listTradeJournal() });
});

app.post('/api/trade/journal', (req: Request, res: Response) => {
  const body = parseBody(TradeJournalSchema, req, res);
  if (!body) return;
  const saved = insertTradeJournal(body);
  res.status(201).json({ entry: saved });
});

app.get('/api/watchlist', (_req: Request, res: Response) => {
  res.json({ items: listWatchlist() });
});

app.post('/api/watchlist', (req: Request, res: Response) => {
  const body = parseBody(WatchlistSchema, req, res);
  if (!body) return;
  const saved = upsertWatchlistItem(body);
  res.status(201).json({ item: saved });
});

app.delete('/api/watchlist/:id', (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid watchlist ID' });
    return;
  }
  const removed = deleteWatchlistItem(id);
  res.json({ removed });
});

app.get('/api/alerts', (_req: Request, res: Response) => {
  res.json({ alerts: listAlerts() });
});

app.post('/api/alerts', (req: Request, res: Response) => {
  const body = parseBody(AlertRuleSchema, req, res);
  if (!body) return;
  const saved = insertAlert(body);
  res.status(201).json({ alert: saved });
});

app.delete('/api/alerts/:id', (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid alert ID' });
    return;
  }
  const removed = deleteAlert(id);
  res.json({ removed });
});

// Malformed JSON error handler
app.use((err: Error, _req: Request, res: Response, next: NextFunction) => {
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({ error: 'Malformed JSON request body' });
    return;
  }
  next(err);
});

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve('dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kalshi Intelligence server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});

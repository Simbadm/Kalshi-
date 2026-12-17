import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import type {
  AlertRule,
  CrossVenueCandidate,
  PredictionLedgerEntry,
  ResearchCategory,
  TradeJournalEntry,
  WatchlistItem,
} from '../src/types.ts';
import { computeBrierScore, computeLogLoss } from './math/core.ts';

const DEFAULT_DB_PATH = process.env.SQLITE_DB_PATH || 'data/kalshi_intel.db';

let dbInstance: DatabaseSync | null = null;

export function getDb(dbPath: string = DEFAULT_DB_PATH): DatabaseSync {
  if (dbInstance) return dbInstance;
  const resolved = path.resolve(dbPath);
  const dir = path.dirname(resolved);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new DatabaseSync(resolved);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  runMigrations(db);
  dbInstance = db;
  return db;
}

function runMigrations(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS source_snapshots (
      snapshot_id TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      fetched_at TEXT NOT NULL,
      state TEXT NOT NULL,
      payload_hash TEXT NOT NULL,
      payload_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS predictions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      market_ticker TEXT NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      model_version TEXT NOT NULL,
      forecast_timestamp TEXT NOT NULL,
      horizon TEXT NOT NULL,
      model_probability REAL NOT NULL,
      ci_low REAL,
      ci_high REAL,
      market_probability REAL,
      external_consensus REAL,
      features_json TEXT NOT NULL,
      snapshot_ref TEXT NOT NULL,
      evidence_summary TEXT NOT NULL,
      gemini_synthesis TEXT,
      outcome INTEGER,
      resolution_source TEXT,
      resolved_at TEXT,
      brier_score REAL,
      log_loss REAL
    );

    CREATE TABLE IF NOT EXISTS watchlist (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticker TEXT NOT NULL UNIQUE,
      venue TEXT NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      last_probability REAL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticker TEXT NOT NULL,
      title TEXT NOT NULL,
      condition_type TEXT NOT NULL,
      threshold_pct REAL NOT NULL,
      channel TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      last_triggered_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS trade_journal (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticker TEXT NOT NULL,
      title TEXT NOT NULL,
      side TEXT NOT NULL,
      contracts INTEGER NOT NULL,
      entry_price_cents REAL NOT NULL,
      fee_cents REAL NOT NULL,
      estimated_prob_pct REAL NOT NULL,
      ev_dollars REAL NOT NULL,
      break_even_pct REAL NOT NULL,
      max_payout_dollars REAL NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS matching_reviews (
      id TEXT PRIMARY KEY,
      kalshi_ticker TEXT NOT NULL,
      external_venue TEXT NOT NULL,
      external_id TEXT NOT NULL,
      external_title TEXT NOT NULL,
      equivalence_status TEXT NOT NULL,
      discrepancy_notes TEXT,
      reviewed_at TEXT NOT NULL
    );
  `);

  const row = db.prepare('SELECT COUNT(*) as c FROM schema_migrations WHERE version = 1').get() as { c: number };
  if (row.c === 0) {
    db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
      1,
      new Date().toISOString()
    );
  }
}

export function saveSnapshot(provider: string, state: string, payload: unknown): string {
  const db = getDb();
  const json = JSON.stringify(payload);
  const hash = crypto.createHash('sha256').update(json).digest('hex').slice(0, 16);
  const snapshotId = `snap-${provider.toLowerCase().replace(/[^a-z0-9]/g, '')}-${Date.now()}-${hash.slice(0, 6)}`;
  db.prepare(
    `INSERT OR IGNORE INTO source_snapshots (snapshot_id, provider, fetched_at, state, payload_hash, payload_json)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(snapshotId, provider, new Date().toISOString(), state, hash, json);
  return snapshotId;
}

export function insertPrediction(entry: {
  marketTicker: string;
  title: string;
  category: ResearchCategory;
  modelVersion: string;
  forecastTimestamp: string;
  horizon: string;
  modelProbability: number;
  ciLow: number | null;
  ciHigh: number | null;
  marketProbability: number | null;
  externalConsensus: number | null;
  featuresJson: string;
  snapshotRef: string;
  evidenceSummary: string;
  geminiSynthesis: string | null;
}): PredictionLedgerEntry {
  const db = getDb();
  const result = db
    .prepare(
      `INSERT INTO predictions (
        market_ticker, title, category, model_version, forecast_timestamp, horizon,
        model_probability, ci_low, ci_high, market_probability, external_consensus,
        features_json, snapshot_ref, evidence_summary, gemini_synthesis
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      entry.marketTicker,
      entry.title,
      entry.category,
      entry.modelVersion,
      entry.forecastTimestamp,
      entry.horizon,
      entry.modelProbability,
      entry.ciLow,
      entry.ciHigh,
      entry.marketProbability,
      entry.externalConsensus,
      entry.featuresJson,
      entry.snapshotRef,
      entry.evidenceSummary,
      entry.geminiSynthesis
    );

  const inserted = db
    .prepare('SELECT * FROM predictions WHERE id = ?')
    .get(Number(result.lastInsertRowid)) as Record<string, unknown>;
  return mapPredictionRow(inserted);
}

export function listPredictions(): PredictionLedgerEntry[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM predictions ORDER BY id DESC LIMIT 200').all() as Array<
    Record<string, unknown>
  >;
  return rows.map(mapPredictionRow);
}

export function resolvePrediction(
  id: number,
  outcome: 0 | 1,
  resolutionSource: string
): PredictionLedgerEntry | null {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM predictions WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) return null;

  const modelProb = Number(existing.model_probability);
  const brier = computeBrierScore(modelProb, outcome);
  const logLoss = computeLogLoss(modelProb, outcome);
  const resolvedAt = new Date().toISOString();

  // Only updates resolution columns; point-in-time forecast columns remain immutable.
  db.prepare(
    `UPDATE predictions
     SET outcome = ?, resolution_source = ?, resolved_at = ?, brier_score = ?, log_loss = ?
     WHERE id = ? AND outcome IS NULL`
  ).run(outcome, resolutionSource, resolvedAt, brier, logLoss, id);

  const updated = db.prepare('SELECT * FROM predictions WHERE id = ?').get(id) as Record<
    string,
    unknown
  >;
  return mapPredictionRow(updated);
}

function mapPredictionRow(row: Record<string, unknown>): PredictionLedgerEntry {
  return {
    id: Number(row.id),
    marketTicker: String(row.market_ticker),
    title: String(row.title),
    category: String(row.category) as ResearchCategory,
    modelVersion: String(row.model_version),
    forecastTimestamp: String(row.forecast_timestamp),
    horizon: String(row.horizon),
    modelProbability: Number(row.model_probability),
    ciLow: row.ci_low === null || row.ci_low === undefined ? null : Number(row.ci_low),
    ciHigh: row.ci_high === null || row.ci_high === undefined ? null : Number(row.ci_high),
    marketProbability:
      row.market_probability === null || row.market_probability === undefined
        ? null
        : Number(row.market_probability),
    externalConsensus:
      row.external_consensus === null || row.external_consensus === undefined
        ? null
        : Number(row.external_consensus),
    featuresJson: String(row.features_json),
    snapshotRef: String(row.snapshot_ref),
    evidenceSummary: String(row.evidence_summary),
    geminiSynthesis: row.gemini_synthesis ? String(row.gemini_synthesis) : null,
    outcome: row.outcome === null || row.outcome === undefined ? null : Number(row.outcome),
    resolutionSource: row.resolution_source ? String(row.resolution_source) : null,
    resolvedAt: row.resolved_at ? String(row.resolved_at) : null,
    brierScore:
      row.brier_score === null || row.brier_score === undefined ? null : Number(row.brier_score),
    logLoss: row.log_loss === null || row.log_loss === undefined ? null : Number(row.log_loss),
  };
}

export function listWatchlist(): WatchlistItem[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM watchlist ORDER BY id DESC').all() as Array<
    Record<string, unknown>
  >;
  return rows.map((r) => ({
    id: Number(r.id),
    ticker: String(r.ticker),
    venue: String(r.venue),
    title: String(r.title),
    category: String(r.category) as ResearchCategory,
    lastProbability:
      r.last_probability === null || r.last_probability === undefined
        ? null
        : Number(r.last_probability),
    notes: String(r.notes ?? ''),
    createdAt: String(r.created_at),
  }));
}

export function upsertWatchlistItem(item: {
  ticker: string;
  venue: string;
  title: string;
  category: ResearchCategory;
  lastProbability: number | null;
  notes: string;
}): WatchlistItem {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO watchlist (ticker, venue, title, category, last_probability, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(ticker) DO UPDATE SET
       venue = excluded.venue,
       title = excluded.title,
       category = excluded.category,
       last_probability = excluded.last_probability,
       notes = excluded.notes`
  ).run(item.ticker, item.venue, item.title, item.category, item.lastProbability, item.notes, now);
  const row = db.prepare('SELECT * FROM watchlist WHERE ticker = ?').get(item.ticker) as Record<
    string,
    unknown
  >;
  return {
    id: Number(row.id),
    ticker: String(row.ticker),
    venue: String(row.venue),
    title: String(row.title),
    category: String(row.category) as ResearchCategory,
    lastProbability:
      row.last_probability === null || row.last_probability === undefined
        ? null
        : Number(row.last_probability),
    notes: String(row.notes ?? ''),
    createdAt: String(row.created_at),
  };
}

export function deleteWatchlistItem(id: number): boolean {
  const db = getDb();
  const res = db.prepare('DELETE FROM watchlist WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

export function listAlerts(): AlertRule[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM alerts ORDER BY id DESC').all() as Array<
    Record<string, unknown>
  >;
  return rows.map((r) => ({
    id: Number(r.id),
    ticker: String(r.ticker),
    title: String(r.title),
    conditionType: String(r.condition_type) as AlertRule['conditionType'],
    thresholdPct: Number(r.threshold_pct),
    channel: String(r.channel) as AlertRule['channel'],
    active: Number(r.active) === 1,
    lastTriggeredAt: r.last_triggered_at ? String(r.last_triggered_at) : null,
    createdAt: String(r.created_at),
  }));
}

export function insertAlert(rule: {
  ticker: string;
  title: string;
  conditionType: AlertRule['conditionType'];
  thresholdPct: number;
  channel: AlertRule['channel'];
}): AlertRule {
  const db = getDb();
  const now = new Date().toISOString();
  const res = db
    .prepare(
      `INSERT INTO alerts (ticker, title, condition_type, threshold_pct, channel, active, created_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)`
    )
    .run(rule.ticker, rule.title, rule.conditionType, rule.thresholdPct, rule.channel, now);
  const row = db.prepare('SELECT * FROM alerts WHERE id = ?').get(Number(res.lastInsertRowid)) as Record<
    string,
    unknown
  >;
  return {
    id: Number(row.id),
    ticker: String(row.ticker),
    title: String(row.title),
    conditionType: String(row.condition_type) as AlertRule['conditionType'],
    thresholdPct: Number(row.threshold_pct),
    channel: String(row.channel) as AlertRule['channel'],
    active: Number(row.active) === 1,
    lastTriggeredAt: row.last_triggered_at ? String(row.last_triggered_at) : null,
    createdAt: String(row.created_at),
  };
}

export function deleteAlert(id: number): boolean {
  const db = getDb();
  const res = db.prepare('DELETE FROM alerts WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

export function listTradeJournal(): TradeJournalEntry[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM trade_journal ORDER BY id DESC LIMIT 100').all() as Array<
    Record<string, unknown>
  >;
  return rows.map((r) => ({
    id: Number(r.id),
    ticker: String(r.ticker),
    title: String(r.title),
    side: String(r.side) as 'YES' | 'NO',
    contracts: Number(r.contracts),
    entryPriceCents: Number(r.entry_price_cents),
    feeCents: Number(r.fee_cents),
    estimatedProbPct: Number(r.estimated_prob_pct),
    evDollars: Number(r.ev_dollars),
    breakEvenPct: Number(r.break_even_pct),
    maxPayoutDollars: Number(r.max_payout_dollars),
    notes: String(r.notes ?? ''),
    createdAt: String(r.created_at),
  }));
}

export function insertTradeJournal(entry: Omit<TradeJournalEntry, 'id' | 'createdAt'>): TradeJournalEntry {
  const db = getDb();
  const now = new Date().toISOString();
  const res = db
    .prepare(
      `INSERT INTO trade_journal (
        ticker, title, side, contracts, entry_price_cents, fee_cents,
        estimated_prob_pct, ev_dollars, break_even_pct, max_payout_dollars, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      entry.ticker,
      entry.title,
      entry.side,
      entry.contracts,
      entry.entryPriceCents,
      entry.feeCents,
      entry.estimatedProbPct,
      entry.evDollars,
      entry.breakEvenPct,
      entry.maxPayoutDollars,
      entry.notes,
      now
    );
  const row = db
    .prepare('SELECT * FROM trade_journal WHERE id = ?')
    .get(Number(res.lastInsertRowid)) as Record<string, unknown>;
  return {
    id: Number(row.id),
    ticker: String(row.ticker),
    title: String(row.title),
    side: String(row.side) as 'YES' | 'NO',
    contracts: Number(row.contracts),
    entryPriceCents: Number(row.entry_price_cents),
    feeCents: Number(row.fee_cents),
    estimatedProbPct: Number(row.estimated_prob_pct),
    evDollars: Number(row.ev_dollars),
    breakEvenPct: Number(row.break_even_pct),
    maxPayoutDollars: Number(row.max_payout_dollars),
    notes: String(row.notes ?? ''),
    createdAt: String(row.created_at),
  };
}

export function upsertMatchingReview(review: {
  id: string;
  kalshiTicker: string;
  externalVenue: string;
  externalId: string;
  externalTitle: string;
  equivalenceStatus: CrossVenueCandidate['reviewStatus'];
  discrepancyNotes: string | null;
}): { reviewStatus: CrossVenueCandidate['reviewStatus']; discrepancyNotes: string | null; reviewedAt: string } {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO matching_reviews (
      id, kalshi_ticker, external_venue, external_id, external_title, equivalence_status, discrepancy_notes, reviewed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      equivalence_status = excluded.equivalence_status,
      discrepancy_notes = excluded.discrepancy_notes,
      reviewed_at = excluded.reviewed_at`
  ).run(
    review.id,
    review.kalshiTicker,
    review.externalVenue,
    review.externalId,
    review.externalTitle,
    review.equivalenceStatus,
    review.discrepancyNotes,
    now
  );
  return {
    reviewStatus: review.equivalenceStatus,
    discrepancyNotes: review.discrepancyNotes,
    reviewedAt: now,
  };
}

export function getMatchingReviewMap(): Map<
  string,
  { reviewStatus: CrossVenueCandidate['reviewStatus']; discrepancyNotes: string | null; reviewedAt: string }
> {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM matching_reviews').all() as Array<Record<string, unknown>>;
  const map = new Map<
    string,
    { reviewStatus: CrossVenueCandidate['reviewStatus']; discrepancyNotes: string | null; reviewedAt: string }
  >();
  for (const r of rows) {
    map.set(String(r.id), {
      reviewStatus: String(r.equivalence_status) as CrossVenueCandidate['reviewStatus'],
      discrepancyNotes: r.discrepancy_notes ? String(r.discrepancy_notes) : null,
      reviewedAt: String(r.reviewed_at),
    });
  }
  return map;
}

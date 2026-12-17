import type {
  CrossVenueCandidate,
  DataState,
  NormalizedMarket,
  ResearchCategory,
} from '../../src/types.ts';
import { RESEARCH_CATEGORIES } from '../../src/types.ts';

export function mapRawCategory(rawCategory: string | null | undefined, title: string = ''): ResearchCategory {
  const text = `${rawCategory ?? ''} ${title}`.toLowerCase();

  if (/\b(politic|politics|election|elections|president|presidential|senate|house|congress|vote|nominee|governor|democrat|republican|mayor|ballot)\b/.test(text)) {
    return 'Politics and Elections';
  }
  if (/\b(econom|economics|economy|fed|fomc|cpi|inflation|gdp|unemployment|payroll|payrolls|rate cut|treasury|recession|bls|bea|pce)\b/.test(text)) {
    return 'Economics and Federal Reserve';
  }
  if (/\b(crypto|cryptocurrency|bitcoin|btc|ethereum|eth|solana|sol|defi|token|blockchain|stablecoin|binance|coinbase)\b/.test(text)) {
    return 'Cryptocurrency';
  }
  if (/\b(sport|sports|nfl|nba|mlb|nhl|ncaa|ufc|f1|formula 1|tennis|golf|soccer|premier league|champions|playoff|super bowl|world series|grand prix)\b/.test(text)) {
    return 'Sports';
  }
  if (/\b(weather|climate|temperature|hurricane|rain|snow|heat|celsius|fahrenheit|noaa|el nino|tornado|drought)\b/.test(text)) {
    return 'Weather and Climate';
  }
  if (/\b(tech|technology|ai|artificial intelligence|openai|anthropic|google|apple|microsoft|nvidia|spacex|mars|semiconductor|chip|quantum|software)\b/.test(text)) {
    return 'Technology and AI';
  }
  if (/\b(entertain|entertainment|oscar|oscars|grammy|emmy|movie|film|box office|music|album|celebrity|tv|streaming|netflix|billboard)\b/.test(text)) {
    return 'Entertainment and Pop Culture';
  }
  if (/\b(business|financials|financial|stock|sp500|s&p|nasdaq|ipo|merger|acquisition|earnings|revenue|bank|sec|company|ceo|market cap|tesla|amazon)\b/.test(text)) {
    return 'Business and Financial Markets';
  }
  if (/\b(geopolit|geopolitics|war|ukraine|russia|china|taiwan|israel|nato|un|sanction|sanctions|treaty|tariff|tariffs|foreign|global|middle east|world)\b/.test(text)) {
    return 'Global Events and Geopolitics';
  }

  for (const cat of RESEARCH_CATEGORIES) {
    if (rawCategory && rawCategory.toLowerCase() === cat.toLowerCase()) {
      return cat;
    }
  }
  return 'Global Events and Geopolitics';
}

function toNum(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export interface KalshiRawEvent {
  event_ticker?: string;
  title?: string;
  category?: string;
  last_updated_ts?: string;
  markets?: Array<Record<string, unknown>>;
}

export function normalizeKalshiEvents(
  events: KalshiRawEvent[],
  state: DataState,
  retrievedAt: string,
  freshnessSeconds: number | null
): NormalizedMarket[] {
  const results: NormalizedMarket[] = [];
  for (const ev of events) {
    const nested = Array.isArray(ev.markets) ? ev.markets : [];
    for (const m of nested) {
      const ticker = String(m.ticker ?? '');
      if (!ticker) continue;
      // Skip combo/multi-leg MVE parlay wrappers unless single-market
      if (ticker.startsWith('KXMVE')) continue;

      const title = String(m.title ?? ev.title ?? ticker);
      const yesSub = typeof m.yes_sub_title === 'string' && m.yes_sub_title.trim() ? m.yes_sub_title.trim() : null;
      const yesBid = toNum(m.yes_bid_dollars);
      const yesAsk = toNum(m.yes_ask_dollars);
      const lastPrice = toNum(m.last_price_dollars);

      let yesProbability: number | null = null;
      if (yesBid !== null && yesAsk !== null && yesBid >= 0 && yesAsk <= 1 && yesAsk >= yesBid) {
        yesProbability = Number(((yesBid + yesAsk) / 2).toFixed(4));
      } else if (lastPrice !== null && lastPrice >= 0 && lastPrice <= 1) {
        yesProbability = Number(lastPrice.toFixed(4));
      }

      const spreadCents =
        yesBid !== null && yesAsk !== null && yesAsk >= yesBid
          ? Number(((yesAsk - yesBid) * 100).toFixed(2))
          : null;

      results.push({
        id: `kalshi:${ticker}`,
        ticker,
        eventTicker: ev.event_ticker ? String(ev.event_ticker) : null,
        venue: 'Kalshi',
        title,
        subtitle: yesSub,
        category: mapRawCategory(ev.category, title),
        yesProbability,
        yesBid,
        yesAsk,
        spreadCents,
        volumeUsd: toNum(m.volume_fp),
        volume24hUsd: toNum(m.volume_24h_fp),
        openInterestUsd: toNum(m.open_interest_fp),
        closeTime: m.close_time ? String(m.close_time) : null,
        rulesSummary: typeof m.rules_primary === 'string' ? m.rules_primary.trim() : null,
        url: `https://kalshi.com/markets/${encodeURIComponent((ev.event_ticker ?? ticker).toLowerCase())}`,
        provenance: {
          provider: 'Kalshi Public Trade API v2',
          retrievedAt,
          effectiveAt: m.updated_time ? String(m.updated_time) : ev.last_updated_ts ?? retrievedAt,
          freshnessSeconds,
          state,
        },
      });
    }
  }
  return results;
}

export interface PolymarketRawEvent {
  id?: string;
  slug?: string;
  title?: string;
  volume?: number | string;
  endDate?: string;
  updatedAt?: string;
  tags?: Array<{ label?: string; slug?: string }>;
  markets?: Array<Record<string, unknown>>;
}

export function normalizePolymarketEvents(
  events: PolymarketRawEvent[],
  state: DataState,
  retrievedAt: string,
  freshnessSeconds: number | null
): NormalizedMarket[] {
  const results: NormalizedMarket[] = [];
  for (const ev of events) {
    const rawMarkets = Array.isArray(ev.markets) ? ev.markets : [];
    if (rawMarkets.length === 0) continue;

    // Select open sub-markets sorted by volume descending (cap 15 per event so exact candidate matches aren't truncated)
    const activeSubMarkets = rawMarkets
      .filter((m) => m && m.closed !== true)
      .sort((a, b) => (toNum(b.volume) ?? 0) - (toNum(a.volume) ?? 0))
      .slice(0, 15);

    const tagText = Array.isArray(ev.tags) ? ev.tags.map((t) => t.label ?? '').join(' ') : '';
    const baseSlug = String(ev.slug ?? ev.id ?? 'pm-event');

    for (let idx = 0; idx < activeSubMarkets.length; idx++) {
      const m = activeSubMarkets[idx];
      const title = String(m.question ?? ev.title ?? '');
      if (!title) continue;

      let yesProb: number | null = null;
      try {
        const rawOutcomes =
          typeof m.outcomes === 'string'
            ? (JSON.parse(m.outcomes) as string[])
            : Array.isArray(m.outcomes)
              ? (m.outcomes as string[])
              : [];
        const rawPrices =
          typeof m.outcomePrices === 'string'
            ? (JSON.parse(m.outcomePrices) as Array<string | number>)
            : Array.isArray(m.outcomePrices)
              ? (m.outcomePrices as Array<string | number>)
              : [];
        const yesIdx = rawOutcomes.findIndex((o) => String(o).toLowerCase() === 'yes');
        const outIdx = yesIdx >= 0 ? yesIdx : 0;
        const parsed = toNum(rawPrices[outIdx]);
        if (parsed !== null && parsed >= 0 && parsed <= 1) {
          yesProb = Number(parsed.toFixed(4));
        }
      } catch {
        yesProb = null;
      }

      const subSlug = m.slug ? String(m.slug) : `${baseSlug}-${idx}`;
      const marketId = m.id ? String(m.id) : `${ev.id ?? baseSlug}-${idx}`;
      const groupTitle = typeof m.groupItemTitle === 'string' && m.groupItemTitle.trim() ? m.groupItemTitle.trim() : null;
      const subtitle = groupTitle ?? (ev.title && ev.title !== title ? String(ev.title) : null);

      results.push({
        id: `polymarket:${marketId}`,
        ticker: subSlug,
        eventTicker: ev.id ? String(ev.id) : null,
        venue: 'Polymarket',
        title,
        subtitle,
        category: mapRawCategory(tagText, `${ev.title ?? ''} ${title}`),
        yesProbability: yesProb,
        yesBid: null,
        yesAsk: null,
        spreadCents: null,
        volumeUsd: toNum(m.volume ?? ev.volume),
        volume24hUsd: toNum(m.volume24hr),
        openInterestUsd: toNum(m.liquidity),
        closeTime: m.endDate ? String(m.endDate) : ev.endDate ? String(ev.endDate) : null,
        rulesSummary: typeof m.description === 'string' ? m.description.slice(0, 280) : null,
        url: ev.slug ? `https://polymarket.com/event/${encodeURIComponent(String(ev.slug))}` : null,
        provenance: {
          provider: 'Polymarket Gamma API',
          retrievedAt,
          effectiveAt: ev.updatedAt ?? retrievedAt,
          freshnessSeconds,
          state,
          note: 'Crypto-settled external venue; check contract rules and resolution source before comparing.',
        },
      });
    }
  }
  return results;
}

export interface ManifoldRawMarket {
  id?: string;
  slug?: string;
  question?: string;
  probability?: number;
  outcomeType?: string;
  volume?: number;
  volume24Hours?: number;
  totalLiquidity?: number;
  closeTime?: number;
  lastUpdatedTime?: number;
  url?: string;
}

export function normalizeManifoldMarkets(
  markets: ManifoldRawMarket[],
  state: DataState,
  retrievedAt: string,
  freshnessSeconds: number | null
): NormalizedMarket[] {
  const results: NormalizedMarket[] = [];
  for (const m of markets) {
    if (m.outcomeType !== 'BINARY' || !m.question || !m.id) continue;
    const prob = typeof m.probability === 'number' && Number.isFinite(m.probability)
      ? Number(m.probability.toFixed(4))
      : null;

    results.push({
      id: `manifold:${m.id}`,
      ticker: String(m.slug ?? m.id),
      eventTicker: null,
      venue: 'Manifold',
      title: String(m.question),
      subtitle: 'Play-money (Mana) non-cash market',
      category: mapRawCategory('', String(m.question)),
      yesProbability: prob,
      yesBid: null,
      yesAsk: null,
      spreadCents: null,
      volumeUsd: null, // Not USD: Mana play-money
      volume24hUsd: null,
      openInterestUsd: null,
      closeTime: typeof m.closeTime === 'number' ? new Date(m.closeTime).toISOString() : null,
      rulesSummary: 'Manifold play-money market (Mana); not a USD real-money exchange.',
      url: m.url ? String(m.url) : null,
      provenance: {
        provider: 'Manifold Markets Public API',
        retrievedAt,
        effectiveAt: typeof m.lastUpdatedTime === 'number' ? new Date(m.lastUpdatedTime).toISOString() : retrievedAt,
        freshnessSeconds,
        state,
        nonCashMechanics: true,
        note: 'Non-cash Mana mechanics; probability may diverge from fee-bearing USD markets.',
      },
    });
  }
  return results;
}

const STOP_WORDS = new Set([
  'will', 'the', 'be', 'in', 'on', 'at', 'by', 'to', 'of', 'a', 'an', 'for', 'or', 'and', 'is', 'before', 'after', 'than', 'more', 'this', 'that', 'what', 'who',
]);

export function tokenizeTitle(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
  return new Set(tokens);
}

export function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const tok of a) {
    if (b.has(tok)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function buildCrossVenueCandidates(
  kalshiMarkets: NormalizedMarket[],
  externalMarkets: NormalizedMarket[],
  reviewsMap: Map<
    string,
    { reviewStatus: CrossVenueCandidate['reviewStatus']; discrepancyNotes: string | null; reviewedAt: string }
  >,
  maxResults = 20
): CrossVenueCandidate[] {
  const candidates: CrossVenueCandidate[] = [];

  for (const km of kalshiMarkets) {
    const kTokens = tokenizeTitle(`${km.title} ${km.subtitle ?? ''}`);
    const kSubTokens = km.subtitle ? tokenizeTitle(km.subtitle) : null;
    let bestExt: NormalizedMarket | null = null;
    let bestSim = 0;

    for (const em of externalMarkets) {
      if (km.category !== em.category) continue;
      if (km.subtitle && kSubTokens && kSubTokens.size > 0 && em.subtitle) {
        const eSubTokens = tokenizeTitle(em.subtitle);
        if (eSubTokens.size > 0 && jaccardSimilarity(kSubTokens, eSubTokens) === 0) {
          // Different named sub-outcomes on multi-candidate markets (e.g. Candidate A vs Candidate B)
          if (km.subtitle.toLowerCase() !== em.subtitle.toLowerCase()) {
            const eTitleTokens = tokenizeTitle(em.title);
            const subInTitle = [...kSubTokens].some((t) => eTitleTokens.has(t));
            if (!subInTitle) continue;
          }
        }
      }
      const eTokens = tokenizeTitle(`${em.title} ${em.subtitle ?? ''}`);
      const sim = jaccardSimilarity(kTokens, eTokens);
      if (sim > bestSim) {
        bestSim = sim;
        bestExt = em;
      }
    }

    if (bestExt && bestSim >= 0.28) {
      const id = `${km.ticker}__${bestExt.id}`;
      const warnings: string[] = [];

      if (bestExt.provenance.nonCashMechanics) {
        warnings.push('Non-cash venue (Mana play money) — do not treat as equivalent USD liquidity.');
      }
      if (km.closeTime && bestExt.closeTime) {
        const diffDays = Math.abs(Date.parse(km.closeTime) - Date.parse(bestExt.closeTime)) / 86_400_000;
        if (Number.isFinite(diffDays) && diffDays > 2) {
          warnings.push(`Settlement/close dates differ by ${Math.round(diffDays)} days.`);
        }
      }
      if (km.category !== bestExt.category) {
        warnings.push('Category mismatch — verify outcome definition manually.');
      }
      if (bestSim < 0.45) {
        warnings.push('Moderate lexical overlap — confirm identical resolution criteria before comparing prices.');
      }

      const deltaPct =
        km.yesProbability !== null && bestExt.yesProbability !== null
          ? Number(((km.yesProbability - bestExt.yesProbability) * 100).toFixed(2))
          : null;

      const saved = reviewsMap.get(id);
      candidates.push({
        id,
        kalshiMarket: km,
        externalMarket: bestExt,
        similarityScore: Number(bestSim.toFixed(3)),
        probabilityDeltaPct: deltaPct,
        equivalenceWarnings: warnings,
        reviewStatus: saved?.reviewStatus ?? 'UNREVIEWED',
        discrepancyNotes: saved?.discrepancyNotes ?? null,
        reviewedAt: saved?.reviewedAt ?? null,
      });
    }
  }

  return candidates
    .sort((a, b) => b.similarityScore - a.similarityScore)
    .slice(0, maxResults);
}

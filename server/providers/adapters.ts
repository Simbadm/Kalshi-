import type {
  CategoryFeedItem,
  CrossVenueCandidate,
  NormalizedMarket,
  ProviderStatus,
  ResearchCategory,
  SportsOddsEvent,
} from '../../src/types.ts';
import { americanOddsToImpliedProb } from '../math/core.ts';
import { getMatchingReviewMap, saveSnapshot } from '../db.ts';
import { fetchJsonWithCache } from './http.ts';
import { getProviderSecret } from '../settings/secrets.ts';
import {
  buildCrossVenueCandidates,
  normalizeKalshiEvents,
  normalizeManifoldMarkets,
  normalizePolymarketEvents,
  type KalshiRawEvent,
  type ManifoldRawMarket,
  type PolymarketRawEvent,
} from './normalize.ts';

function isDemoMode(): boolean {
  return process.env.DEMO_MODE === 'true';
}

export async function fetchKalshiMarkets(limit = 40): Promise<{
  markets: NormalizedMarket[];
  status: ProviderStatus;
}> {
  const url = 'https://api.elections.kalshi.com/trade-api/v2/events?status=open&with_nested_markets=true&limit=120';
  const res = await fetchJsonWithCache<{ events?: KalshiRawEvent[] }>({
    cacheKey: 'kalshi:events:all',
    url,
    ttlMs: 30_000,
    staleAfterMs: 300_000,
    timeoutMs: 8_000,
    maxBytes: 6_000_000,
    demoMode: isDemoMode(),
  });

  const allMarkets = res.data?.events
    ? normalizeKalshiEvents(res.data.events, res.state, res.retrievedAt, res.freshnessSeconds)
    : [];
  allMarkets.sort((a, b) => (b.volumeUsd ?? 0) - (a.volumeUsd ?? 0));
  const markets = allMarkets.slice(0, Math.min(Math.max(limit, 5), 180));

  if (res.state === 'LIVE' && markets.length > 0) {
    saveSnapshot('kalshi', res.state, { count: markets.length, sample: markets.slice(0, 5) });
  }

  return {
    markets,
    status: {
      id: 'kalshi',
      name: 'Kalshi Public Trade API v2',
      category: 'Prediction Exchange',
      credentialsRequired: false,
      configured: true,
      state: allMarkets.length > 0 ? res.state : res.data ? 'UNAVAILABLE' : res.state,
      lastCheckedAt: res.retrievedAt,
      freshnessSeconds: res.freshnessSeconds,
      termsNote: 'Public read-only market data; verify Kalshi API terms before commercial redistribution.',
      setupEnvVar: null,
      endpointUrl: 'https://api.elections.kalshi.com/trade-api/v2/events',
      errorReason: res.errorReason,
    },
  };
}

export async function fetchPolymarketMarkets(limit = 25): Promise<{
  markets: NormalizedMarket[];
  status: ProviderStatus;
}> {
  const url = 'https://gamma-api.polymarket.com/events?limit=25&active=true&closed=false&order=volume&ascending=false';
  const res = await fetchJsonWithCache<PolymarketRawEvent[]>({
    cacheKey: 'polymarket:events:all',
    url,
    ttlMs: 30_000,
    staleAfterMs: 300_000,
    timeoutMs: 8_000,
    maxBytes: 12_000_000,
    demoMode: isDemoMode(),
  });

  const allMarkets = Array.isArray(res.data)
    ? normalizePolymarketEvents(res.data, res.state, res.retrievedAt, res.freshnessSeconds)
    : [];
  const markets = allMarkets.slice(0, Math.min(Math.max(limit, 5), 250));

  return {
    markets,
    status: {
      id: 'polymarket',
      name: 'Polymarket Gamma API',
      category: 'External Market',
      credentialsRequired: false,
      configured: true,
      state: allMarkets.length > 0 ? res.state : res.data ? 'UNAVAILABLE' : res.state,
      lastCheckedAt: res.retrievedAt,
      freshnessSeconds: res.freshnessSeconds,
      termsNote: 'Public Gamma read-only events; check jurisdictional access and contract settlement differences.',
      setupEnvVar: null,
      endpointUrl: 'https://gamma-api.polymarket.com/events',
      errorReason: res.errorReason,
    },
  };
}

export async function fetchManifoldMarkets(limit = 25): Promise<{
  markets: NormalizedMarket[];
  status: ProviderStatus;
}> {
  const url = 'https://api.manifold.markets/v0/markets?limit=35';
  const res = await fetchJsonWithCache<ManifoldRawMarket[]>({
    cacheKey: 'manifold:markets:all',
    url,
    ttlMs: 45_000,
    staleAfterMs: 300_000,
    demoMode: isDemoMode(),
  });

  const allMarkets = Array.isArray(res.data)
    ? normalizeManifoldMarkets(res.data, res.state, res.retrievedAt, res.freshnessSeconds)
    : [];
  const markets = allMarkets.slice(0, Math.min(Math.max(limit, 5), 60));

  return {
    markets,
    status: {
      id: 'manifold',
      name: 'Manifold Markets API',
      category: 'External Market (Play Money)',
      credentialsRequired: false,
      configured: true,
      state: allMarkets.length > 0 ? res.state : res.data ? 'UNAVAILABLE' : res.state,
      lastCheckedAt: res.retrievedAt,
      freshnessSeconds: res.freshnessSeconds,
      termsNote: 'Play-money Mana mechanics; explicitly labeled non-cash in normalized payloads.',
      setupEnvVar: null,
      endpointUrl: 'https://api.manifold.markets/v0/markets',
      errorReason: res.errorReason,
    },
  };
}

export async function fetchCrossVenueMatches(): Promise<{
  candidates: CrossVenueCandidate[];
  provenance: {
    kalshiState: string;
    polymarketState: string;
    manifoldState: string;
    retrievedAt: string;
  };
}> {
  const [kalshi, poly, manifold] = await Promise.all([
    fetchKalshiMarkets(150),
    fetchPolymarketMarkets(200),
    fetchManifoldMarkets(40),
  ]);

  const reviewsMap = getMatchingReviewMap();
  const candidates = buildCrossVenueCandidates(
    kalshi.markets,
    [...poly.markets, ...manifold.markets],
    reviewsMap,
    25
  );

  return {
    candidates,
    provenance: {
      kalshiState: kalshi.status.state,
      polymarketState: poly.status.state,
      manifoldState: manifold.status.state,
      retrievedAt: new Date().toISOString(),
    },
  };
}

interface OddsApiEventRaw {
  id: string;
  sport_key: string;
  sport_title: string;
  commence_time: string;
  home_team: string;
  away_team: string;
  bookmakers?: Array<{
    key: string;
    markets?: Array<{
      key: string;
      outcomes?: Array<{ name: string; price: number }>;
    }>;
  }>;
}

export async function fetchSportsOdds(): Promise<{
  events: SportsOddsEvent[];
  status: ProviderStatus;
}> {
  const apiKey = getProviderSecret('the-odds-api');
  const nowIso = new Date().toISOString();

  if (!apiKey) {
    return {
      events: [],
      status: {
        id: 'the-odds-api',
        name: 'The Odds API (US Sportsbooks)',
        category: 'Sports Odds',
        credentialsRequired: true,
        configured: false,
        state: 'UNAVAILABLE',
        lastCheckedAt: nowIso,
        freshnessSeconds: null,
        termsNote: 'Requires THE_ODDS_API_KEY server env var and compliance with The Odds API plan quota.',
        setupEnvVar: 'THE_ODDS_API_KEY',
        endpointUrl: 'https://api.the-odds-api.com/v4/sports/upcoming/odds',
        errorReason: 'THE_ODDS_API_KEY is not configured on the server.',
      },
    };
  }

  const url = `https://api.the-odds-api.com/v4/sports/upcoming/odds/?regions=us&markets=h2h&oddsFormat=american&apiKey=${encodeURIComponent(apiKey)}`;
  const res = await fetchJsonWithCache<OddsApiEventRaw[]>({
    cacheKey: 'theoddsapi:upcoming',
    url,
    ttlMs: 60_000,
    staleAfterMs: 600_000,
    demoMode: isDemoMode(),
  });

  const events: SportsOddsEvent[] = [];
  if (Array.isArray(res.data)) {
    for (const ev of res.data.slice(0, 20)) {
      const h2hProbsHome: number[] = [];
      const h2hProbsAway: number[] = [];
      for (const b of ev.bookmakers ?? []) {
        const h2h = b.markets?.find((m) => m.key === 'h2h');
        const homeOut = h2h?.outcomes?.find((o) => o.name === ev.home_team);
        const awayOut = h2h?.outcomes?.find((o) => o.name === ev.away_team);
        if (homeOut && awayOut) {
          const hp = americanOddsToImpliedProb(homeOut.price);
          const ap = americanOddsToImpliedProb(awayOut.price);
          if (hp !== null && ap !== null && hp + ap > 0) {
            // Normalize out overround/vig cleanly
            h2hProbsHome.push(hp / (hp + ap));
            h2hProbsAway.push(ap / (hp + ap));
          }
        }
      }

      const homeAvg =
        h2hProbsHome.length > 0
          ? Number(((h2hProbsHome.reduce((a, b) => a + b, 0) / h2hProbsHome.length) * 100).toFixed(2))
          : null;
      const awayAvg =
        h2hProbsAway.length > 0
          ? Number(((h2hProbsAway.reduce((a, b) => a + b, 0) / h2hProbsAway.length) * 100).toFixed(2))
          : null;

      const commenceMs = Date.parse(ev.commence_time);
      const isStarted = Number.isFinite(commenceMs) && commenceMs <= Date.now();

      events.push({
        id: ev.id,
        sportKey: ev.sport_key,
        sportLabel: ev.sport_title,
        commenceTime: ev.commence_time,
        homeTeam: ev.home_team,
        awayTeam: ev.away_team,
        gameState: isStarted ? 'IN_PROGRESS' : 'SCHEDULED',
        bookmakersCount: ev.bookmakers?.length ?? 0,
        homeImpliedProbPct: homeAvg,
        awayImpliedProbPct: awayAvg,
        provenance: {
          provider: 'The Odds API',
          retrievedAt: res.retrievedAt,
          effectiveAt: res.retrievedAt,
          freshnessSeconds: res.freshnessSeconds,
          state: res.state,
        },
      });
    }
  }

  return {
    events,
    status: {
      id: 'the-odds-api',
      name: 'The Odds API (US Sportsbooks)',
      category: 'Sports Odds',
      credentialsRequired: true,
      configured: true,
      state: res.state,
      lastCheckedAt: res.retrievedAt,
      freshnessSeconds: res.freshnessSeconds,
      termsNote: 'Configured server-side; verify licensed US bookmaker redistribution terms.',
      setupEnvVar: 'THE_ODDS_API_KEY',
      endpointUrl: 'https://api.the-odds-api.com/v4/sports/upcoming/odds',
      errorReason: res.errorReason,
    },
  };
}

export async function fetchCategoryResearchFeeds(
  filterCategory?: ResearchCategory
): Promise<{
  items: CategoryFeedItem[];
  statuses: ProviderStatus[];
}> {
  const nowIso = new Date().toISOString();
  const items: CategoryFeedItem[] = [];
  const statuses: ProviderStatus[] = [];

  // 1. Economics & Federal Reserve: US Treasury Fiscal Data (public zero-key) + FRED (keyed)
  const treasuryRes = await fetchJsonWithCache<{
    data?: Array<{ record_date: string; tot_pub_debt_out_amt: string; debt_held_public_amt: string }>;
  }>({
    cacheKey: 'treasury:debt_to_penny',
    url: 'https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/debt_to_penny?sort=-record_date&page[size]=2',
    ttlMs: 300_000,
    staleAfterMs: 3_600_000,
  });

  const latestDebt = treasuryRes.data?.data?.[0];
  statuses.push({
    id: 'us-treasury',
    name: 'U.S. Treasury Fiscal Data',
    category: 'Economics and Federal Reserve',
    credentialsRequired: false,
    configured: true,
    state: latestDebt ? treasuryRes.state : 'UNAVAILABLE',
    lastCheckedAt: treasuryRes.retrievedAt,
    freshnessSeconds: treasuryRes.freshnessSeconds,
    termsNote: 'Official U.S. government open fiscal data; public domain.',
    setupEnvVar: null,
    endpointUrl: 'https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/debt_to_penny',
    errorReason: treasuryRes.errorReason,
  });

  if (latestDebt) {
    const trillions = Number(latestDebt.tot_pub_debt_out_amt) / 1e12;
    items.push({
      id: 'treasury-debt',
      category: 'Economics and Federal Reserve',
      sourceName: 'U.S. Treasury Fiscal Data',
      title: 'Total Public Debt Outstanding',
      metricValue: Number.isFinite(trillions) ? `$${trillions.toFixed(3)}T` : latestDebt.tot_pub_debt_out_amt,
      metricUnit: 'USD Trillions',
      effectiveAt: latestDebt.record_date,
      retrievedAt: treasuryRes.retrievedAt,
      state: treasuryRes.state,
      url: 'https://fiscaldata.treasury.gov/datasets/debt-to-the-penny/',
      note: 'Official daily Treasury accounting release.',
    });
  }

  const fredKey = getProviderSecret('fred');
  if (fredKey) {
    const fredRes = await fetchJsonWithCache<{
      observations?: Array<{ date: string; value: string }>;
    }>({
      cacheKey: 'fred:fedfunds',
      url: `https://api.stlouisfed.org/fred/series/observations?series_id=FEDFUNDS&sort_order=desc&limit=2&file_type=json&api_key=${encodeURIComponent(fredKey)}`,
      ttlMs: 300_000,
      staleAfterMs: 3_600_000,
    });
    const obs = fredRes.data?.observations?.[0];
    statuses.push({
      id: 'fred',
      name: 'FRED / ALFRED (St. Louis Fed)',
      category: 'Economics and Federal Reserve',
      credentialsRequired: true,
      configured: true,
      state: obs ? fredRes.state : 'UNAVAILABLE',
      lastCheckedAt: fredRes.retrievedAt,
      freshnessSeconds: fredRes.freshnessSeconds,
      termsNote: 'ALFRED vintage dates required for point-in-time macro backtesting.',
      setupEnvVar: 'FRED_API_KEY',
      endpointUrl: 'https://api.stlouisfed.org/fred/series/observations',
      errorReason: fredRes.errorReason,
    });
    if (obs) {
      items.push({
        id: 'fred-fedfunds',
        category: 'Economics and Federal Reserve',
        sourceName: 'FRED (St. Louis Fed)',
        title: 'Effective Federal Funds Rate (FEDFUNDS)',
        metricValue: `${obs.value}%`,
        metricUnit: 'Percent',
        effectiveAt: obs.date,
        retrievedAt: fredRes.retrievedAt,
        state: fredRes.state,
        url: 'https://fred.stlouisfed.org/series/FEDFUNDS',
        note: 'Official Federal Reserve monetary benchmark.',
      });
    }
  } else {
    statuses.push({
      id: 'fred',
      name: 'FRED / ALFRED (St. Louis Fed)',
      category: 'Economics and Federal Reserve',
      credentialsRequired: true,
      configured: false,
      state: 'UNAVAILABLE',
      lastCheckedAt: nowIso,
      freshnessSeconds: null,
      termsNote: 'Requires FRED_API_KEY for CPI, Fed Funds, Payrolls, and ALFRED vintage series.',
      setupEnvVar: 'FRED_API_KEY',
      endpointUrl: 'https://api.stlouisfed.org/fred/series/observations',
      errorReason: 'FRED_API_KEY is not configured.',
    });
    items.push({
      id: 'fred-placeholder',
      category: 'Economics and Federal Reserve',
      sourceName: 'FRED / ALFRED',
      title: 'CPI / Fed Funds / Vintage Macro Series',
      metricValue: 'UNAVAILABLE',
      metricUnit: 'Requires FRED_API_KEY',
      effectiveAt: null,
      retrievedAt: nowIso,
      state: 'UNAVAILABLE',
      url: 'https://fred.stlouisfed.org/',
      note: 'Configure FRED_API_KEY on server to enable live Federal Reserve & ALFRED vintage data.',
    });
  }

  // 2. Cryptocurrency: CoinGecko + DefiLlama
  const cgKey = getProviderSecret('coingecko');
  const cgRes = await fetchJsonWithCache<
    Record<string, { usd?: number; usd_24h_change?: number; last_updated_at?: number }>
  >({
    cacheKey: 'coingecko:btc_eth_sol',
    url: 'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana&vs_currencies=usd&include_24hr_change=true&include_last_updated_at=true',
    ttlMs: 45_000,
    staleAfterMs: 300_000,
    headers: cgKey ? { 'x-cg-demo-api-key': cgKey } : undefined,
  });

  statuses.push({
    id: 'coingecko',
    name: 'CoinGecko Spot Feed',
    category: 'Cryptocurrency',
    credentialsRequired: false,
    configured: true,
    state: cgRes.data?.bitcoin ? cgRes.state : 'UNAVAILABLE',
    lastCheckedAt: cgRes.retrievedAt,
    freshnessSeconds: cgRes.freshnessSeconds,
    termsNote: 'Public tier rate-limited; configure COINGECKO_API_KEY for higher throughput.',
    setupEnvVar: 'COINGECKO_API_KEY',
    endpointUrl: 'https://api.coingecko.com/api/v3/simple/price',
    errorReason: cgRes.errorReason,
  });

  if (cgRes.data?.bitcoin?.usd !== undefined) {
    const btc = cgRes.data.bitcoin;
    const eth = cgRes.data.ethereum;
    items.push({
      id: 'cg-btc',
      category: 'Cryptocurrency',
      sourceName: 'CoinGecko',
      title: 'Bitcoin (BTC/USD) Spot Reference',
      metricValue: `$${btc.usd!.toLocaleString('en-US')}`,
      metricUnit: `${btc.usd_24h_change !== undefined ? btc.usd_24h_change.toFixed(2) : '0.00'}% (24h)`,
      effectiveAt: btc.last_updated_at ? new Date(btc.last_updated_at * 1000).toISOString() : cgRes.retrievedAt,
      retrievedAt: cgRes.retrievedAt,
      state: cgRes.state,
      url: 'https://www.coingecko.com/en/coins/bitcoin',
      note: 'Spot price benchmark; Kalshi crypto contracts settle against CF Benchmarks RTI.',
    });
    if (eth?.usd !== undefined) {
      items.push({
        id: 'cg-eth',
        category: 'Cryptocurrency',
        sourceName: 'CoinGecko',
        title: 'Ethereum (ETH/USD) Spot Reference',
        metricValue: `$${eth.usd.toLocaleString('en-US')}`,
        metricUnit: `${eth.usd_24h_change !== undefined ? eth.usd_24h_change.toFixed(2) : '0.00'}% (24h)`,
        effectiveAt: eth.last_updated_at ? new Date(eth.last_updated_at * 1000).toISOString() : cgRes.retrievedAt,
        retrievedAt: cgRes.retrievedAt,
        state: cgRes.state,
        url: 'https://www.coingecko.com/en/coins/ethereum',
        note: 'Verify exact settlement index before comparing spot vs strike.',
      });
    }
  }

  const llamaRes = await fetchJsonWithCache<Array<{ name: string; tvl: number }>>({
    cacheKey: 'defillama:chains',
    url: 'https://api.llama.fi/v2/chains',
    ttlMs: 120_000,
    staleAfterMs: 600_000,
  });

  statuses.push({
    id: 'defillama',
    name: 'DefiLlama On-Chain TVL',
    category: 'Cryptocurrency',
    credentialsRequired: false,
    configured: true,
    state: Array.isArray(llamaRes.data) ? llamaRes.state : 'UNAVAILABLE',
    lastCheckedAt: llamaRes.retrievedAt,
    freshnessSeconds: llamaRes.freshnessSeconds,
    termsNote: 'Open DeFi TVL benchmark.',
    setupEnvVar: null,
    endpointUrl: 'https://api.llama.fi/v2/chains',
    errorReason: llamaRes.errorReason,
  });

  if (Array.isArray(llamaRes.data) && llamaRes.data.length > 0) {
    const totalTvl = llamaRes.data.reduce((sum, c) => sum + (Number.isFinite(c.tvl) ? c.tvl : 0), 0);
    items.push({
      id: 'llama-tvl',
      category: 'Cryptocurrency',
      sourceName: 'DefiLlama',
      title: 'Aggregate Cross-Chain DeFi TVL',
      metricValue: `$${(totalTvl / 1e9).toFixed(2)}B`,
      metricUnit: 'USD Billions',
      effectiveAt: llamaRes.retrievedAt,
      retrievedAt: llamaRes.retrievedAt,
      state: llamaRes.state,
      url: 'https://defillama.com/chains',
      note: 'On-chain liquidity gauge across tracked smart-contract chains.',
    });
  }

  // 3. Weather and Climate: Open-Meteo (NYC + Chicago Kalshi weather hubs) + NOAA NWS Alerts
  const meteoRes = await fetchJsonWithCache<{
    current?: { time: string; temperature_2m: number };
    daily?: { temperature_2m_max?: number[]; temperature_2m_min?: number[]; time?: string[] };
  }>({
    cacheKey: 'openmeteo:nyc',
    url: 'https://api.open-meteo.com/v1/forecast?latitude=40.7829&longitude=-73.9654&current=temperature_2m&daily=temperature_2m_max,temperature_2m_min&temperature_unit=fahrenheit&timezone=America/New_York',
    ttlMs: 120_000,
    staleAfterMs: 900_000,
  });

  statuses.push({
    id: 'open-meteo',
    name: 'Open-Meteo Weather API',
    category: 'Weather and Climate',
    credentialsRequired: false,
    configured: true,
    state: meteoRes.data?.current ? meteoRes.state : 'UNAVAILABLE',
    lastCheckedAt: meteoRes.retrievedAt,
    freshnessSeconds: meteoRes.freshnessSeconds,
    termsNote: 'CC-BY 4.0 attribution required for non-commercial/research use; check commercial license.',
    setupEnvVar: null,
    endpointUrl: 'https://api.open-meteo.com/v1/forecast',
    errorReason: meteoRes.errorReason,
  });

  if (meteoRes.data?.current) {
    const hi = meteoRes.data.daily?.temperature_2m_max?.[0];
    items.push({
      id: 'meteo-nyc',
      category: 'Weather and Climate',
      sourceName: 'Open-Meteo (Central Park NYC)',
      title: 'NYC Daily High Forecast & Current Temp',
      metricValue: `${meteoRes.data.current.temperature_2m}°F`,
      metricUnit: hi !== undefined ? `Forecast High: ${hi}°F` : 'Fahrenheit',
      effectiveAt: meteoRes.data.current.time,
      retrievedAt: meteoRes.retrievedAt,
      state: meteoRes.state,
      url: 'https://open-meteo.com/',
      note: 'Kalshi NYC temperature contracts settle on official NWS Daily Climate Report (CLI) station readings.',
    });
  }

  const nwsRes = await fetchJsonWithCache<{
    features?: Array<{ properties?: { event?: string; severity?: string; areaDesc?: string; sent?: string } }>;
  }>({
    cacheKey: 'nws:alerts',
    url: 'https://api.weather.gov/alerts/active?status=actual',
    ttlMs: 120_000,
    staleAfterMs: 600_000,
  });

  statuses.push({
    id: 'noaa-nws',
    name: 'NOAA / National Weather Service',
    category: 'Weather and Climate',
    credentialsRequired: false,
    configured: true,
    state: Array.isArray(nwsRes.data?.features) ? nwsRes.state : 'UNAVAILABLE',
    lastCheckedAt: nwsRes.retrievedAt,
    freshnessSeconds: nwsRes.freshnessSeconds,
    termsNote: 'Official U.S. government weather authority; requires User-Agent identification.',
    setupEnvVar: null,
    endpointUrl: 'https://api.weather.gov/alerts/active',
    errorReason: nwsRes.errorReason,
  });

  if (Array.isArray(nwsRes.data?.features)) {
    const first = nwsRes.data.features[0]?.properties;
    items.push({
      id: 'nws-active',
      category: 'Weather and Climate',
      sourceName: 'NOAA / NWS',
      title: 'Active U.S. Official Weather Advisories',
      metricValue: `${nwsRes.data.features.length} active`,
      metricUnit: first?.event ? `Latest: ${first.event}` : 'Official NWS alerts',
      effectiveAt: first?.sent ?? nwsRes.retrievedAt,
      retrievedAt: nwsRes.retrievedAt,
      state: nwsRes.state,
      url: 'https://www.weather.gov/',
      note: 'Primary settlement authority for U.S. weather & climate event contracts.',
    });
  }

  // 4. Remaining categories: provide honest, non-fabricated official feed status cards (UNAVAILABLE when specialized feeds aren't connected)
  const gatedFeeds: Array<{
    id: string;
    category: ResearchCategory;
    sourceName: string;
    title: string;
    note: string;
    url: string;
  }> = [
    {
      id: 'elections-fec',
      category: 'Politics and Elections',
      sourceName: 'Official Election Authorities / FEC',
      title: 'Certified Election & Campaign Filing Feed',
      note: 'Requires dedicated FEC API key or certified AP/Edison election feed for automated polling/result ingestion.',
      url: 'https://api.open.fec.gov/',
    },
    {
      id: 'sec-edgar',
      category: 'Business and Financial Markets',
      sourceName: 'SEC EDGAR Company Facts',
      title: 'Corporate Filings & Earnings Releases',
      note: 'Extension adapter ready; configure SEC-compliant contact User-Agent and target CIK watchlist.',
      url: 'https://www.sec.gov/edgar/sec-api-documentation',
    },
    {
      id: 'tech-ai-benchmark',
      category: 'Technology and AI',
      sourceName: 'Primary Lab & Patent Registries',
      title: 'Model Release & Benchmark Verification Feed',
      note: 'No automated third-party benchmark scraper enabled; supply explicit verified release evidence in Hybrid Engine.',
      url: 'https://kalshi.com',
    },
    {
      id: 'entertainment-boxoffice',
      category: 'Entertainment and Pop Culture',
      sourceName: 'Licensed Box Office / Awards Feed',
      title: 'Weekend Gross & Academy/Billboard Feeds',
      note: 'Requires licensed entertainment data provider; never fabricate box office or chart figures.',
      url: 'https://kalshi.com',
    },
    {
      id: 'geopolitics-gdelt',
      category: 'Global Events and Geopolitics',
      sourceName: 'GDELT Event Stream',
      title: 'Global Event & Diplomatic Signal Monitor',
      note: 'GDELT endpoint subject to upstream rate/timeout limits; use official primary communiques for settlement verification.',
      url: 'https://www.gdeltproject.org/',
    },
  ];

  for (const gf of gatedFeeds) {
    items.push({
      id: gf.id,
      category: gf.category,
      sourceName: gf.sourceName,
      title: gf.title,
      metricValue: 'UNAVAILABLE',
      metricUnit: 'Gated / Unconfigured',
      effectiveAt: null,
      retrievedAt: nowIso,
      state: 'UNAVAILABLE',
      url: gf.url,
      note: gf.note,
    });
  }

  const filteredItems = filterCategory
    ? items.filter((item) => item.category === filterCategory)
    : items;

  return { items: filteredItems, statuses };
}

export async function getAllProviderStatuses(): Promise<ProviderStatus[]> {
  const [kalshi, poly, manifold, sports, feeds] = await Promise.all([
    fetchKalshiMarkets(10),
    fetchPolymarketMarkets(10),
    fetchManifoldMarkets(10),
    fetchSportsOdds(),
    fetchCategoryResearchFeeds(),
  ]);

  const nowIso = new Date().toISOString();
  const geminiConfigured = Boolean(getProviderSecret('gemini'));
  const sportsDataConfigured = Boolean(getProviderSecret('sportsdataio'));
  const sportradarConfigured = Boolean(getProviderSecret('sportradar'));

  const extra: ProviderStatus[] = [
    {
      id: 'gemini',
      name: 'Gemini Qualitative Analyst',
      category: 'AI Evidence Synthesis',
      credentialsRequired: true,
      configured: geminiConfigured,
      state: geminiConfigured ? 'LIVE' : 'UNAVAILABLE',
      lastCheckedAt: nowIso,
      freshnessSeconds: geminiConfigured ? 0 : null,
      termsNote: 'Qualitative synthesis only; never acts as sole numeric probability calculator.',
      setupEnvVar: 'GEMINI_API_KEY',
      endpointUrl: 'https://generativelanguage.googleapis.com',
      errorReason: geminiConfigured ? null : 'GEMINI_API_KEY is not configured in server environment.',
    },
    {
      id: 'sportsdataio',
      name: 'SportsDataIO (Lineups/Injuries/Stats)',
      category: 'Licensed Sports Data',
      credentialsRequired: true,
      configured: sportsDataConfigured,
      state: sportsDataConfigured ? 'CACHED' : 'UNAVAILABLE',
      lastCheckedAt: nowIso,
      freshnessSeconds: null,
      termsNote: 'Commercial license required before enabling player props, injury reports, and deep sports models.',
      setupEnvVar: 'SPORTSDATAIO_API_KEY',
      endpointUrl: 'https://api.sportsdata.io',
      errorReason: sportsDataConfigured ? null : 'SPORTSDATAIO_API_KEY not configured.',
    },
    {
      id: 'sportradar',
      name: 'Sportradar (Play-by-Play Live)',
      category: 'Licensed Sports Data',
      credentialsRequired: true,
      configured: sportradarConfigured,
      state: sportradarConfigured ? 'CACHED' : 'UNAVAILABLE',
      lastCheckedAt: nowIso,
      freshnessSeconds: null,
      termsNote: 'Enterprise license required for real-time play-by-play and live win-probability models.',
      setupEnvVar: 'SPORTRADAR_API_KEY',
      endpointUrl: 'https://api.sportradar.com',
      errorReason: sportradarConfigured ? null : 'SPORTRADAR_API_KEY not configured.',
    },
  ];

  return [
    kalshi.status,
    poly.status,
    manifold.status,
    sports.status,
    ...feeds.statuses,
    ...extra,
  ];
}

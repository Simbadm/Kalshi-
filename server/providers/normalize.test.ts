import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCrossVenueCandidates,
  mapRawCategory,
  normalizeKalshiEvents,
  normalizeManifoldMarkets,
  normalizePolymarketEvents,
} from './normalize.ts';

test('mapRawCategory classifies all 9 canonical categories accurately', () => {
  assert.equal(mapRawCategory('Elections', 'Who wins the 2028 Presidential Election?'), 'Politics and Elections');
  assert.equal(mapRawCategory('Macro', 'Will FOMC cut rates in December?'), 'Economics and Federal Reserve');
  assert.equal(mapRawCategory('', 'Will Bitcoin reach $150k before year end?'), 'Cryptocurrency');
  assert.equal(mapRawCategory('Sports', 'NBA Finals Winner'), 'Sports');
  assert.equal(mapRawCategory('Climate', 'NYC high temperature above 75F'), 'Weather and Climate');
  assert.equal(mapRawCategory('Science and Technology', 'OpenAI releases GPT-6'), 'Technology and AI');
  assert.equal(mapRawCategory('Entertainment', 'Best Picture Oscar winner'), 'Entertainment and Pop Culture');
  assert.equal(mapRawCategory('Financials', 'Tesla Q4 earnings beat consensus'), 'Business and Financial Markets');
  assert.equal(mapRawCategory('World', 'NATO defense spending treaty ratified'), 'Global Events and Geopolitics');
});

test('normalizeKalshiEvents parses _dollars fields and skips KXMVE combo wrappers', () => {
  const markets = normalizeKalshiEvents(
    [
      {
        event_ticker: 'KXCPI-26DEC',
        category: 'Economics',
        markets: [
          {
            ticker: 'KXMVE-PARLAY-1',
            title: 'Combo Parlay',
            yes_bid_dollars: '0.50',
            yes_ask_dollars: '0.52',
          },
          {
            ticker: 'KXCPI-26DEC-T3.0',
            title: 'Will December CPI YoY exceed 3.0%?',
            yes_sub_title: 'Above 3.0%',
            yes_bid_dollars: '0.40',
            yes_ask_dollars: '0.44',
            volume_fp: '12500.5',
            open_interest_fp: '4300',
            rules_primary: 'Resolves Yes per BLS CPI release.',
          },
        ],
      },
    ],
    'LIVE',
    '2026-11-19T00:00:00Z',
    0
  );

  assert.equal(markets.length, 1);
  assert.equal(markets[0].ticker, 'KXCPI-26DEC-T3.0');
  assert.equal(markets[0].yesProbability, 0.42);
  assert.equal(markets[0].spreadCents, 4);
  assert.equal(markets[0].category, 'Economics and Federal Reserve');
  assert.equal(markets[0].provenance.state, 'LIVE');
});

test('normalizePolymarketEvents and normalizeManifoldMarkets attach explicit provenance and non-cash flags', () => {
  const poly = normalizePolymarketEvents(
    [
      {
        id: 'pm-1',
        slug: 'fed-cut-december',
        title: 'Fed cut in December?',
        volume: 500000,
        tags: [{ label: 'Economics' }],
        markets: [
          {
            question: 'Will the Fed cut rates in December?',
            outcomes: '["Yes", "No"]',
            outcomePrices: '["0.62", "0.38"]',
          },
        ],
      },
    ],
    'LIVE',
    '2026-11-19T00:00:00Z',
    0
  );

  assert.equal(poly.length, 1);
  assert.equal(poly[0].yesProbability, 0.62);
  assert.equal(poly[0].venue, 'Polymarket');

  const manifold = normalizeManifoldMarkets(
    [
      {
        id: 'mf-1',
        slug: 'fed-cut-dec',
        question: 'Will the Fed cut rates in December?',
        outcomeType: 'BINARY',
        probability: 0.68,
      },
    ],
    'CACHED',
    '2026-11-19T00:00:00Z',
    12
  );

  assert.equal(manifold.length, 1);
  assert.equal(manifold[0].provenance.nonCashMechanics, true);
  assert.equal(manifold[0].volumeUsd, null);
});

test('buildCrossVenueCandidates pairs matching titles and attaches non-cash / date warnings', () => {
  const kalshi = normalizeKalshiEvents(
    [
      {
        event_ticker: 'KXFED-26DEC',
        category: 'Economics',
        markets: [
          {
            ticker: 'KXFED-26DEC-CUT',
            title: 'Will the Fed cut rates in December 2026?',
            yes_bid_dollars: '0.58',
            yes_ask_dollars: '0.60',
            close_time: '2026-12-18T19:00:00Z',
          },
        ],
      },
    ],
    'LIVE',
    '2026-11-19T00:00:00Z',
    0
  );

  const manifold = normalizeManifoldMarkets(
    [
      {
        id: 'mf-fed',
        slug: 'fed-cut-dec-2026',
        question: 'Will the Fed cut rates in December 2026?',
        outcomeType: 'BINARY',
        probability: 0.65,
        closeTime: Date.parse('2026-12-30T19:00:00Z'),
      },
    ],
    'LIVE',
    '2026-11-19T00:00:00Z',
    0
  );

  const candidates = buildCrossVenueCandidates(kalshi, manifold, new Map(), 10);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].probabilityDeltaPct, -6);
  assert.ok(candidates[0].equivalenceWarnings.some((w) => w.includes('Non-cash')));
  assert.ok(candidates[0].equivalenceWarnings.some((w) => w.includes('differ by')));
});

test('normalizePolymarketEvents extracts multiple active sub-markets ordered by volume and skips closed ones', () => {
  const poly = normalizePolymarketEvents(
    [
      {
        id: 'pm-multi',
        slug: 'israel-pm-next',
        title: 'Next Prime Minister of Israel',
        tags: [{ label: 'Politics' }],
        markets: [
          {
            id: 'sub-closed',
            question: 'Will Retired Candidate win?',
            outcomes: '["Yes", "No"]',
            outcomePrices: '["0.01", "0.99"]',
            volume: 999999,
            closed: true,
          },
          {
            id: 'sub-a',
            question: 'Will Naftali Bennett be the next Prime Minister of Israel?',
            groupItemTitle: 'Naftali Bennett',
            outcomes: '["Yes", "No"]',
            outcomePrices: '["0.38", "0.62"]',
            volume: 250000,
            closed: false,
          },
          {
            id: 'sub-b',
            question: 'Will Gadi Eisenkot be the next Prime Minister of Israel?',
            groupItemTitle: 'Gadi Eisenkot',
            outcomes: '["Yes", "No"]',
            outcomePrices: '["0.14", "0.86"]',
            volume: 120000,
            closed: false,
          },
        ],
      },
    ],
    'LIVE',
    '2026-11-19T00:00:00Z',
    0
  );

  assert.equal(poly.length, 2);
  assert.equal(poly[0].id, 'polymarket:sub-a');
  assert.equal(poly[0].subtitle, 'Naftali Bennett');
  assert.equal(poly[0].yesProbability, 0.38);
  assert.equal(poly[1].id, 'polymarket:sub-b');
  assert.equal(poly[1].yesProbability, 0.14);
});

test('buildCrossVenueCandidates rejects cross-category and conflicting-candidate false positives', () => {
  const kalshi = normalizeKalshiEvents(
    [
      {
        event_ticker: 'KXISRAEL',
        category: 'Politics',
        markets: [
          {
            ticker: 'KXISRAEL-BENNETT',
            title: 'Will Naftali Bennett be the next Prime Minister of Israel?',
            yes_sub_title: 'Naftali Bennett',
            yes_bid_dollars: '0.07',
            yes_ask_dollars: '0.08',
          },
        ],
      },
      {
        event_ticker: 'KXMAYORLA',
        category: 'Politics',
        markets: [
          {
            ticker: 'KXMAYORLA-30',
            title: 'Who will win the 2030 Los Angeles Mayoral Election?',
            yes_bid_dollars: '0.41',
            yes_ask_dollars: '0.42',
          },
        ],
      },
    ],
    'LIVE',
    '2026-11-19T00:00:00Z',
    0
  );

  const external = normalizePolymarketEvents(
    [
      {
        id: 'pm-israel',
        slug: 'israel-pm',
        title: 'Next Prime Minister of Israel',
        tags: [{ label: 'Politics' }],
        markets: [
          {
            id: 'pm-netanyahu',
            question: 'Will Benjamin Netanyahu be the next Prime Minister of Israel?',
            groupItemTitle: 'Benjamin Netanyahu',
            outcomes: '["Yes", "No"]',
            outcomePrices: '["0.23", "0.77"]',
            volume: 500000,
          },
        ],
      },
      {
        id: 'pm-nfl',
        slug: 'la-chargers',
        title: 'Pro Football 2027 Champion',
        tags: [{ label: 'Sports' }],
        markets: [
          {
            id: 'pm-chargers',
            question: 'Will the Los Angeles Chargers win the 2027 NFL league championship?',
            outcomes: '["Yes", "No"]',
            outcomePrices: '["0.01", "0.99"]',
            volume: 500000,
          },
        ],
      },
    ],
    'LIVE',
    '2026-11-19T00:00:00Z',
    0
  );

  const candidates = buildCrossVenueCandidates(kalshi, external, new Map(), 10);
  assert.equal(candidates.length, 0);
});



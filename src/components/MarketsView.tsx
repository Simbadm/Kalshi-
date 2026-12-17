import React, { useEffect, useState } from 'react';
import { BookmarkPlus, CheckCircle2, ExternalLink, Search } from 'lucide-react';
import type {
  CrossVenueCandidate,
  NormalizedMarket,
  ResearchCategory,
} from '../types';
import { RESEARCH_CATEGORIES } from '../types';
import { DataStateTag } from './DataStateTag';

interface MarketsViewProps {
  markets: NormalizedMarket[];
  loading: boolean;
  onAddToWatchlist: (market: NormalizedMarket) => Promise<void>;
  onSelectForPredict: (market: NormalizedMarket) => void;
  onSelectForTrade: (market: NormalizedMarket) => void;
}

export const MarketsView: React.FC<MarketsViewProps> = ({
  markets,
  loading,
  onAddToWatchlist,
  onSelectForPredict,
  onSelectForTrade,
}) => {
  const [subTab, setSubTab] = useState<'directory' | 'cross-venue'>('directory');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'ALL' | ResearchCategory>('ALL');
  const [venue, setVenue] = useState<'ALL' | 'Kalshi' | 'Polymarket' | 'Manifold'>('ALL');

  const [candidates, setCandidates] = useState<CrossVenueCandidate[]>([]);
  const [crossLoading, setCrossLoading] = useState(false);
  const [crossError, setCrossError] = useState<string | null>(null);
  const [reviewSavingId, setReviewSavingId] = useState<string | null>(null);

  const loadCrossVenue = async () => {
    setCrossLoading(true);
    setCrossError(null);
    try {
      const res = await fetch('/api/cross-venue');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { candidates: CrossVenueCandidate[] };
      setCandidates(json.candidates ?? []);
    } catch (err) {
      setCrossError(err instanceof Error ? err.message : 'Failed to load cross-venue matches');
    } finally {
      setCrossLoading(false);
    }
  };

  useEffect(() => {
    if (subTab === 'cross-venue' && candidates.length === 0) {
      void loadCrossVenue();
    }
  }, [subTab]);

  const handleReviewStatus = async (
    candidate: CrossVenueCandidate,
    status: CrossVenueCandidate['reviewStatus']
  ) => {
    setReviewSavingId(candidate.id);
    try {
      const res = await fetch('/api/cross-venue/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: candidate.id,
          kalshiTicker: candidate.kalshiMarket.ticker,
          externalVenue: candidate.externalMarket.venue,
          externalId: candidate.externalMarket.id,
          externalTitle: candidate.externalMarket.title,
          equivalenceStatus: status,
          discrepancyNotes: candidate.equivalenceWarnings.join(' | ') || null,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const updated = (await res.json()) as {
        reviewStatus: CrossVenueCandidate['reviewStatus'];
        reviewedAt: string;
      };
      setCandidates((prev) =>
        prev.map((c) =>
          c.id === candidate.id
            ? { ...c, reviewStatus: updated.reviewStatus, reviewedAt: updated.reviewedAt }
            : c
        )
      );
    } finally {
      setReviewSavingId(null);
    }
  };

  const filtered = markets.filter((m) => {
    if (category !== 'ALL' && m.category !== category) return false;
    if (venue !== 'ALL' && m.venue !== venue) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        m.title.toLowerCase().includes(q) ||
        m.ticker.toLowerCase().includes(q) ||
        (m.subtitle ?? '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-5">
      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-[#25334a] bg-[#0d1524] p-1">
          <button
            type="button"
            onClick={() => setSubTab('directory')}
            className={`min-h-[38px] rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'directory'
                ? 'bg-[#1d2d4a] text-[#eef3fc]'
                : 'text-[#8b99b1] hover:text-white'
            }`}
          >
            Market Directory ({filtered.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('cross-venue')}
            className={`min-h-[38px] rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'cross-venue'
                ? 'bg-[#1d2d4a] text-[#eef3fc]'
                : 'text-[#8b99b1] hover:text-white'
            }`}
          >
            Cross-Venue Matching &amp; Equivalence
          </button>
        </div>
      </div>

      {subTab === 'directory' ? (
        <>
          {/* Filter Controls */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <label className="relative md:col-span-5">
              <span className="sr-only">Search markets</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#73839c]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search contract title, ticker, or event..."
                className="min-h-[44px] w-full rounded-lg border border-[#25334a] bg-[#0d1524] pl-9 pr-3 text-xs text-[#e8edf8] placeholder-[#687891]"
              />
            </label>

            <label className="md:col-span-4">
              <span className="sr-only">Filter by category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as 'ALL' | ResearchCategory)}
                className="min-h-[44px] w-full rounded-lg border border-[#25334a] bg-[#0d1524] px-3 text-xs text-[#e8edf8]"
              >
                <option value="ALL">All 9 Categories</option>
                {RESEARCH_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="md:col-span-3">
              <span className="sr-only">Filter by venue</span>
              <select
                value={venue}
                onChange={(e) =>
                  setVenue(e.target.value as 'ALL' | 'Kalshi' | 'Polymarket' | 'Manifold')
                }
                className="min-h-[44px] w-full rounded-lg border border-[#25334a] bg-[#0d1524] px-3 text-xs text-[#e8edf8]"
              >
                <option value="ALL">All Venues</option>
                <option value="Kalshi">Kalshi (USD Regulated)</option>
                <option value="Polymarket">Polymarket (External)</option>
                <option value="Manifold">Manifold (Play-Money Mana)</option>
              </select>
            </label>
          </div>

          {/* Market List */}
          <section className="rounded-xl border border-[#233047] bg-[#111a2a] p-4 sm:p-5">
            {filtered.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#8b99b1]">
                {loading
                  ? 'Fetching normalized contracts from Kalshi, Polymarket, and Manifold...'
                  : 'No matching contracts found for the active filters.'}
              </div>
            ) : (
              <div className="divide-y divide-[#1e2a40]">
                {filtered.map((m) => (
                  <article
                    key={m.id}
                    className="flex flex-col gap-3 py-4 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#8392ab]">
                        <span className="font-mono font-medium text-[#79a4ff]">{m.venue}</span>
                        <span aria-hidden="true">·</span>
                        <span>{m.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{m.ticker}</span>
                        {m.provenance.nonCashMechanics && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-[#fbbf24]">Play-Money Mana</span>
                          </>
                        )}
                      </div>
                      <h4 className="text-sm font-medium text-[#e8edf8]">{m.title}</h4>
                      {m.rulesSummary && (
                        <p className="line-clamp-1 text-xs text-[#7c8ba3]">{m.rulesSummary}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-3 pt-0.5 font-mono text-[10px] text-[#73839c] tabular-nums">
                        <span>
                          Bid/Ask:{' '}
                          {m.yesBid !== null && m.yesAsk !== null
                            ? `${Math.round(m.yesBid * 100)}c / ${Math.round(m.yesAsk * 100)}c`
                            : 'N/A'}
                        </span>
                        <span>·</span>
                        <span>
                          Spread: {m.spreadCents !== null ? `${m.spreadCents}c` : 'N/A'}
                        </span>
                        <span>·</span>
                        <span>
                          Vol:{' '}
                          {m.volumeUsd !== null
                            ? `$${Math.round(m.volumeUsd).toLocaleString('en-US')}`
                            : 'N/A'}
                        </span>
                        <span>·</span>
                        <span>Retrieved: {new Date(m.provenance.retrievedAt).toLocaleTimeString()}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <DataStateTag state={m.provenance.state} detail={m.provenance.provider} />
                      <div className="min-w-[64px] text-right font-mono text-base font-semibold text-[#eef3fc] tabular-nums">
                        {m.yesProbability !== null ? `${(m.yesProbability * 100).toFixed(1)}%` : 'N/A'}
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectForPredict(m)}
                        className="min-h-[40px] rounded-lg border border-[#324a72] bg-[#17263f] px-3 py-1.5 text-xs font-medium text-[#c5d9fb] hover:bg-[#1f3252] whitespace-nowrap shrink-0"
                      >
                        Forecast
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectForTrade(m)}
                        className="min-h-[40px] rounded-lg border border-[#2d3e5c] bg-[#0e1726] px-3 py-1.5 text-xs font-medium text-[#b5c3db] hover:text-white whitespace-nowrap shrink-0"
                      >
                        Analyze EV
                      </button>
                      <button
                        type="button"
                        aria-label={`Save ${m.ticker} to watchlist`}
                        onClick={() => void onAddToWatchlist(m)}
                        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#2b3a54] bg-[#0d1524] text-[#9eb0cc] hover:text-[#79a4ff]"
                      >
                        <BookmarkPlus className="h-4 w-4" />
                      </button>
                      {m.url && (
                        <a
                          href={m.url}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`Open ${m.ticker} on ${m.venue}`}
                          className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#2b3a54] bg-[#0d1524] text-[#9eb0cc] hover:text-white"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      ) : (
        <section className="space-y-4 rounded-xl border border-[#233047] bg-[#111a2a] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#e8edf8]">
                Cross-Venue Equivalence Review (Kalshi vs Polymarket &amp; Manifold)
              </h3>
              <p className="mt-1 text-xs text-[#8b99b1]">
                Never compare non-equivalent contracts blindly. Verify settlement rules, dates, and cash vs Mana mechanics before treating spreads as signal.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadCrossVenue()}
              disabled={crossLoading}
              className="min-h-[40px] rounded-lg border border-[#314464] bg-[#17263f] px-3.5 py-1.5 text-xs font-medium text-[#c5d9fb] whitespace-nowrap shrink-0"
            >
              {crossLoading ? 'Matching...' : 'Re-run Matching'}
            </button>
          </div>

          {crossError && (
            <div className="rounded-lg border border-[#5b2936] bg-[#271219] p-3 text-xs text-[#fda4af]">
              {crossError}
            </div>
          )}

          {candidates.length === 0 && !crossLoading ? (
            <div className="rounded-lg border border-[#212e45] bg-[#0d1524] p-6 text-center text-xs text-[#8b99b1]">
              No high-confidence cross-venue contract overlaps detected in the current batch.
            </div>
          ) : (
            <div className="space-y-3">
              {candidates.map((c) => (
                <article
                  key={c.id}
                  className="rounded-lg border border-[#233149] bg-[#0d1524] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 font-mono text-[#8b99b1]">
                      <span>Similarity: {(c.similarityScore * 100).toFixed(0)}%</span>
                      <span aria-hidden="true">·</span>
                      <span>Review: {c.reviewStatus}</span>
                    </div>
                    <div className="font-mono text-xs font-semibold text-[#79a4ff] tabular-nums">
                      Delta:{' '}
                      {c.probabilityDeltaPct !== null
                        ? `${c.probabilityDeltaPct > 0 ? '+' : ''}${c.probabilityDeltaPct} pp`
                        : 'N/A'}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div className="rounded border border-[#1f2c42] bg-[#111a2a] p-3">
                      <div className="flex items-center justify-between text-[11px] text-[#79a4ff]">
                        <span className="font-mono">Kalshi · {c.kalshiMarket.ticker}</span>
                        <span className="font-mono text-sm font-semibold text-[#eef3fc] tabular-nums">
                          {c.kalshiMarket.yesProbability !== null
                            ? `${(c.kalshiMarket.yesProbability * 100).toFixed(1)}%`
                            : 'N/A'}
                        </span>
                      </div>
                      <div className="mt-1 text-xs font-medium text-[#e2eaf7]">
                        {c.kalshiMarket.title}
                      </div>
                    </div>

                    <div className="rounded border border-[#1f2c42] bg-[#111a2a] p-3">
                      <div className="flex items-center justify-between text-[11px] text-[#a78bfa]">
                        <span className="font-mono">
                          {c.externalMarket.venue} · {c.externalMarket.ticker}
                        </span>
                        <span className="font-mono text-sm font-semibold text-[#eef3fc] tabular-nums">
                          {c.externalMarket.yesProbability !== null
                            ? `${(c.externalMarket.yesProbability * 100).toFixed(1)}%`
                            : 'N/A'}
                        </span>
                      </div>
                      <div className="mt-1 text-xs font-medium text-[#e2eaf7]">
                        {c.externalMarket.title}
                      </div>
                    </div>
                  </div>

                  {c.equivalenceWarnings.length > 0 && (
                    <ul className="space-y-1 text-[11px] text-[#fbbf24]">
                      {c.equivalenceWarnings.map((w, idx) => (
                        <li key={idx}>Warning: {w}</li>
                      ))}
                    </ul>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {(['EQUIVALENT', 'PARTIAL_OVERLAP', 'NON_EQUIVALENT'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={reviewSavingId === c.id}
                        onClick={() => void handleReviewStatus(c, st)}
                        className={`inline-flex min-h-[36px] items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 ${
                          c.reviewStatus === st
                            ? 'border-[#3d6399] bg-[#1b3154] text-white'
                            : 'border-[#27364f] bg-[#121c2e] text-[#9fb0c9] hover:text-white'
                        }`}
                      >
                        {c.reviewStatus === st && <CheckCircle2 className="h-3.5 w-3.5" />}
                        <span>{st.replace('_', ' ')}</span>
                      </button>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};

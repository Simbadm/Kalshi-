import React from 'react';
import { ArrowRight, RefreshCw, ShieldCheck } from 'lucide-react';
import type {
  NormalizedMarket,
  PerformanceReport,
  ProviderStatus,
} from '../types';
import { RESEARCH_CATEGORIES } from '../types';
import { DataStateTag } from './DataStateTag';

interface OverviewViewProps {
  markets: NormalizedMarket[];
  providers: ProviderStatus[];
  performance: PerformanceReport | null;
  watchlistCount: number;
  loading: boolean;
  onNavigate: (tab: 'markets' | 'predict' | 'sports' | 'feeds' | 'performance' | 'trade') => void;
  onSelectMarketForPredict: (market: NormalizedMarket) => void;
  onRefresh: () => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  markets,
  providers,
  performance,
  watchlistCount,
  loading,
  onNavigate,
  onSelectMarketForPredict,
  onRefresh,
}) => {
  const liveProvidersCount = providers.filter((p) => p.state === 'LIVE' || p.state === 'CACHED').length;
  const kalshiStatus = providers.find((p) => p.id === 'kalshi');

  return (
    <div className="space-y-6">
      {/* Primary Hero Panel */}
      <section className="rounded-xl border border-[#25334a] bg-gradient-to-br from-[#132038] via-[#11192c] to-[#1a1834] p-6 lg:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#8b99b1]">
              <span className="font-mono text-[#79a4ff]">Independent Companion Research Terminal</span>
              <span aria-hidden="true">·</span>
              <span>Manual Analysis Only</span>
              <span aria-hidden="true">·</span>
              <span>Not Affiliated with Kalshi</span>
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-[#edf2fc] lg:text-3xl text-balance">
              Hybrid Quantitative Forecasting &amp; Cross-Venue Evidence Engine
            </h2>
            <p className="text-sm leading-relaxed text-[#9fb0c9]">
              Compare live Kalshi contracts against external prediction venues, anchor estimates in deterministic point-in-time models with uncertainty intervals, and audit every forecast in an immutable Brier-scored ledger.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('predict')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#527fe1] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#436fd1] whitespace-nowrap shrink-0"
              >
                <span>Open Hybrid Engine</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('markets')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#314361] bg-[#162238] px-4 py-2 text-xs font-semibold text-[#d3e0f5] transition-colors hover:bg-[#1e2d48] whitespace-nowrap shrink-0"
              >
                <span>Explore Markets</span>
              </button>
              <button
                type="button"
                onClick={onRefresh}
                disabled={loading}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#2a3851] bg-[#0e1626] px-3 py-2 text-xs font-medium text-[#9eb0cc] transition-colors hover:text-white whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh Feeds</span>
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-[#283853] bg-[#0d1524] p-4 lg:w-72 shrink-0 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#9fb0c9]">Kalshi Public API</span>
              {loading && !kalshiStatus ? (
                <span className="font-mono text-[10px] text-[#93c5fd]">CHECKING...</span>
              ) : (
                <DataStateTag state={kalshiStatus?.state ?? 'UNAVAILABLE'} />
              )}
            </div>
            <div className="text-xs text-[#7d8da6] font-mono tabular-nums">
              Discovered Contracts: {markets.filter((m) => m.venue === 'Kalshi').length}
            </div>
            <div className="flex items-center gap-2 pt-1 text-[11px] text-[#6ed4ad]">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>Zero automated order execution</span>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-[#233047] bg-[#111a2a] p-4">
          <div className="text-xs text-[#8b99b1]">Active Markets Loaded</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#eef3fc] tabular-nums">
            {markets.length}
          </div>
          <div className="mt-1 text-[11px] text-[#73839c]">Kalshi, Polymarket, Manifold</div>
        </div>

        <div className="rounded-xl border border-[#233047] bg-[#111a2a] p-4">
          <div className="text-xs text-[#8b99b1]">Live / Cached Connectors</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#eef3fc] tabular-nums">
            {liveProvidersCount} / {providers.length}
          </div>
          <div className="mt-1 text-[11px] text-[#73839c]">Unconfigured feeds stay UNAVAILABLE</div>
        </div>

        <div className="rounded-xl border border-[#233047] bg-[#111a2a] p-4">
          <div className="text-xs text-[#8b99b1]">Mean Brier Score</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#eef3fc] tabular-nums">
            {performance?.meanBrierScore !== null && performance?.meanBrierScore !== undefined
              ? performance.meanBrierScore.toFixed(4)
              : 'N/A'}
          </div>
          <div className="mt-1 text-[11px] text-[#73839c]">
            {performance ? `${performance.resolvedCount} resolved forecasts` : 'No resolved entries'}
          </div>
        </div>

        <div className="rounded-xl border border-[#233047] bg-[#111a2a] p-4">
          <div className="text-xs text-[#8b99b1]">Watchlist Contracts</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#eef3fc] tabular-nums">
            {watchlistCount}
          </div>
          <div className="mt-1 text-[11px] text-[#73839c]">Persisted in SQLite ledger</div>
        </div>
      </section>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Live Markets Preview */}
        <section className="rounded-xl border border-[#233047] bg-[#111a2a] p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#e8edf8]">Live Market Discovery</h3>
              <p className="mt-0.5 text-xs text-[#7c8ba3]">
                Normalized binary markets with provider provenance and implied probability
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('markets')}
              className="text-xs font-medium text-[#79a4ff] hover:underline whitespace-nowrap shrink-0 min-h-[36px]"
            >
              View All
            </button>
          </div>

          {markets.length === 0 ? (
            <div className="rounded-lg border border-[#212e45] bg-[#0d1524] p-6 text-center text-xs text-[#8b99b1]">
              {loading
                ? 'Loading live markets from public venue endpoints...'
                : 'No live markets available right now. Check provider connectivity below.'}
            </div>
          ) : (
            <div className="divide-y divide-[#1e2a40]">
              {markets.slice(0, 7).map((m) => (
                <div
                  key={m.id}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-[11px] text-[#8392ab]">
                      <span className="font-mono text-[#79a4ff]">{m.venue}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{m.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{m.ticker}</span>
                    </div>
                    <div className="mt-1 truncate text-xs font-medium text-[#e2eaf7]" title={m.title}>
                      {m.title}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:justify-end shrink-0">
                    <DataStateTag state={m.provenance.state} detail={`Retrieved ${m.provenance.retrievedAt}`} />
                    <div className="w-16 text-right font-mono text-sm font-semibold text-[#e8edf8] tabular-nums">
                      {m.yesProbability !== null ? `${(m.yesProbability * 100).toFixed(1)}%` : 'N/A'}
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectMarketForPredict(m)}
                      className="min-h-[36px] rounded border border-[#314464] bg-[#162339] px-2.5 py-1 text-[11px] font-medium text-[#b8cff8] hover:bg-[#1d2e4a] whitespace-nowrap shrink-0"
                    >
                      Model
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Provider Health & Coverage Matrix */}
        <section className="rounded-xl border border-[#233047] bg-[#111a2a] p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-[#e8edf8]">Provider Health &amp; Provenance</h3>
            <p className="mt-0.5 text-xs text-[#7c8ba3]">
              Honest runtime state — unconfigured keys never fall back to fake data
            </p>
          </div>
          <div className="divide-y divide-[#1e2a40]">
            {providers.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-[#dce5f4]">{p.name}</div>
                  <div className="mt-0.5 truncate font-mono text-[10px] text-[#74849e]">
                    {p.category}
                    {p.setupEnvVar && !p.configured ? ` · Needs ${p.setupEnvVar}` : ''}
                  </div>
                </div>
                <DataStateTag state={p.state} detail={p.errorReason ?? p.termsNote} />
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Nine Research Categories Coverage Strip */}
      <section className="rounded-xl border border-[#233047] bg-[#111a2a] p-5">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[#e8edf8]">Nine Research Domains</h3>
            <p className="mt-0.5 text-xs text-[#7c8ba3]">
              Every prediction-market domain supported across discovery, modeling, and research feeds
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('feeds')}
            className="text-xs font-medium text-[#79a4ff] hover:underline whitespace-nowrap shrink-0"
          >
            Inspect Feeds
          </button>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {RESEARCH_CATEGORIES.map((cat) => {
            const count = markets.filter((m) => m.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => onNavigate('feeds')}
                className="flex min-h-[44px] items-center justify-between rounded-lg border border-[#212f46] bg-[#0d1524] px-3.5 py-2.5 text-left transition-colors hover:border-[#37517a] hover:bg-[#131e33]"
              >
                <span className="truncate text-xs font-medium text-[#d6e0f2]">{cat}</span>
                <span className="ml-2 font-mono text-xs text-[#79a4ff] tabular-nums shrink-0">
                  {count} mkts
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};

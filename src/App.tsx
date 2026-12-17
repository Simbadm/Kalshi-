import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Briefcase,
  Calculator,
  Globe2,
  LayoutDashboard,
  Menu,
  RefreshCw,
  Settings as SettingsIcon,
  ShieldCheck,
  Trophy,
  X,
} from 'lucide-react';
import { FeedsView } from './components/FeedsView';
import { MarketsView } from './components/MarketsView';
import { OverviewView } from './components/OverviewView';
import { PerformanceView } from './components/PerformanceView';
import { PredictView } from './components/PredictView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallBanner';
import { SportsView } from './components/SportsView';
import { SettingsView } from './components/SettingsView';
import { TradeAlertsView } from './components/TradeAlertsView';
import type {
  AlertRule,
  NormalizedMarket,
  PerformanceReport,
  PredictionLedgerEntry,
  ProviderStatus,
  WatchlistItem,
} from './types';

type TabId = 'overview' | 'markets' | 'predict' | 'sports' | 'feeds' | 'performance' | 'trade' | 'settings';

const NAV_ITEMS: Array<{ id: TabId; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'markets', label: 'Markets', icon: Globe2 },
  { id: 'predict', label: 'Hybrid Engine', icon: Activity },
  { id: 'sports', label: 'Sports Center', icon: Trophy },
  { id: 'feeds', label: 'Research Feeds', icon: Briefcase },
  { id: 'performance', label: 'Performance Lab', icon: BarChart3 },
  { id: 'trade', label: 'Trade & Alerts', icon: Calculator },
  { id: 'settings', label: 'Settings & API Keys', icon: SettingsIcon },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [markets, setMarkets] = useState<NormalizedMarket[]>([]);
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [predictions, setPredictions] = useState<PredictionLedgerEntry[]>([]);
  const [performance, setPerformance] = useState<PerformanceReport | null>(null);
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [alerts, setAlerts] = useState<AlertRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [selectedMarket, setSelectedMarket] = useState<NormalizedMarket | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadCoreState = useCallback(async () => {
    setLoading(true);
    try {
      const tasks = [
        fetch('/api/markets?limit=60').then(async (r) => {
          if (r.ok) {
            const mj = (await r.json()) as { markets: NormalizedMarket[] };
            setMarkets(mj.markets ?? []);
          }
        }),
        fetch('/api/providers').then(async (r) => {
          if (r.ok) {
            const pj = (await r.json()) as { providers: ProviderStatus[] };
            setProviders(pj.providers ?? []);
          }
        }),
        fetch('/api/predictions').then(async (r) => {
          if (r.ok) {
            const lr = (await r.json()) as { predictions: PredictionLedgerEntry[] };
            setPredictions(lr.predictions ?? []);
          }
        }),
        fetch('/api/performance').then(async (r) => {
          if (r.ok) {
            const pf = (await r.json()) as PerformanceReport;
            setPerformance(pf);
          }
        }),
        fetch('/api/watchlist').then(async (r) => {
          if (r.ok) {
            const wj = (await r.json()) as { items: WatchlistItem[] };
            setWatchlist(wj.items ?? []);
          }
        }),
        fetch('/api/alerts').then(async (r) => {
          if (r.ok) {
            const aj = (await r.json()) as { alerts: AlertRule[] };
            setAlerts(aj.alerts ?? []);
          }
        }),
      ];
      await Promise.allSettled(tasks);
      setLastUpdated(new Date().toISOString());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCoreState();
  }, [loadCoreState]);

  const handleAddToWatchlist = async (market: NormalizedMarket) => {
    const res = await fetch('/api/watchlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ticker: market.ticker,
        venue: market.venue,
        title: market.title,
        category: market.category,
        lastProbability: market.yesProbability,
        notes: '',
      }),
    });
    if (res.ok) {
      showToast(`Saved ${market.ticker} to watchlist`);
      await loadCoreState();
    }
  };

  const handleSelectForPredict = (market: NormalizedMarket) => {
    setSelectedMarket(market);
    setActiveTab('predict');
  };

  const handleSelectForTrade = (market: NormalizedMarket) => {
    setSelectedMarket(market);
    setActiveTab('trade');
  };

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Overview';

  return (
    <div className="min-h-screen bg-[#090d18] text-[#e8edf8] pb-16 md:pb-0">
      {/* Desktop Sidebar */}
      <aside className="hidden md:fixed md:inset-y-0 md:left-0 md:flex md:w-60 md:flex-col border-r border-[#1b273c] bg-[#0c1321] px-4 py-5">
        <div className="flex items-center gap-3 px-2 pb-6">
          <img
            src="/icon.svg"
            alt="Kalshi Intelligence mark"
            className="h-9 w-9 rounded-lg shrink-0"
          />
          <div className="min-w-0">
            <div className="font-display text-sm font-bold tracking-tight text-white truncate">
              Kalshi Intelligence
            </div>
            <div className="font-mono text-[10px] text-[#7888a3] truncate">
              Independent Research
            </div>
          </div>
        </div>

        <nav aria-label="Primary sections" className="flex-1 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const selected = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex min-h-[42px] w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors whitespace-nowrap ${
                  selected
                    ? 'bg-[#1a2941] text-[#eef3fc]'
                    : 'text-[#9aa7bc] hover:bg-[#131e31] hover:text-white'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${selected ? 'text-[#79a4ff]' : ''}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-auto rounded-lg border border-[#24443f] bg-[#0e211d] p-3 text-[11px] text-[#8ed7bc]">
          <div className="flex items-center gap-1.5 font-semibold text-[#c5f5e5]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#45d6a2]" />
            <span>Manual Analysis Only</span>
          </div>
          <p className="mt-1 text-[10px] leading-relaxed text-[#7bb5a2]">
            No automated trading or exchange keys. Not affiliated with Kalshi.
          </p>
        </div>
      </aside>

      {/* Mobile Slide-Out Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-64 flex-col border-r border-[#1b273c] bg-[#0c1321] p-4">
            <div className="flex items-center justify-between pb-4">
              <div className="flex items-center gap-2.5">
                <img src="/icon.svg" alt="KI" className="h-8 w-8 rounded-lg" />
                <span className="font-display text-sm font-bold text-white">Kalshi Intel</span>
              </div>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] min-w-[44px] grid place-items-center text-[#9aa7bc]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav aria-label="Mobile sections" className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const selected = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-xs font-medium ${
                      selected
                        ? 'bg-[#1a2941] text-white'
                        : 'text-[#9aa7bc] hover:bg-[#131e31]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="md:pl-60">
        {/* Top Bar (3-zone contract, <=56px mobile height) */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-[#1b273b] bg-[#0b1220]/90 px-4 backdrop-blur-md lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden min-h-[40px] min-w-[40px] grid place-items-center rounded-lg text-[#b3c0d4]"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-xs min-w-0">
              <span className="hidden sm:inline font-mono text-[#73839c] whitespace-nowrap">
                Research Terminal
              </span>
              <span className="hidden sm:inline text-[#38465d]">/</span>
              <h1 className="truncate font-display text-sm font-semibold text-[#eef3fc]">
                {activeNavLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {lastUpdated && (
              <span className="hidden lg:inline font-mono text-[11px] text-[#73839c] tabular-nums whitespace-nowrap">
                Synced {new Date(lastUpdated).toLocaleTimeString()}
              </span>
            )}
            <PWAInstallButton />
            <button
              type="button"
              aria-label="Refresh all data feeds"
              onClick={() => void loadCoreState()}
              disabled={loading}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#2b3850] bg-[#141f33] px-3 py-1.5 text-xs font-medium text-[#c5d4ec] hover:text-white whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-[1440px] p-4 lg:p-7">
          {activeTab === 'overview' && (
            <OverviewView
              markets={markets}
              providers={providers}
              performance={performance}
              watchlistCount={watchlist.length}
              loading={loading}
              onNavigate={(tab) => setActiveTab(tab)}
              onSelectMarketForPredict={handleSelectForPredict}
              onRefresh={() => void loadCoreState()}
            />
          )}

          {activeTab === 'markets' && (
            <MarketsView
              markets={markets}
              loading={loading}
              onAddToWatchlist={handleAddToWatchlist}
              onSelectForPredict={handleSelectForPredict}
              onSelectForTrade={handleSelectForTrade}
            />
          )}

          {activeTab === 'predict' && (
            <PredictView
              selectedMarket={selectedMarket}
              onForecastSaved={() => void loadCoreState()}
            />
          )}

          {activeTab === 'sports' && <SportsView />}

          {activeTab === 'feeds' && <FeedsView />}

          {activeTab === 'performance' && (
            <PerformanceView
              predictions={predictions}
              performance={performance}
              onResolved={() => void loadCoreState()}
            />
          )}

          {activeTab === 'trade' && (
            <TradeAlertsView
              selectedMarket={selectedMarket}
              watchlist={watchlist}
              alerts={alerts}
              onRefreshState={() => void loadCoreState()}
            />
          )}

          {activeTab === 'settings' && <SettingsView onRefresh={() => void loadCoreState()} />}

          <footer className="mt-10 border-t border-[#1b273b] pt-5 text-center text-[11px] text-[#708099]">
            Kalshi Intelligence is an independent forecasting &amp; research companion. Not affiliated with Kalshi. Research information only — not financial advice. No automated order placement or execution.
          </footer>
        </main>
      </div>

      {/* Mobile Bottom Thumb Navigation (<= 56px height) */}
      <nav
        aria-label="Mobile quick tabs"
        className="fixed bottom-0 left-0 right-0 z-30 grid h-14 grid-cols-4 border-t border-[#1b273b] bg-[#0b1220]/95 backdrop-blur-md md:hidden"
      >
        {(
          [
            { id: 'overview', label: 'Overview', icon: LayoutDashboard },
            { id: 'markets', label: 'Markets', icon: Globe2 },
            { id: 'predict', label: 'Predict', icon: Activity },
            { id: 'trade', label: 'Trade EV', icon: Calculator },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                active ? 'text-[#79a4ff]' : 'text-[#8b99b1]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      <OfflineIndicator />

      {toast && (
        <div
          role="status"
          className="fixed bottom-16 right-4 z-50 rounded-lg border border-[#3a5c96] bg-[#162742] px-4 py-2.5 text-xs font-medium text-[#e8edf8] shadow-xl md:bottom-5"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { Bell, Bookmark, Calculator, ShieldCheck, Trash2 } from 'lucide-react';
import type {
  AlertRule,
  NormalizedMarket,
  TradeAnalysisResult,
  TradeJournalEntry,
  WatchlistItem,
} from '../types';

interface TradeAlertsViewProps {
  selectedMarket: NormalizedMarket | null;
  watchlist: WatchlistItem[];
  alerts: AlertRule[];
  onRefreshState: () => void;
}

export const TradeAlertsView: React.FC<TradeAlertsViewProps> = ({
  selectedMarket,
  watchlist,
  alerts,
  onRefreshState,
}) => {
  const [ticker, setTicker] = useState(selectedMarket?.ticker ?? 'KXFED-26DEC');
  const [title, setTitle] = useState(selectedMarket?.title ?? 'Manual Contract Evaluation');
  const [side, setSide] = useState<'YES' | 'NO'>('YES');
  const [contracts, setContracts] = useState('100');
  const [entryPriceCents, setEntryPriceCents] = useState(
    selectedMarket?.yesAsk !== null && selectedMarket?.yesAsk !== undefined
      ? String(Math.max(1, Math.min(99, Math.round(selectedMarket.yesAsk * 100))))
      : '46'
  );
  const [feeCents, setFeeCents] = useState('2');
  const [estProbPct, setEstProbPct] = useState('56');
  const [bidCents, setBidCents] = useState(
    selectedMarket?.yesBid !== null && selectedMarket?.yesBid !== undefined
      ? String(Math.round(selectedMarket.yesBid * 100))
      : '44'
  );
  const [askCents, setAskCents] = useState(
    selectedMarket?.yesAsk !== null && selectedMarket?.yesAsk !== undefined
      ? String(Math.round(selectedMarket.yesAsk * 100))
      : '46'
  );
  const [openInterest, setOpenInterest] = useState(
    selectedMarket?.openInterestUsd ? String(Math.round(selectedMarket.openInterestUsd)) : '5000'
  );

  const [analysis, setAnalysis] = useState<TradeAnalysisResult | null>(null);
  const [journal, setJournal] = useState<TradeJournalEntry[]>([]);
  const [notes, setNotes] = useState('');

  // Alert rule form
  const [alertTicker, setAlertTicker] = useState(selectedMarket?.ticker ?? 'KXFED-26DEC');
  const [alertCondition, setAlertCondition] = useState<'PROB_ABOVE' | 'PROB_BELOW' | 'SPREAD_BELOW'>('PROB_ABOVE');
  const [alertThreshold, setAlertThreshold] = useState('60');

  useEffect(() => {
    if (selectedMarket) {
      setTicker(selectedMarket.ticker);
      setTitle(selectedMarket.title);
      setAlertTicker(selectedMarket.ticker);
      if (selectedMarket.yesAsk !== null) {
        setEntryPriceCents(String(Math.max(1, Math.min(99, Math.round(selectedMarket.yesAsk * 100)))));
        setAskCents(String(Math.round(selectedMarket.yesAsk * 100)));
      }
      if (selectedMarket.yesBid !== null) {
        setBidCents(String(Math.round(selectedMarket.yesBid * 100)));
      }
    }
  }, [selectedMarket]);

  const loadJournal = async () => {
    const res = await fetch('/api/trade/journal');
    const json = (await res.json()) as { entries: TradeJournalEntry[] };
    setJournal(json.entries ?? []);
  };

  useEffect(() => {
    void loadJournal();
  }, []);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/trade/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ticker,
        title,
        side,
        contracts: Number(contracts),
        entryPriceCents: Number(entryPriceCents),
        feePerContractCents: Number(feeCents),
        estimatedProbPct: Number(estProbPct),
        bidPriceCents: bidCents.trim() ? Number(bidCents) : null,
        askPriceCents: askCents.trim() ? Number(askCents) : null,
        openInterestContracts: openInterest.trim() ? Number(openInterest) : null,
      }),
    });
    if (res.ok) {
      const json = (await res.json()) as TradeAnalysisResult;
      setAnalysis(json);
    }
  };

  const handleSaveJournal = async () => {
    if (!analysis) return;
    const res = await fetch('/api/trade/journal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ticker,
        title,
        side: analysis.side,
        contracts: analysis.contracts,
        entryPriceCents: analysis.entryPriceCents,
        feeCents: Number(feeCents),
        estimatedProbPct: Number(estProbPct),
        evDollars: analysis.expectedValueDollars,
        breakEvenPct: analysis.breakEvenProbPct,
        maxPayoutDollars: analysis.maxGrossPayoutDollars,
        notes,
      }),
    });
    if (res.ok) {
      setNotes('');
      await loadJournal();
    }
  };

  const handleCreateAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/alerts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ticker: alertTicker.trim(),
        title: `Alert for ${alertTicker.trim()}`,
        conditionType: alertCondition,
        thresholdPct: Number(alertThreshold),
        channel: 'IN_APP',
      }),
    });
    if (res.ok) {
      onRefreshState();
    }
  };

  const handleDeleteWatchlist = async (id: number) => {
    await fetch(`/api/watchlist/${id}`, { method: 'DELETE' });
    onRefreshState();
  };

  const handleDeleteAlert = async (id: number) => {
    await fetch(`/api/alerts/${id}`, { method: 'DELETE' });
    onRefreshState();
  };

  return (
    <div className="space-y-5">
      {/* Manual-Only & Disclaimer Banner */}
      <div className="flex flex-col gap-2 rounded-xl border border-[#24443f] bg-[#0e211d] p-4 text-xs text-[#9ce3c9] sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#45d6a2]" />
          <span>
            <strong>Manual Analysis Only:</strong> No automated trade execution, order submission, or exchange credentials exist in this app. Research information only — not financial advice.
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Manual EV & Scenario Calculator */}
        <section className="rounded-xl border border-[#233047] bg-[#111a2a] p-5 lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-[#eef3fc]">
                Manual Trade EV, Fee &amp; Risk Calculator
              </h3>
              <p className="mt-0.5 text-xs text-[#7c8ba3]">
                Evaluates break-even probability, fee drag, spread impact, and +/-5% probability scenarios.
              </p>
            </div>
            <Calculator className="h-5 w-5 text-[#79a4ff]" />
          </div>

          <form onSubmit={handleAnalyze} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="space-y-1 text-xs text-[#9eb0cc]">
              <span>Ticker</span>
              <input
                required
                value={ticker}
                onChange={(e) => setTicker(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-[#283750] bg-[#0d1524] px-3 text-xs font-mono text-[#e8edf8]"
              />
            </label>
            <label className="space-y-1 text-xs text-[#9eb0cc]">
              <span>Side</span>
              <select
                value={side}
                onChange={(e) => setSide(e.target.value as 'YES' | 'NO')}
                className="min-h-[42px] w-full rounded-lg border border-[#283750] bg-[#0d1524] px-3 text-xs text-[#e8edf8]"
              >
                <option value="YES">YES Contract ($1 payout)</option>
                <option value="NO">NO Contract ($1 payout)</option>
              </select>
            </label>
            <label className="space-y-1 text-xs text-[#9eb0cc]">
              <span>Contracts</span>
              <input
                type="number"
                min="1"
                value={contracts}
                onChange={(e) => setContracts(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-[#283750] bg-[#0d1524] px-3 text-xs font-mono text-[#e8edf8]"
              />
            </label>

            <label className="space-y-1 text-xs text-[#9eb0cc]">
              <span>Entry Price (cents)</span>
              <input
                type="number"
                min="1"
                max="99"
                step="0.5"
                value={entryPriceCents}
                onChange={(e) => setEntryPriceCents(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-[#283750] bg-[#0d1524] px-3 text-xs font-mono text-[#e8edf8]"
              />
            </label>
            <label className="space-y-1 text-xs text-[#9eb0cc]">
              <span>Fee / Contract (cents)</span>
              <input
                type="number"
                min="0"
                max="25"
                step="0.5"
                value={feeCents}
                onChange={(e) => setFeeCents(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-[#283750] bg-[#0d1524] px-3 text-xs font-mono text-[#e8edf8]"
              />
            </label>
            <label className="space-y-1 text-xs text-[#9eb0cc]">
              <span>Model Prob for Side (%)</span>
              <input
                type="number"
                min="0.1"
                max="99.9"
                step="0.1"
                value={estProbPct}
                onChange={(e) => setEstProbPct(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-[#283750] bg-[#0d1524] px-3 text-xs font-mono text-[#e8edf8]"
              />
            </label>

            <label className="space-y-1 text-xs text-[#9eb0cc]">
              <span>Bid (cents)</span>
              <input
                type="number"
                min="0"
                max="100"
                value={bidCents}
                onChange={(e) => setBidCents(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-[#283750] bg-[#0d1524] px-3 text-xs font-mono text-[#e8edf8]"
              />
            </label>
            <label className="space-y-1 text-xs text-[#9eb0cc]">
              <span>Ask (cents)</span>
              <input
                type="number"
                min="0"
                max="100"
                value={askCents}
                onChange={(e) => setAskCents(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-[#283750] bg-[#0d1524] px-3 text-xs font-mono text-[#e8edf8]"
              />
            </label>
            <label className="space-y-1 text-xs text-[#9eb0cc]">
              <span>Open Interest</span>
              <input
                type="number"
                min="0"
                value={openInterest}
                onChange={(e) => setOpenInterest(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-[#283750] bg-[#0d1524] px-3 text-xs font-mono text-[#e8edf8]"
              />
            </label>

            <div className="sm:col-span-3 pt-1">
              <button
                type="submit"
                className="min-h-[44px] w-full rounded-lg bg-[#527fe1] px-4 text-xs font-semibold text-white hover:bg-[#436fd1]"
              >
                Calculate Manual Scenario
              </button>
            </div>
          </form>

          {analysis && (
            <div className="space-y-3 border-t border-[#202d44] pt-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-[#233149] bg-[#0d1524] p-3">
                  <div className="text-[11px] text-[#8b99b1]">Expected Value</div>
                  <div
                    className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
                      analysis.expectedValueDollars >= 0 ? 'text-[#34d399]' : 'text-[#fda4af]'
                    }`}
                  >
                    ${analysis.expectedValueDollars.toFixed(2)}
                  </div>
                </div>
                <div className="rounded-lg border border-[#233149] bg-[#0d1524] p-3">
                  <div className="text-[11px] text-[#8b99b1]">Break-Even Prob</div>
                  <div className="mt-1 font-mono text-lg font-semibold text-[#eef3fc] tabular-nums">
                    {analysis.breakEvenProbPct}%
                  </div>
                </div>
                <div className="rounded-lg border border-[#233149] bg-[#0d1524] p-3">
                  <div className="text-[11px] text-[#8b99b1]">Max Profit / Loss</div>
                  <div className="mt-1 font-mono text-sm font-semibold text-[#eef3fc] tabular-nums">
                    +${analysis.maxNetProfitDollars.toFixed(2)} / -${analysis.maxLossDollars.toFixed(2)}
                  </div>
                </div>
                <div className="rounded-lg border border-[#233149] bg-[#0d1524] p-3">
                  <div className="text-[11px] text-[#8b99b1]">1/4 Kelly Cap</div>
                  <div className="mt-1 font-mono text-lg font-semibold text-[#79a4ff] tabular-nums">
                    {analysis.quarterKellyFractionPct}%
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
                <div className="rounded border border-[#233149] bg-[#0d1524] p-2.5">
                  <span className="text-[10px] text-[#8b99b1]">Adverse (-5% prob)</span>
                  <div className="mt-1 text-[#fda4af]">
                    ${analysis.scenarios.adverseMinus5PctEvDollars.toFixed(2)}
                  </div>
                </div>
                <div className="rounded border border-[#233149] bg-[#0d1524] p-2.5">
                  <span className="text-[10px] text-[#8b99b1]">Base Case EV</span>
                  <div className="mt-1 text-[#eef3fc]">
                    ${analysis.scenarios.baseEvDollars.toFixed(2)}
                  </div>
                </div>
                <div className="rounded border border-[#233149] bg-[#0d1524] p-2.5">
                  <span className="text-[10px] text-[#8b99b1]">Favorable (+5% prob)</span>
                  <div className="mt-1 text-[#34d399]">
                    ${analysis.scenarios.favorablePlus5PctEvDollars.toFixed(2)}
                  </div>
                </div>
              </div>

              {analysis.liquidityWarning && (
                <div className="rounded-lg border border-[#5c4418] bg-[#291e0b] p-3 text-xs text-[#fcd34d]">
                  {analysis.liquidityWarning}
                </div>
              )}

              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional research journal note..."
                  className="min-h-[40px] flex-1 rounded-lg border border-[#283750] bg-[#0d1524] px-3 text-xs text-[#e8edf8]"
                />
                <button
                  type="button"
                  onClick={() => void handleSaveJournal()}
                  className="min-h-[40px] rounded-lg border border-[#295343] bg-[#10291f] px-4 text-xs font-semibold text-[#58d8a6] whitespace-nowrap shrink-0"
                >
                  Save to Research Journal
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Right: Watchlist + Alert Rules */}
        <div className="space-y-4 lg:col-span-5">
          <section className="rounded-xl border border-[#233047] bg-[#111a2a] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#eef3fc]">Watchlist</h3>
              <Bookmark className="h-4 w-4 text-[#79a4ff]" />
            </div>
            {watchlist.length === 0 ? (
              <p className="text-xs text-[#8b99b1]">
                No markets saved yet. Click the bookmark button on any contract in Markets.
              </p>
            ) : (
              <div className="divide-y divide-[#1e2a40]">
                {watchlist.map((w) => (
                  <div key={w.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] text-[#79a4ff]">
                        {w.venue} · {w.ticker}
                      </div>
                      <div className="truncate text-xs text-[#e2eaf7]">{w.title}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-xs text-[#eef3fc] tabular-nums">
                        {w.lastProbability !== null
                          ? `${(w.lastProbability * 100).toFixed(1)}%`
                          : 'N/A'}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${w.ticker} from watchlist`}
                        onClick={() => void handleDeleteWatchlist(w.id)}
                        className="min-h-[36px] min-w-[36px] grid place-items-center rounded border border-[#4a2b36] bg-[#24151c] text-[#f199a7]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-[#233047] bg-[#111a2a] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#eef3fc]">Threshold Alert Rules</h3>
              <Bell className="h-4 w-4 text-[#a78bfa]" />
            </div>

            <form onSubmit={handleCreateAlert} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                required
                value={alertTicker}
                onChange={(e) => setAlertTicker(e.target.value)}
                placeholder="Ticker"
                aria-label="Alert ticker"
                className="min-h-[40px] rounded-lg border border-[#283750] bg-[#0d1524] px-2.5 text-xs font-mono text-[#e8edf8]"
              />
              <select
                value={alertCondition}
                onChange={(e) =>
                  setAlertCondition(e.target.value as 'PROB_ABOVE' | 'PROB_BELOW' | 'SPREAD_BELOW')
                }
                aria-label="Alert condition"
                className="min-h-[40px] rounded-lg border border-[#283750] bg-[#0d1524] px-2 text-xs text-[#e8edf8]"
              >
                <option value="PROB_ABOVE">Prob &gt;= %</option>
                <option value="PROB_BELOW">Prob &lt;= %</option>
                <option value="SPREAD_BELOW">Spread &lt;= c</option>
              </select>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="99.5"
                  value={alertThreshold}
                  onChange={(e) => setAlertThreshold(e.target.value)}
                  aria-label="Alert threshold"
                  className="min-h-[40px] w-full rounded-lg border border-[#283750] bg-[#0d1524] px-2 text-xs font-mono text-[#e8edf8]"
                />
                <button
                  type="submit"
                  className="min-h-[40px] rounded-lg bg-[#527fe1] px-3 text-xs font-semibold text-white whitespace-nowrap shrink-0"
                >
                  Add
                </button>
              </div>
            </form>

            <div className="divide-y divide-[#1e2a40]">
              {alerts.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-2 py-2">
                  <div className="text-xs">
                    <span className="font-mono text-[#79a4ff]">{a.ticker}</span>{' '}
                    <span className="text-[#9fb0cc]">
                      · {a.conditionType} {a.thresholdPct}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete alert for ${a.ticker}`}
                    onClick={() => void handleDeleteAlert(a.id)}
                    className="min-h-[34px] min-w-[34px] grid place-items-center rounded border border-[#4a2b36] bg-[#24151c] text-[#f199a7]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Saved Trade Analysis Journal */}
      {journal.length > 0 && (
        <section className="rounded-xl border border-[#233047] bg-[#111a2a] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#eef3fc]">Saved Trade Analysis Journal</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#202d44] text-[#8b99b1]">
                  <th className="py-2">Ticker</th>
                  <th className="py-2">Side</th>
                  <th className="py-2 text-right">Qty</th>
                  <th className="py-2 text-right">Entry</th>
                  <th className="py-2 text-right">Break-Even</th>
                  <th className="py-2 text-right">EV</th>
                  <th className="py-2 pl-4">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1b273c] font-mono tabular-nums">
                {journal.map((j) => (
                  <tr key={j.id}>
                    <td className="py-2 text-[#79a4ff]">{j.ticker}</td>
                    <td className="py-2">{j.side}</td>
                    <td className="py-2 text-right">{j.contracts}</td>
                    <td className="py-2 text-right">{j.entryPriceCents}c</td>
                    <td className="py-2 text-right">{j.breakEvenPct}%</td>
                    <td
                      className={`py-2 text-right ${
                        j.evDollars >= 0 ? 'text-[#34d399]' : 'text-[#fda4af]'
                      }`}
                    >
                      ${j.evDollars.toFixed(2)}
                    </td>
                    <td className="py-2 pl-4 font-sans text-[#9fb0cc]">{j.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};

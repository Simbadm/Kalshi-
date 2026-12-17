import React, { useState } from 'react';
import { AlertTriangle, Check, X } from 'lucide-react';
import type { PerformanceReport, PredictionLedgerEntry } from '../types';

interface PerformanceViewProps {
  predictions: PredictionLedgerEntry[];
  performance: PerformanceReport | null;
  onResolved: () => void;
}

export const PerformanceView: React.FC<PerformanceViewProps> = ({
  predictions,
  performance,
  onResolved,
}) => {
  const [resolvingId, setResolvingId] = useState<number | null>(null);
  const [resolutionSource, setResolutionSource] = useState('Official Kalshi Settlement');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleResolve = async (id: number, outcome: 0 | 1) => {
    setResolvingId(id);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/predictions/${id}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          outcome,
          resolutionSource: resolutionSource.trim() || 'Official Settlement Authority',
        }),
      });
      if (!res.ok) {
        const j = (await res.json()) as { error?: string };
        throw new Error(j.error ?? `HTTP ${res.status}`);
      }
      onResolved();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to resolve prediction');
    } finally {
      setResolvingId(null);
    }
  };

  const bins = performance?.calibrationBins ?? [];

  return (
    <div className="space-y-5">
      {/* Sample-Size & Out-of-Sample Banner */}
      {performance?.sampleSizeWarning && (
        <div className="flex items-start gap-3 rounded-xl border border-[#5c4418] bg-[#291e0b] p-4 text-xs text-[#fcd34d]">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">Statistical Sample-Size Warning</div>
            <p className="mt-0.5 text-[#f5d07a]">{performance.sampleSizeWarning}</p>
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-[#233047] bg-[#111a2a] p-4">
          <div className="text-xs text-[#8b99b1]">Mean Brier Score</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#eef3fc] tabular-nums">
            {performance?.meanBrierScore !== null && performance?.meanBrierScore !== undefined
              ? performance.meanBrierScore.toFixed(4)
              : 'N/A'}
          </div>
          <div className="mt-1 text-[11px] text-[#73839c]">0.000 = perfect · 0.250 = 50% baseline</div>
        </div>

        <div className="rounded-xl border border-[#233047] bg-[#111a2a] p-4">
          <div className="text-xs text-[#8b99b1]">Mean Log Loss</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#eef3fc] tabular-nums">
            {performance?.meanLogLoss !== null && performance?.meanLogLoss !== undefined
              ? performance.meanLogLoss.toFixed(4)
              : 'N/A'}
          </div>
          <div className="mt-1 text-[11px] text-[#73839c]">Penalizes overconfident misses heavily</div>
        </div>

        <div className="rounded-xl border border-[#233047] bg-[#111a2a] p-4">
          <div className="text-xs text-[#8b99b1]">Skill vs Market Baseline</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#eef3fc] tabular-nums">
            {performance?.brierSkillVsMarket !== null &&
            performance?.brierSkillVsMarket !== undefined
              ? `${(performance.brierSkillVsMarket * 100).toFixed(1)}%`
              : 'N/A'}
          </div>
          <div className="mt-1 text-[11px] text-[#73839c]">
            Market Brier:{' '}
            {performance?.marketMeanBrierScore !== null &&
            performance?.marketMeanBrierScore !== undefined
              ? performance.marketMeanBrierScore.toFixed(4)
              : 'N/A'}
          </div>
        </div>

        <div className="rounded-xl border border-[#233047] bg-[#111a2a] p-4">
          <div className="text-xs text-[#8b99b1]">Ledger Forecasts</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#eef3fc] tabular-nums">
            {performance?.resolvedCount ?? 0} / {performance?.totalPredictions ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-[#73839c]">Resolved vs Total Immutable</div>
        </div>
      </section>

      {/* Calibration Reliability Diagram & Model Comparison */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-[#233047] bg-[#111a2a] p-5 space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-[#eef3fc]">
              Reliability / Calibration Diagram (Out-of-Sample)
            </h3>
            <p className="mt-0.5 text-xs text-[#7c8ba3]">
              Predicted probability bins vs observed resolution frequency (dashed line = ideal calibration)
            </p>
          </div>

          <div className="rounded-lg border border-[#202d44] bg-[#0d1524] p-4">
            <svg viewBox="0 0 320 180" className="w-full h-44" role="img" aria-label="Reliability calibration diagram">
              {/* Grid lines */}
              <line x1="36" y1="150" x2="300" y2="150" stroke="#283750" strokeWidth="1" />
              <line x1="36" y1="20" x2="36" y2="150" stroke="#283750" strokeWidth="1" />
              {/* Perfect calibration diagonal */}
              <line
                x1="36"
                y1="150"
                x2="300"
                y2="20"
                stroke="#4d6285"
                strokeDasharray="4 4"
                strokeWidth="1.2"
              />
              {/* Axis labels */}
              <text x="12" y="154" fill="#7c8ba3" fontSize="9" fontFamily="monospace">0%</text>
              <text x="8" y="24" fill="#7c8ba3" fontSize="9" fontFamily="monospace">100%</text>
              <text x="275" y="166" fill="#7c8ba3" fontSize="9" fontFamily="monospace">100%</text>

              {bins.map((b, i) => {
                if (b.meanPredicted === null || b.observedFrequency === null) return null;
                const x = 36 + b.meanPredicted * 264;
                const y = 150 - b.observedFrequency * 130;
                return (
                  <g key={i}>
                    <circle cx={x} cy={y} r="5" fill="#79a4ff" stroke="#0d1524" strokeWidth="1.5" />
                    <text
                      x={x}
                      y={y - 8}
                      textAnchor="middle"
                      fill="#c9d7ed"
                      fontSize="9"
                      fontFamily="monospace"
                    >
                      n={b.count}
                    </text>
                  </g>
                );
              })}
            </svg>

            <div className="mt-2 grid grid-cols-5 gap-1 text-center font-mono text-[10px] text-[#8b99b1]">
              {bins.map((b) => (
                <div key={b.binLabel} className="rounded bg-[#111a2a] py-1">
                  <div>{b.binLabel}</div>
                  <div className="text-[#79a4ff]">{b.count} obs</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-[#233047] bg-[#111a2a] p-5 space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-[#eef3fc]">Model Version Comparison</h3>
            <p className="mt-0.5 text-xs text-[#7c8ba3]">
              {performance?.outOfSampleNote ??
                'Every forecast is frozen at prediction time; resolution never alters point-in-time inputs.'}
            </p>
          </div>

          {!performance?.modelComparison || performance.modelComparison.length === 0 ? (
            <div className="rounded-lg border border-[#202d44] bg-[#0d1524] p-6 text-center text-xs text-[#8b99b1]">
              Resolve at least one saved prediction in the ledger below to compute out-of-sample model scoring.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#202d44] text-[#8b99b1]">
                    <th className="py-2 font-medium">Model Version</th>
                    <th className="py-2 text-right font-medium">Resolved</th>
                    <th className="py-2 text-right font-medium">Brier</th>
                    <th className="py-2 text-right font-medium">Log Loss</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1b273c] font-mono tabular-nums">
                  {performance.modelComparison.map((mc) => (
                    <tr key={mc.modelVersion}>
                      <td className="py-2.5 text-[#79a4ff]">{mc.modelVersion}</td>
                      <td className="py-2.5 text-right">{mc.resolvedCount}</td>
                      <td className="py-2.5 text-right">
                        {mc.meanBrierScore !== null ? mc.meanBrierScore.toFixed(4) : 'N/A'}
                      </td>
                      <td className="py-2.5 text-right">
                        {mc.meanLogLoss !== null ? mc.meanLogLoss.toFixed(4) : 'N/A'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Immutable Prediction Ledger */}
      <section className="rounded-xl border border-[#233047] bg-[#111a2a] p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[#eef3fc]">Immutable Prediction Ledger</h3>
            <p className="mt-0.5 text-xs text-[#7c8ba3]">
              Verify settled outcomes against official authorities. Forecast inputs and timestamps remain locked.
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs text-[#9eb0cc]">
            <span className="whitespace-nowrap">Resolution Source:</span>
            <input
              value={resolutionSource}
              onChange={(e) => setResolutionSource(e.target.value)}
              className="min-h-[38px] rounded-lg border border-[#283750] bg-[#0d1524] px-2.5 text-xs text-[#e8edf8]"
            />
          </label>
        </div>

        {errorMsg && (
          <div className="rounded-lg border border-[#5b2936] bg-[#271219] p-3 text-xs text-[#fda4af]">
            {errorMsg}
          </div>
        )}

        {predictions.length === 0 ? (
          <div className="rounded-lg border border-[#202d44] bg-[#0d1524] p-6 text-center text-xs text-[#8b99b1]">
            No predictions saved yet. Run the Hybrid Predictive Engine and click &ldquo;Save Forecast to Immutable Ledger&rdquo;.
          </div>
        ) : (
          <div className="divide-y divide-[#1e2a40]">
            {predictions.map((p) => (
              <div
                key={p.id}
                className="flex flex-col gap-3 py-3.5 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#8392ab]">
                    <span className="font-mono text-[#79a4ff]">{p.marketTicker}</span>
                    <span aria-hidden="true">·</span>
                    <span>{p.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{p.modelVersion}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">Snap: {p.snapshotRef}</span>
                  </div>
                  <div className="text-xs font-medium text-[#e8edf8]">{p.title}</div>
                  <div className="font-mono text-[10px] text-[#74849e] tabular-nums">
                    Forecast: {(p.modelProbability * 100).toFixed(1)}%
                    {p.ciLow !== null && p.ciHigh !== null
                      ? ` (CI ${(p.ciLow * 100).toFixed(1)}–${(p.ciHigh * 100).toFixed(1)}%)`
                      : ''}
                    {p.marketProbability !== null
                      ? ` · Market: ${(p.marketProbability * 100).toFixed(1)}%`
                      : ''}
                    {` · Saved: ${new Date(p.forecastTimestamp).toLocaleString()}`}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {p.outcome === null ? (
                    <>
                      <button
                        type="button"
                        disabled={resolvingId === p.id}
                        onClick={() => void handleResolve(p.id, 1)}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded border border-[#245342] bg-[#0f2920] px-3 py-1.5 text-xs font-medium text-[#58d8a6] hover:bg-[#14372b] whitespace-nowrap shrink-0"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Resolve YES</span>
                      </button>
                      <button
                        type="button"
                        disabled={resolvingId === p.id}
                        onClick={() => void handleResolve(p.id, 0)}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded border border-[#5b2936] bg-[#271219] px-3 py-1.5 text-xs font-medium text-[#fda4af] hover:bg-[#351822] whitespace-nowrap shrink-0"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Resolve NO</span>
                      </button>
                    </>
                  ) : (
                    <div className="text-right font-mono text-xs tabular-nums">
                      <div className={p.outcome === 1 ? 'text-[#34d399]' : 'text-[#fda4af]'}>
                        Outcome: {p.outcome === 1 ? 'YES (1)' : 'NO (0)'}
                      </div>
                      <div className="text-[10px] text-[#8b99b1]">
                        Brier: {p.brierScore?.toFixed(4)} · LogLoss: {p.logLoss?.toFixed(4)}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

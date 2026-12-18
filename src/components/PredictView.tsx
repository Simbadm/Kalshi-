import React, { useEffect, useState } from 'react';
import { Brain, Calculator, Plus, Save, Trash2 } from 'lucide-react';
import type {
  EvidenceSignalInput,
  GeminiQualitativeSynthesis,
  HybridPredictionResult,
  NormalizedMarket,
  ResearchCategory,
} from '../types';
import { RESEARCH_CATEGORIES } from '../types';
import { DataStateTag } from './DataStateTag';

interface PredictViewProps {
  selectedMarket: NormalizedMarket | null;
  onForecastSaved: () => void;
}

export const PredictView: React.FC<PredictViewProps> = ({
  selectedMarket,
  onForecastSaved,
}) => {
  const [ticker, setTicker] = useState(selectedMarket?.ticker ?? 'KXCPI-26DEC-T3.0');
  const [title, setTitle] = useState(
    selectedMarket?.title ?? 'Will headline CPI YoY exceed 3.0% in next official BLS release?'
  );
  const [category, setCategory] = useState<ResearchCategory>(
    selectedMarket?.category ?? 'Economics and Federal Reserve'
  );
  const [horizon, setHorizon] = useState(
    selectedMarket?.closeTime ? selectedMarket.closeTime.slice(0, 10) : '2026-12-15'
  );
  const [priorBaseRatePct, setPriorBaseRatePct] = useState('52');
  const [marketImpliedPct, setMarketImpliedPct] = useState(
    selectedMarket?.yesProbability !== null && selectedMarket?.yesProbability !== undefined
      ? (selectedMarket.yesProbability * 100).toFixed(1)
      : '48'
  );
  const [externalConsensusPct, setExternalConsensusPct] = useState('50');
  const [sampleSize, setSampleSize] = useState('45');

  const [signals, setSignals] = useState<EvidenceSignalInput[]>([
    {
      sourceId: 'bls-release',
      sourceGroup: 'official-bls',
      label: 'Primary BLS release trend',
      directionScore: 0.3,
      weight: 0.7,
    },
  ]);

  const [evidenceNotes, setEvidenceNotes] = useState(
    'Point-in-time feature snapshot recorded prior to event settlement. Evaluate contradictions and assumptions.'
  );
  const [sourceRefsText, setSourceRefsText] = useState(
    'Kalshi Public Trade API v2\nU.S. Treasury / BLS Release Calendar'
  );

  const [quantResult, setQuantResult] = useState<HybridPredictionResult | null>(null);
  const [geminiResult, setGeminiResult] = useState<GeminiQualitativeSynthesis | null>(null);
  const [loadingQuant, setLoadingQuant] = useState(false);
  const [loadingGemini, setLoadingGemini] = useState(false);
  const [savingLedger, setSavingLedger] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (selectedMarket) {
      setTicker(selectedMarket.ticker);
      setTitle(selectedMarket.title);
      setCategory(selectedMarket.category);
      if (selectedMarket.closeTime) {
        setHorizon(selectedMarket.closeTime.slice(0, 10));
      }
      if (selectedMarket.yesProbability !== null) {
        setMarketImpliedPct((selectedMarket.yesProbability * 100).toFixed(1));
      }
      setQuantResult(null);
      setGeminiResult(null);
      setStatusMessage(null);
    }
  }, [selectedMarket]);

  const buildPayload = () => {
    const prior = Number(priorBaseRatePct);
    const market = marketImpliedPct.trim() === '' ? null : Number(marketImpliedPct);
    const external = externalConsensusPct.trim() === '' ? null : Number(externalConsensusPct);
    const n = Number(sampleSize);

    return {
      marketTicker: ticker.trim(),
      title: title.trim(),
      category,
      horizon: horizon.trim() || '2026-12-31',
      priorBaseRatePct: prior,
      marketImpliedPct: market,
      externalConsensusPct: external,
      sampleSize: Number.isFinite(n) && n > 0 ? Math.round(n) : 25,
      evidenceSignals: signals,
    };
  };

  const handleRunQuant = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMessage(null);
    setLoadingQuant(true);
    try {
      const res = await fetch('/api/predict/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload()),
      });
      const json = (await res.json()) as HybridPredictionResult & { error?: string };
      if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
      setQuantResult(json);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to evaluate model');
    } finally {
      setLoadingQuant(false);
    }
  };

  const handleRunGemini = async () => {
    setErrorMsg(null);
    setLoadingGemini(true);
    try {
      const sourceReferences = sourceRefsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch('/api/predict/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...buildPayload(),
          evidenceNotes,
          sourceReferences,
        }),
      });
      const json = (await res.json()) as {
        quantResult?: HybridPredictionResult;
        synthesis?: GeminiQualitativeSynthesis;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
      if (json.quantResult) setQuantResult(json.quantResult);
      if (json.synthesis) setGeminiResult(json.synthesis);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Qualitative synthesis failed');
    } finally {
      setLoadingGemini(false);
    }
  };

  const handleSaveToLedger = async () => {
    if (!quantResult || quantResult.modelProbabilityPct === null) return;
    setSavingLedger(true);
    setErrorMsg(null);
    try {
      const payload = buildPayload();
      const res = await fetch('/api/predictions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          marketTicker: payload.marketTicker,
          title: payload.title,
          category: payload.category,
          modelVersion: quantResult.modelVersion,
          forecastTimestamp: quantResult.forecastTimestamp,
          horizon: payload.horizon,
          modelProbability: quantResult.modelProbabilityPct / 100,
          ciLow: quantResult.uncertaintyLowPct !== null ? quantResult.uncertaintyLowPct / 100 : null,
          ciHigh: quantResult.uncertaintyHighPct !== null ? quantResult.uncertaintyHighPct / 100 : null,
          marketProbability:
            quantResult.marketImpliedPct !== null ? quantResult.marketImpliedPct / 100 : null,
          externalConsensus:
            quantResult.externalConsensusPct !== null
              ? quantResult.externalConsensusPct / 100
              : null,
          featuresJson: JSON.stringify(payload),
          snapshotRef: quantResult.snapshotRef,
          evidenceSummary: evidenceNotes.slice(0, 500) || 'Point-in-time quantitative evaluation',
          geminiSynthesis: geminiResult?.summary ?? null,
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error ?? `HTTP ${res.status}`);
      }
      setStatusMessage('Immutable point-in-time forecast saved to Performance Ledger.');
      onForecastSaved();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save prediction');
    } finally {
      setSavingLedger(false);
    }
  };

  const addSignalRow = () => {
    setSignals((prev) => [
      ...prev,
      {
        sourceId: `src-${prev.length + 1}`,
        sourceGroup: `group-${prev.length + 1}`,
        label: 'Independent evidence input',
        directionScore: 0,
        weight: 0.5,
      },
    ]);
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left: Quantitative Model Form */}
      <form
        onSubmit={handleRunQuant}
        className="space-y-4 rounded-xl border border-[#233047] bg-[#111a2a] p-5 lg:col-span-7"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[#eef3fc]">
              01. Deterministic Quantitative Engine
            </h3>
            <p className="mt-0.5 text-xs text-[#8b99b1]">
              Numeric probability is computed strictly by our versioned logit-blend model with syndicated source deduplication.
            </p>
          </div>
          <span className="font-mono text-[10px] text-[#79a4ff] whitespace-nowrap">
            ki-quant-logit-blend-v1.2
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs text-[#9eb0cc]">
            <span>Market Ticker</span>
            <input
              required
              value={ticker}
              onChange={(e) => setTicker(e.target.value)}
              className="min-h-[42px] w-full rounded-lg border border-[#283750] bg-[#0d1524] px-3 text-xs text-[#e8edf8] font-mono"
            />
          </label>
          <label className="space-y-1 text-xs text-[#9eb0cc]">
            <span>Research Category</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ResearchCategory)}
              className="min-h-[42px] w-full rounded-lg border border-[#283750] bg-[#0d1524] px-3 text-xs text-[#e8edf8]"
            >
              {RESEARCH_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs text-[#9eb0cc] sm:col-span-2">
            <span>Contract Question / Event Title</span>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="min-h-[42px] w-full rounded-lg border border-[#283750] bg-[#0d1524] px-3 text-xs text-[#e8edf8]"
            />
          </label>
          <label className="space-y-1 text-xs text-[#9eb0cc]">
            <span>Prior / Base Rate (%) *</span>
            <input
              required
              type="number"
              step="0.1"
              min="0.1"
              max="99.9"
              value={priorBaseRatePct}
              onChange={(e) => setPriorBaseRatePct(e.target.value)}
              className="min-h-[42px] w-full rounded-lg border border-[#283750] bg-[#0d1524] px-3 text-xs text-[#e8edf8] font-mono"
            />
          </label>
          <label className="space-y-1 text-xs text-[#9eb0cc]">
            <span>Kalshi Market Implied (%)</span>
            <input
              type="number"
              step="0.1"
              min="0.1"
              max="99.9"
              value={marketImpliedPct}
              onChange={(e) => setMarketImpliedPct(e.target.value)}
              placeholder="Optional"
              className="min-h-[42px] w-full rounded-lg border border-[#283750] bg-[#0d1524] px-3 text-xs text-[#e8edf8] font-mono"
            />
          </label>
          <label className="space-y-1 text-xs text-[#9eb0cc]">
            <span>External Consensus (%)</span>
            <input
              type="number"
              step="0.1"
              min="0.1"
              max="99.9"
              value={externalConsensusPct}
              onChange={(e) => setExternalConsensusPct(e.target.value)}
              placeholder="Optional"
              className="min-h-[42px] w-full rounded-lg border border-[#283750] bg-[#0d1524] px-3 text-xs text-[#e8edf8] font-mono"
            />
          </label>
          <label className="space-y-1 text-xs text-[#9eb0cc]">
            <span>Effective Sample Size (n) &amp; Horizon</span>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min="5"
                max="5000"
                value={sampleSize}
                onChange={(e) => setSampleSize(e.target.value)}
                aria-label="Effective sample size"
                className="min-h-[42px] w-full rounded-lg border border-[#283750] bg-[#0d1524] px-2.5 text-xs text-[#e8edf8] font-mono"
              />
              <input
                value={horizon}
                onChange={(e) => setHorizon(e.target.value)}
                aria-label="Resolution horizon"
                className="min-h-[42px] w-full rounded-lg border border-[#283750] bg-[#0d1524] px-2.5 text-xs text-[#e8edf8] font-mono"
              />
            </div>
          </label>
        </div>

        {/* Deduplicated Evidence Signals */}
        <div className="space-y-2 border-t border-[#202d44] pt-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#d5e0f2]">
              Evidence Signals (Syndicate-Group Deduplicated)
            </span>
            <button
              type="button"
              onClick={addSignalRow}
              className="inline-flex min-h-[34px] items-center gap-1 rounded border border-[#2e405f] bg-[#162238] px-2.5 py-1 text-[11px] text-[#9ec0ff]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Signal</span>
            </button>
          </div>

          <div className="space-y-2">
            {signals.map((sig, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 gap-2 rounded-lg border border-[#212f46] bg-[#0d1524] p-2.5 sm:grid-cols-12"
              >
                <input
                  value={sig.sourceGroup}
                  onChange={(e) => {
                    const v = e.target.value;
                    setSignals((p) => p.map((s, i) => (i === idx ? { ...s, sourceGroup: v } : s)));
                  }}
                  placeholder="sourceGroup (e.g. ap-wire)"
                  aria-label={`Signal ${idx + 1} source group`}
                  className="min-h-[36px] rounded border border-[#26354d] bg-[#111a2a] px-2 text-[11px] font-mono text-[#c9d7ed] sm:col-span-3"
                />
                <input
                  value={sig.label}
                  onChange={(e) => {
                    const v = e.target.value;
                    setSignals((p) => p.map((s, i) => (i === idx ? { ...s, label: v } : s)));
                  }}
                  placeholder="Evidence description"
                  aria-label={`Signal ${idx + 1} description`}
                  className="min-h-[36px] rounded border border-[#26354d] bg-[#111a2a] px-2 text-[11px] text-[#e8edf8] sm:col-span-5"
                />
                <input
                  type="number"
                  step="0.1"
                  min="-1"
                  max="1"
                  value={sig.directionScore}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setSignals((p) =>
                      p.map((s, i) => (i === idx ? { ...s, directionScore: v } : s))
                    );
                  }}
                  aria-label={`Signal ${idx + 1} direction (-1 to +1)`}
                  title="Direction (-1 = NO, +1 = YES)"
                  className="min-h-[36px] rounded border border-[#26354d] bg-[#111a2a] px-2 text-[11px] font-mono text-[#e8edf8] sm:col-span-2"
                />
                <div className="flex items-center gap-1 sm:col-span-2">
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="1"
                    value={sig.weight}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setSignals((p) => p.map((s, i) => (i === idx ? { ...s, weight: v } : s)));
                    }}
                    aria-label={`Signal ${idx + 1} weight (0 to 1)`}
                    className="min-h-[36px] w-full rounded border border-[#26354d] bg-[#111a2a] px-2 text-[11px] font-mono text-[#e8edf8]"
                  />
                  <button
                    type="button"
                    aria-label={`Remove signal ${idx + 1}`}
                    onClick={() => setSignals((p) => p.filter((_, i) => i !== idx))}
                    className="min-h-[36px] min-w-[36px] grid place-items-center rounded border border-[#4a2b36] bg-[#24151c] text-[#f199a7]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <label className="block space-y-1 text-xs text-[#9eb0cc]">
          <span>Qualitative Evidence Notes &amp; Stored Citations</span>
          <textarea
            rows={3}
            value={evidenceNotes}
            onChange={(e) => setEvidenceNotes(e.target.value)}
            className="w-full rounded-lg border border-[#283750] bg-[#0d1524] p-3 text-xs text-[#e8edf8]"
          />
        </label>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={loadingQuant}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#527fe1] px-4 py-2 text-xs font-semibold text-white hover:bg-[#426fd0] whitespace-nowrap shrink-0"
          >
            <Calculator className="h-4 w-4" />
            <span>{loadingQuant ? 'Computing...' : 'Run Quantitative Model'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleRunGemini()}
            disabled={loadingGemini}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#4b3e82] bg-[#211d42] px-4 py-2 text-xs font-semibold text-[#d2c8ff] hover:bg-[#2b2654] whitespace-nowrap shrink-0"
          >
            <Brain className="h-4 w-4" />
            <span>{loadingGemini ? 'Synthesizing...' : 'Run Gemini Qualitative Synthesis'}</span>
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-lg border border-[#5b2936] bg-[#271219] p-3 text-xs text-[#fda4af]">
            {errorMsg}
          </div>
        )}
        {statusMessage && (
          <div className="rounded-lg border border-[#1f4d3d] bg-[#0d241c] p-3 text-xs text-[#34d399]">
            {statusMessage}
          </div>
        )}
      </form>

      {/* Right: Model Output & Gemini Qualitative Synthesis */}
      <div className="space-y-4 lg:col-span-5">
        <section className="rounded-xl border border-[#233047] bg-[#111a2a] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#eef3fc]">Quantitative Output</h3>
            <DataStateTag state={quantResult?.state ?? 'UNAVAILABLE'} />
          </div>

          {!quantResult ? (
            <p className="text-xs text-[#8b99b1]">
              Submit valid numeric inputs on the left to compute an auditable baseline probability and 90% uncertainty interval.
            </p>
          ) : quantResult.state === 'UNAVAILABLE' ? (
            <p className="text-xs text-[#fda4af]">{quantResult.unavailableReason}</p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border border-[#24334d] bg-[#0d1524] p-3">
                  <div className="text-[11px] text-[#8b99b1]">Model Probability</div>
                  <div className="mt-1 font-mono text-2xl font-semibold text-[#79a4ff] tabular-nums">
                    {quantResult.modelProbabilityPct}%
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-[#74849e] tabular-nums">
                    90% CI: {quantResult.uncertaintyLowPct}% – {quantResult.uncertaintyHighPct}%
                  </div>
                </div>

                <div className="rounded-lg border border-[#24334d] bg-[#0d1524] p-3">
                  <div className="text-[11px] text-[#8b99b1]">Edge vs Kalshi Market</div>
                  <div
                    className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                      (quantResult.edgeVsMarketPct ?? 0) >= 0 ? 'text-[#34d399]' : 'text-[#fda4af]'
                    }`}
                  >
                    {quantResult.edgeVsMarketPct !== null
                      ? `${quantResult.edgeVsMarketPct > 0 ? '+' : ''}${quantResult.edgeVsMarketPct} pp`
                      : 'N/A'}
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-[#74849e]">
                    Market: {quantResult.marketImpliedPct ?? 'N/A'}%
                  </div>
                </div>
              </div>

              <div className="space-y-1 font-mono text-[10px] text-[#7e8ea7]">
                <div>Snapshot Ref: {quantResult.snapshotRef}</div>
                <div>Uncertainty: {quantResult.uncertaintyMethod}</div>
                <div>
                  Deduplicated Evidence Groups: {quantResult.deduplicatedGroups.length}
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleSaveToLedger()}
                disabled={savingLedger}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-[#295343] bg-[#10291f] px-4 py-2 text-xs font-semibold text-[#58d8a6] hover:bg-[#143528]"
              >
                <Save className="h-4 w-4" />
                <span>{savingLedger ? 'Saving...' : 'Save Forecast to Immutable Ledger'}</span>
              </button>
            </>
          )}
        </section>

        <section className="rounded-xl border border-[#233047] bg-[#111a2a] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#eef3fc]">
                Gemini Qualitative Evidence Synthesis
              </h3>
              <p className="text-[11px] text-[#7e8ea7]">
                Separate from numeric calculation · Untrusted data sandboxed
              </p>
            </div>
            <DataStateTag state={geminiResult?.state ?? 'UNAVAILABLE'} />
          </div>

          {!geminiResult ? (
            <p className="text-xs text-[#8b99b1]">
              Click &ldquo;Run Gemini Qualitative Synthesis&rdquo; to analyze contradictions, assumptions, and Bull/Base/Bear scenarios using Gemini server-side.
            </p>
          ) : geminiResult.state === 'UNAVAILABLE' ? (
            <div className="rounded-lg border border-[#5b2936] bg-[#271219] p-3 text-xs text-[#fda4af]">
              {geminiResult.unavailableReason}
            </div>
          ) : (
            <div className="space-y-3 text-xs text-[#cbd6e8]">
              <p className="leading-relaxed">{geminiResult.summary}</p>
              <div>
                <div className="font-semibold text-[#79a4ff]">Model vs Market Explanation</div>
                <p className="mt-1 text-[#a8b7cf]">{geminiResult.modelVsMarketExplanation}</p>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <div className="rounded border border-[#223047] bg-[#0d1524] p-2.5">
                  <div className="font-mono text-[10px] text-[#34d399]">Bull Scenario</div>
                  <p className="mt-1 text-[11px] text-[#b4c2d8]">{geminiResult.scenarios.bull}</p>
                </div>
                <div className="rounded border border-[#223047] bg-[#0d1524] p-2.5">
                  <div className="font-mono text-[10px] text-[#79a4ff]">Base Scenario</div>
                  <p className="mt-1 text-[11px] text-[#b4c2d8]">{geminiResult.scenarios.base}</p>
                </div>
                <div className="rounded border border-[#223047] bg-[#0d1524] p-2.5">
                  <div className="font-mono text-[10px] text-[#fda4af]">Bear Scenario</div>
                  <p className="mt-1 text-[11px] text-[#b4c2d8]">{geminiResult.scenarios.bear}</p>
                </div>
              </div>
              {geminiResult.contradictionsAndGaps.length > 0 && (
                <div>
                  <div className="font-semibold text-[#fbbf24]">Contradictions &amp; Gaps</div>
                  <ul className="mt-1 list-disc pl-4 space-y-0.5 text-[11px] text-[#b4c2d8]">
                    {geminiResult.contradictionsAndGaps.map((g, i) => (
                      <li key={i}>{g}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

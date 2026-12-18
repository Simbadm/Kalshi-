import React, { useEffect, useState } from 'react';
import { ShieldAlert, Trophy } from 'lucide-react';
import type {
  NormalizedMarket,
  ProviderStatus,
  SportsGameState,
  SportsLeakageValidationResult,
  SportsOddsEvent,
} from '../types';
import { DataStateTag } from './DataStateTag';

interface SportsApiResponse {
  retrievedAt: string;
  oddsStatus: ProviderStatus;
  oddsEvents: SportsOddsEvent[];
  kalshiSportsMarkets: NormalizedMarket[];
  deepModelsGated: {
    pregameAdvancedStats: { state: 'LIVE' | 'CACHED' | 'UNAVAILABLE'; reason: string };
    livePlayByPlay: { state: 'LIVE' | 'CACHED' | 'UNAVAILABLE'; reason: string };
  };
}

export const SportsView: React.FC = () => {
  const [data, setData] = useState<SportsApiResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [mode, setMode] = useState<'PREGAME' | 'LIVE'>('PREGAME');
  const [gameState, setGameState] = useState<SportsGameState>('SCHEDULED');
  const [gameStartIso, setGameStartIso] = useState('2026-11-22T18:00:00Z');
  const [featureTimeIso, setFeatureTimeIso] = useState('2026-11-22T18:15:00Z');
  const [featureName, setFeatureName] = useState('first_quarter_epa_per_play');
  const [leakageResult, setLeakageResult] = useState<SportsLeakageValidationResult | null>(null);

  useEffect(() => {
    fetch('/api/sports')
      .then((r) => r.json())
      .then((json: SportsApiResponse) => setData(json))
      .finally(() => setLoading(false));
  }, []);

  const runLeakageCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/sports/validate-features', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode,
        gameStartTimeIso: gameStartIso,
        gameState,
        features: [{ featureName, effectiveAtIso: featureTimeIso }],
      }),
    });
    const json = (await res.json()) as SportsLeakageValidationResult;
    setLeakageResult(json);
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <section className="rounded-xl border border-[#25334a] bg-gradient-to-r from-[#13223b] to-[#1b1c39] p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-[#9eb0cc]">
              <Trophy className="h-4 w-4 text-[#79a4ff]" />
              <span>US-First Multi-Sport Intelligence &amp; Deep Prediction Gate</span>
            </div>
            <h2 className="text-xl font-bold text-[#eef3fc]">
              Schedules, Implied Odds, Pregame/Live Separation &amp; Settlement Rules
            </h2>
            <p className="max-w-2xl text-xs leading-relaxed text-[#9fb0c9]">
              Missing player stats, lineups, injuries, or play-by-play feeds are never fabricated. Deep sports prediction models stay gated until licensed feeds and walk-forward validation pass.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-2 shrink-0">
            <div className="flex items-center justify-between gap-4 rounded-lg border border-[#293852] bg-[#0d1524] px-3 py-2 text-xs">
              <span className="text-[#9fb0c9]">The Odds API</span>
              <DataStateTag state={data?.oddsStatus.state ?? 'UNAVAILABLE'} />
            </div>
            <div className="flex items-center justify-between gap-4 rounded-lg border border-[#293852] bg-[#0d1524] px-3 py-2 text-xs">
              <span className="text-[#9fb0c9]">SportsDataIO / Sportradar</span>
              <DataStateTag
                state={data?.deepModelsGated.pregameAdvancedStats.state ?? 'UNAVAILABLE'}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Licensed Feed & Sports Markets Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-[#233047] bg-[#111a2a] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#eef3fc]">
              Kalshi Sports Event Contracts
            </h3>
            <span className="font-mono text-xs text-[#79a4ff] tabular-nums">
              {data?.kalshiSportsMarkets.length ?? 0} active
            </span>
          </div>
          {loading ? (
            <p className="text-xs text-[#8b99b1]">Loading Kalshi sports markets...</p>
          ) : (data?.kalshiSportsMarkets.length ?? 0) === 0 ? (
            <p className="text-xs text-[#8b99b1]">
              No standalone non-combo sports markets returned in current Kalshi discovery batch.
            </p>
          ) : (
            <div className="divide-y divide-[#1e2a40]">
              {data!.kalshiSportsMarkets.slice(0, 8).map((m) => (
                <div key={m.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-[#e2eaf7]">{m.title}</div>
                    <div className="mt-0.5 font-mono text-[10px] text-[#74849e]">{m.ticker}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <DataStateTag state={m.provenance.state} />
                    <span className="font-mono text-xs font-semibold text-[#eef3fc] tabular-nums">
                      {m.yesProbability !== null ? `${(m.yesProbability * 100).toFixed(1)}%` : 'N/A'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-[#233047] bg-[#111a2a] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#eef3fc]">
              Licensed US Sportsbook Consensus (The Odds API)
            </h3>
            <DataStateTag state={data?.oddsStatus.state ?? 'UNAVAILABLE'} />
          </div>

          {!data?.oddsEvents || data.oddsEvents.length === 0 ? (
            <div className="rounded-lg border border-[#283750] bg-[#0d1524] p-4 space-y-2 text-xs text-[#9fb0c9]">
              <div className="font-medium text-[#fda4af]">
                {data?.oddsStatus.errorReason ?? 'Sportsbook odds feed unavailable.'}
              </div>
              <p className="text-[#7c8ba3]">
                Configure <code className="text-[#9ec0ff]">THE_ODDS_API_KEY</code>,{' '}
                <code className="text-[#9ec0ff]">SPORTSDATAIO_API_KEY</code>, and{' '}
                <code className="text-[#9ec0ff]">SPORTRADAR_API_KEY</code> on the server to unlock live no-vig US odds, injuries, lineups, and play-by-play win probability models.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#1e2a40]">
              {data.oddsEvents.slice(0, 8).map((ev) => (
                <div key={ev.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[#e2eaf7]">
                      {ev.awayTeam} @ {ev.homeTeam}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-[#74849e]">
                      {ev.sportLabel} · {ev.gameState} · {ev.bookmakersCount} books
                    </div>
                  </div>
                  <div className="text-right font-mono text-xs text-[#eef3fc] tabular-nums shrink-0">
                    Away {ev.awayImpliedProbPct ?? 'N/A'}% / Home {ev.homeImpliedProbPct ?? 'N/A'}%
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Leakage Boundary & Settlement Rules Validator (Milestone 5 Gate) */}
      <section className="rounded-xl border border-[#233047] bg-[#111a2a] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#eef3fc]">
              Pregame vs Live Leakage Boundary &amp; Settlement Rule Guard
            </h3>
            <p className="mt-0.5 text-xs text-[#8b99b1]">
              Verifies that pregame models strictly reject post-start features and surfaces sport-specific settlement rules (OT, Extra Innings, Postponed, Cancelled, Suspended).
            </p>
          </div>
          <ShieldAlert className="h-5 w-5 text-[#79a4ff]" />
        </div>

        <form onSubmit={runLeakageCheck} className="grid grid-cols-1 gap-3 md:grid-cols-5">
          <label className="space-y-1 text-xs text-[#9eb0cc]">
            <span>Model Mode</span>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as 'PREGAME' | 'LIVE')}
              className="min-h-[42px] w-full rounded-lg border border-[#283750] bg-[#0d1524] px-3 text-xs text-[#e8edf8]"
            >
              <option value="PREGAME">PREGAME (Strict Pre-Start)</option>
              <option value="LIVE">LIVE (In-Game State)</option>
            </select>
          </label>

          <label className="space-y-1 text-xs text-[#9eb0cc]">
            <span>Game State</span>
            <select
              value={gameState}
              onChange={(e) => setGameState(e.target.value as SportsGameState)}
              className="min-h-[42px] w-full rounded-lg border border-[#283750] bg-[#0d1524] px-3 text-xs text-[#e8edf8]"
            >
              <option value="SCHEDULED">SCHEDULED</option>
              <option value="IN_PROGRESS">IN_PROGRESS</option>
              <option value="OVERTIME">OVERTIME</option>
              <option value="EXTRA_INNINGS">EXTRA_INNINGS</option>
              <option value="FINAL">FINAL</option>
              <option value="POSTPONED">POSTPONED</option>
              <option value="CANCELLED">CANCELLED</option>
              <option value="SUSPENDED">SUSPENDED</option>
            </select>
          </label>

          <label className="space-y-1 text-xs text-[#9eb0cc]">
            <span>Game Start (UTC ISO)</span>
            <input
              value={gameStartIso}
              onChange={(e) => setGameStartIso(e.target.value)}
              className="min-h-[42px] w-full rounded-lg border border-[#283750] bg-[#0d1524] px-2.5 text-xs font-mono text-[#e8edf8]"
            />
          </label>

          <label className="space-y-1 text-xs text-[#9eb0cc]">
            <span>Feature Timestamp (UTC ISO)</span>
            <input
              value={featureTimeIso}
              onChange={(e) => setFeatureTimeIso(e.target.value)}
              className="min-h-[42px] w-full rounded-lg border border-[#283750] bg-[#0d1524] px-2.5 text-xs font-mono text-[#e8edf8]"
            />
          </label>

          <div className="flex items-end">
            <button
              type="submit"
              className="min-h-[42px] w-full rounded-lg bg-[#527fe1] px-3 text-xs font-semibold text-white hover:bg-[#436fd1]"
            >
              Validate Boundary
            </button>
          </div>
        </form>

        {leakageResult && (
          <div
            className={`rounded-lg border p-4 text-xs space-y-2 ${
              leakageResult.allowed
                ? 'border-[#1f4d3d] bg-[#0d241c] text-[#a7f3d0]'
                : 'border-[#5b2936] bg-[#271219] text-[#fecdd3]'
            }`}
          >
            <div className="font-semibold">
              {leakageResult.allowed
                ? `PASS: Feature timestamps valid for ${leakageResult.mode} model.`
                : `BLOCKED: ${leakageResult.violations[0]?.reason}`}
            </div>
            <div className="text-[#cbd6e8]">
              Settlement Rule Guidance: {leakageResult.settlementRuleGuidance}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};

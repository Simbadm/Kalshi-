import type { DataState } from '../../src/types.ts';
import { transitionDataState } from '../math/core.ts';

interface CacheEntry<T> {
  data: T;
  fetchedAtMs: number;
  retrievedAtIso: string;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
const inFlightRequests = new Map<string, Promise<FetchWithProvenanceResult<unknown>>>();

export interface FetchWithProvenanceResult<T> {
  data: T | null;
  state: DataState;
  retrievedAt: string;
  freshnessSeconds: number | null;
  errorReason: string | null;
}

export async function fetchJsonWithCache<T>(options: {
  cacheKey: string;
  url: string;
  ttlMs?: number;
  staleAfterMs?: number;
  timeoutMs?: number;
  maxBytes?: number;
  headers?: Record<string, string>;
  demoMode?: boolean;
}): Promise<FetchWithProvenanceResult<T>> {
  const ttlMs = options.ttlMs ?? 30_000;
  const staleAfterMs = options.staleAfterMs ?? 300_000;
  const timeoutMs = options.timeoutMs ?? 6_000;
  const maxBytes = options.maxBytes ?? 4_000_000;
  const demoMode = options.demoMode ?? false;
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const cached = memoryCache.get(options.cacheKey) as CacheEntry<T> | undefined;
  if (cached && nowMs - cached.fetchedAtMs <= ttlMs) {
    return {
      data: cached.data,
      state: 'CACHED',
      retrievedAt: cached.retrievedAtIso,
      freshnessSeconds: Math.round((nowMs - cached.fetchedAtMs) / 1000),
      errorReason: null,
    };
  }

  const existingInFlight = inFlightRequests.get(options.cacheKey);
  if (existingInFlight) {
    return (await existingInFlight) as FetchWithProvenanceResult<T>;
  }

  const work = (async (): Promise<FetchWithProvenanceResult<T>> => {
    try {
      const response = await fetch(options.url, {
        method: 'GET',
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          Accept: 'application/json',
          'User-Agent': 'KalshiIntelligenceResearch/1.0 (independent-research)',
          ...(options.headers ?? {}),
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
      }

      const text = await response.text();
      if (text.length > maxBytes) {
        throw new Error(`Upstream response exceeded ${(maxBytes / 1_000_000).toFixed(1)}MB safety limit`);
      }

      const parsed = JSON.parse(text) as T;
      memoryCache.set(options.cacheKey, {
        data: parsed,
        fetchedAtMs: nowMs,
        retrievedAtIso: nowIso,
      });

      return {
        data: parsed,
        state: 'LIVE',
        retrievedAt: nowIso,
        freshnessSeconds: 0,
        errorReason: null,
      };
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Upstream fetch error';
      if (cached) {
        const state = transitionDataState({
          fetchedAtMs: cached.fetchedAtMs,
          nowMs,
          ttlMs,
          staleAfterMs,
          isError: true,
          demoMode,
        });
        if (state === 'STALE' || state === 'CACHED') {
          return {
            data: cached.data,
            state: 'STALE',
            retrievedAt: cached.retrievedAtIso,
            freshnessSeconds: Math.round((nowMs - cached.fetchedAtMs) / 1000),
            errorReason: reason,
          };
        }
      }

      return {
        data: null,
        state: demoMode ? 'DEMO' : 'UNAVAILABLE',
        retrievedAt: nowIso,
        freshnessSeconds: null,
        errorReason: reason,
      };
    } finally {
      inFlightRequests.delete(options.cacheKey);
    }
  })();

  inFlightRequests.set(options.cacheKey, work as Promise<FetchWithProvenanceResult<unknown>>);
  return work;
}

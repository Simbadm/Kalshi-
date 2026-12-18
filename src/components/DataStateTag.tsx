import React from 'react';
import type { DataState } from '../types';

interface DataStateTagProps {
  state: DataState;
  detail?: string | null;
}

const STATE_STYLES: Record<DataState, string> = {
  LIVE: 'text-[#34d399] border-[#1f4d3d] bg-[#0d241c]',
  CACHED: 'text-[#93c5fd] border-[#29446b] bg-[#102038]',
  DEMO: 'text-[#fbbf24] border-[#5c4418] bg-[#291e0b]',
  STALE: 'text-[#f59e0b] border-[#593d18] bg-[#261b0c]',
  UNAVAILABLE: 'text-[#fda4af] border-[#5b2936] bg-[#271219]',
};

export const DataStateTag: React.FC<DataStateTagProps> = ({ state, detail }) => {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[10px] font-medium tracking-wide whitespace-nowrap shrink-0 ${STATE_STYLES[state]}`}
      title={detail ?? state}
    >
      <span>{state}</span>
    </span>
  );
};

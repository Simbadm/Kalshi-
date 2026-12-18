import React, { useEffect, useState } from 'react';
import { ExternalLink, RefreshCw } from 'lucide-react';
import type { CategoryFeedItem, ResearchCategory } from '../types';
import { RESEARCH_CATEGORIES } from '../types';
import { DataStateTag } from './DataStateTag';

export const FeedsView: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | ResearchCategory>('ALL');
  const [items, setItems] = useState<CategoryFeedItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadFeeds = async (cat: 'ALL' | ResearchCategory) => {
    setLoading(true);
    try {
      const qs = cat === 'ALL' ? '' : `?category=${encodeURIComponent(cat)}`;
      const res = await fetch(`/api/feeds${qs}`);
      const json = (await res.json()) as { items: CategoryFeedItem[] };
      setItems(json.items ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadFeeds(selectedCategory);
  }, [selectedCategory]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#eef3fc]">
            Nine-Category Official Research Feeds
          </h2>
          <p className="text-xs text-[#8b99b1]">
            Official macro, crypto, weather, and domain signals with effective timestamps and explicit unavailability where credentials are absent.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadFeeds(selectedCategory)}
          disabled={loading}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#2d3e5c] bg-[#142035] px-3 py-1.5 text-xs font-medium text-[#c5d7f7] whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Feeds</span>
        </button>
      </div>

      {/* Category Filter Buttons */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setSelectedCategory('ALL')}
          className={`min-h-[36px] rounded-md border px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
            selectedCategory === 'ALL'
              ? 'border-[#4a6da7] bg-[#1b2e4d] text-white'
              : 'border-[#233149] bg-[#0d1524] text-[#8b99b1] hover:text-white'
          }`}
        >
          All Categories
        </button>
        {RESEARCH_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`min-h-[36px] rounded-md border px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
              selectedCategory === cat
                ? 'border-[#4a6da7] bg-[#1b2e4d] text-white'
                : 'border-[#233149] bg-[#0d1524] text-[#8b99b1] hover:text-white'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Feed Cards Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <article
            key={item.id}
            className="flex flex-col justify-between rounded-xl border border-[#233047] bg-[#111a2a] p-4 space-y-3"
          >
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[11px] font-medium text-[#79a4ff]">{item.category}</span>
                <DataStateTag state={item.state} />
              </div>
              <h3 className="text-sm font-semibold text-[#eef3fc]">{item.title}</h3>
              <div className="font-mono text-xl font-semibold text-[#e8edf8] tabular-nums">
                {item.metricValue}
              </div>
              <div className="font-mono text-[11px] text-[#8b99b1]">{item.metricUnit}</div>
              <p className="text-xs leading-relaxed text-[#8b99b1]">{item.note}</p>
            </div>

            <div className="flex items-center justify-between border-t border-[#1e2a40] pt-3 text-[10px] font-mono text-[#73839c]">
              <span>
                {item.sourceName} · {item.effectiveAt ?? 'No release ts'}
              </span>
              {item.url && (
                <a
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Source link for ${item.title}`}
                  className="text-[#79a4ff] hover:text-white"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};

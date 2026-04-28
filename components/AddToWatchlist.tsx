'use client';

import { useEffect, useState } from 'react';
import { Star } from 'lucide-react';

const STORAGE_KEY = 'stocksense_watchlist';

export default function AddToWatchlist({ ticker }: { ticker: string }) {
  const [inList, setInList] = useState(false);

  useEffect(() => {
    const saved: string[] = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    setInList(saved.includes(ticker));
  }, [ticker]);

  function toggle() {
    const saved: string[] = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    const next = inList ? saved.filter((t) => t !== ticker) : [...saved, ticker];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setInList(!inList);
  }

  return (
    <button
      onClick={toggle}
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
        inList
          ? 'bg-accent/10 border-accent/40 text-accent'
          : 'bg-surface border-border text-muted hover:border-accent/40 hover:text-accent'
      }`}
      title={inList ? 'Remove from watchlist' : 'Add to watchlist'}
    >
      <Star className={`w-3.5 h-3.5 ${inList ? 'fill-accent' : ''}`} />
      {inList ? 'In Watchlist' : 'Add to Watchlist'}
    </button>
  );
}

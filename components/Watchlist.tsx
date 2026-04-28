'use client';

import { useEffect, useState } from 'react';
import { Star, PlusCircle } from 'lucide-react';
import WatchlistCard from './WatchlistCard';
import SearchBar from './SearchBar';

const STORAGE_KEY = 'stocksense_watchlist';
const DEFAULT_TICKERS = ['RELIANCE.NS', 'TCS.NS', 'INFY.NS', 'HDFCBANK.NS'];

export default function Watchlist() {
  const [tickers, setTickers] = useState<string[]>([]);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    setTickers(saved ? JSON.parse(saved) : DEFAULT_TICKERS);
    setMounted(true);
  }, []);

  useEffect(() => {
    if (mounted) localStorage.setItem(STORAGE_KEY, JSON.stringify(tickers));
  }, [tickers, mounted]);

  function removeTicker(ticker: string) {
    setTickers((prev) => prev.filter((t) => t !== ticker));
  }

  if (!mounted) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="bg-surface border border-border rounded-xl p-4 h-36 animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-2">
          <Star className="w-5 h-5 text-accent" />
          <h2 className="text-lg font-semibold text-white">My Watchlist</h2>
          <span className="text-xs text-muted bg-border px-2 py-0.5 rounded-full">{tickers.length} stocks</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted">
          <PlusCircle className="w-4 h-4" />
          Search a stock above and click it to add to watchlist
        </div>
      </div>

      {tickers.length === 0 ? (
        <div className="border border-dashed border-border rounded-xl p-12 text-center">
          <Star className="w-10 h-10 text-muted mx-auto mb-3" />
          <p className="text-muted">Your watchlist is empty</p>
          <p className="text-sm text-muted mt-1">Search for a stock above to get started</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {tickers.map((ticker) => (
            <WatchlistCard key={ticker} ticker={ticker} onRemove={removeTicker} />
          ))}
        </div>
      )}
    </div>
  );
}

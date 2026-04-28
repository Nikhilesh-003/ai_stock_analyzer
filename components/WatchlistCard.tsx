'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { TrendingUp, TrendingDown, X } from 'lucide-react';
import type { StockMetrics } from '@/lib/yahoo-finance';

interface Props {
  ticker: string;
  onRemove: (ticker: string) => void;
}

export default function WatchlistCard({ ticker, onRemove }: Props) {
  const [metrics, setMetrics] = useState<StockMetrics | null>(null);
  const [error, setError] = useState(false);
  const router = useRouter();

  useEffect(() => {
    fetch(`/api/stock/metrics?ticker=${encodeURIComponent(ticker)}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.error) setError(true);
        else setMetrics(data);
      })
      .catch(() => setError(true));
  }, [ticker]);

  const isUp = (metrics?.changePercent ?? 0) >= 0;

  return (
    <div
      className="bg-surface border border-border rounded-xl p-4 cursor-pointer hover:border-accent/50 transition-colors relative group"
      onClick={() => router.push(`/stock/${encodeURIComponent(ticker)}`)}
    >
      <button
        className="absolute top-3 right-3 text-muted hover:text-sell opacity-0 group-hover:opacity-100 transition-opacity z-10"
        onClick={(e) => { e.stopPropagation(); onRemove(ticker); }}
        title="Remove from watchlist"
      >
        <X className="w-4 h-4" />
      </button>

      {error ? (
        <div className="text-muted text-sm">Failed to load {ticker}</div>
      ) : !metrics ? (
        <div className="animate-pulse space-y-2">
          <div className="h-4 bg-border rounded w-24" />
          <div className="h-6 bg-border rounded w-32" />
          <div className="h-4 bg-border rounded w-16" />
        </div>
      ) : (
        <>
          <div className="flex items-start justify-between mb-3">
            <div>
              <div className="font-semibold text-white text-sm">{ticker.replace('.NS', '').replace('.BO', '')}</div>
              <div className="text-xs text-muted truncate max-w-[140px]">{metrics.name}</div>
            </div>
            <div className={`flex items-center gap-1 text-xs font-medium ${isUp ? 'text-buy' : 'text-sell'}`}>
              {isUp ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
              {isUp ? '+' : ''}{(metrics.changePercent * 100).toFixed(2)}%
            </div>
          </div>

          <div className="text-xl font-bold font-mono text-white">
            {metrics.currency === 'INR' ? '₹' : '$'}{metrics.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </div>
          <div className={`text-xs mt-1 ${isUp ? 'text-buy' : 'text-sell'}`}>
            {isUp ? '+' : ''}{metrics.change.toFixed(2)} today
          </div>

          <div className="mt-3 pt-3 border-t border-border grid grid-cols-2 gap-2 text-xs">
            <div>
              <span className="text-muted">P/E</span>
              <span className="ml-1 text-white font-mono">{metrics.pe?.toFixed(1) ?? '–'}</span>
            </div>
            <div>
              <span className="text-muted">P/B</span>
              <span className="ml-1 text-white font-mono">{metrics.pb?.toFixed(2) ?? '–'}</span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

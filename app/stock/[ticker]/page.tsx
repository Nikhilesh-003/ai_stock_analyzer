import { Suspense } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ArrowLeft, TrendingUp, TrendingDown, ExternalLink, AlertCircle, Search } from 'lucide-react';
import { getMetrics, resolveNSETicker } from '@/lib/yahoo-finance';
import MetricsTable from '@/components/MetricsTable';
import AIAnalysis from '@/components/AIAnalysis';
import AddToWatchlist from '@/components/AddToWatchlist';
import StockChat from '@/components/StockChat';

const CandlestickChart = dynamic(() => import('@/components/CandlestickChart'), {
  ssr: false,
  loading: () => (
    <div className="bg-surface border border-border rounded-xl h-[540px] flex items-center justify-center">
      <div className="text-muted text-sm animate-pulse">Loading chart…</div>
    </div>
  ),
});

interface Props {
  params: { ticker: string };
}

export async function generateMetadata({ params }: Props) {
  const ticker = decodeURIComponent(params.ticker);
  return { title: `${ticker} Analysis — StockSense` };
}

function ErrorState({ ticker, reason }: { ticker: string; reason: string }) {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-sm text-muted">
        <Link href="/" className="hover:text-white transition-colors flex items-center gap-1">
          <ArrowLeft className="w-4 h-4" /> Home
        </Link>
        <span>/</span>
        <span className="text-white">{ticker}</span>
      </div>

      <div className="bg-surface border border-border rounded-xl p-10 flex flex-col items-center text-center gap-4">
        <AlertCircle className="w-10 h-10 text-sell" />
        <div>
          <h2 className="text-lg font-semibold text-white mb-1">Could not load data for <span className="font-mono text-accent">{ticker}</span></h2>
          <p className="text-sm text-muted max-w-md">{reason}</p>
        </div>

        <div className="bg-bg border border-border rounded-lg px-4 py-3 text-xs text-muted max-w-md">
          <p className="font-medium text-white mb-1">Tips:</p>
          <ul className="space-y-1 text-left list-disc list-inside">
            <li>Try searching the parent company instead (e.g. <span className="text-accent">TATAMOTORS</span> instead of a subsidiary)</li>
            <li>For NSE stocks add <span className="text-accent">.NS</span> — for BSE add <span className="text-accent">.BO</span></li>
            <li>Some subsidiaries or DVR shares have limited data on Yahoo Finance</li>
          </ul>
        </div>

        <Link
          href="/"
          className="flex items-center gap-2 px-4 py-2 bg-accent text-bg rounded-lg text-sm font-medium hover:bg-accent/90 transition-colors"
        >
          <Search className="w-4 h-4" /> Search another stock
        </Link>
      </div>
    </div>
  );
}

export default async function StockPage({ params }: Props) {
  const rawTicker = decodeURIComponent(params.ticker);
  const ticker = resolveNSETicker(rawTicker);

  let metrics;
  let errorReason: string | null = null;

  try {
    metrics = await getMetrics(ticker);
    if (!metrics.price || metrics.price === 0) {
      errorReason = `Yahoo Finance returned empty price data for "${ticker}". This ticker may be a subsidiary, DVR share, or unlisted entity with limited data.`;
    }
  } catch (e) {
    errorReason = `Yahoo Finance could not find data for "${ticker}". ${String(e).replace('Error: ', '')}`;
  }

  if (errorReason || !metrics) {
    return <ErrorState ticker={ticker} reason={errorReason ?? 'Unknown error'} />;
  }

  const isUp = metrics.changePercent >= 0;
  const currSymbol = metrics.currency === 'INR' ? '₹' : '$';
  const displayTicker = ticker.replace('.NS', '').replace('.BO', '');

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-muted">
        <Link href="/" className="hover:text-white transition-colors flex items-center gap-1">
          <ArrowLeft className="w-4 h-4" /> Home
        </Link>
        <span>/</span>
        <span className="text-white">{ticker}</span>
      </div>

      {/* Stock header */}
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold text-white">{displayTicker}</h1>
            <span className="text-xs bg-border text-muted px-2 py-0.5 rounded font-mono">{ticker}</span>
            <AddToWatchlist ticker={ticker} />
          </div>
          <div className="text-sm text-muted">{metrics.name}</div>
        </div>

        <div className="text-right space-y-1">
          <div className="text-3xl font-bold font-mono text-white">
            {currSymbol}{metrics.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </div>
          <div className={`flex items-center gap-1.5 justify-end text-sm font-medium ${isUp ? 'text-buy' : 'text-sell'}`}>
            {isUp ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
            {isUp ? '+' : ''}{metrics.change.toFixed(2)} ({isUp ? '+' : ''}{(metrics.changePercent * 100).toFixed(2)}%)
          </div>
          <div className="text-xs text-muted">
            52W: {currSymbol}{metrics.low52w?.toFixed(2) ?? '–'} – {currSymbol}{metrics.high52w?.toFixed(2) ?? '–'}
          </div>
        </div>
      </div>

      {/* Chart */}
      <Suspense fallback={<div className="h-[540px] bg-surface rounded-xl animate-pulse" />}>
        <CandlestickChart ticker={ticker} />
      </Suspense>

      {/* Chart legend explanation */}
      <div className="bg-surface border border-border rounded-xl p-4">
        <h3 className="text-sm font-semibold text-white mb-3">Understanding the Chart Lines</h3>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs text-muted">
          <div className="flex items-start gap-2">
            <span className="w-4 h-0.5 bg-buy mt-1.5 flex-shrink-0" />
            <div><span className="text-buy font-medium">Support (S)</span> — A price floor where the stock has historically bounced back up. Like the ground floor of a building. Stronger support = starred (★).</div>
          </div>
          <div className="flex items-start gap-2">
            <span className="w-4 h-0.5 bg-sell mt-1.5 flex-shrink-0" />
            <div><span className="text-sell font-medium">Resistance (R)</span> — A price ceiling where the stock has historically faced selling pressure. Like the ceiling of a room. Stronger = starred (★).</div>
          </div>
          <div className="flex items-start gap-2">
            <span className="w-4 h-0.5 bg-buy/60 mt-1.5 flex-shrink-0 border-dashed border-t border-buy" />
            <div><span className="text-buy font-medium">Buy Zone</span> — The price range where buying has historically offered good value. Dotted green band on the chart.</div>
          </div>
          <div className="flex items-start gap-2">
            <span className="w-4 h-0.5 bg-sell/60 mt-1.5 flex-shrink-0" />
            <div><span className="text-sell font-medium">Sell Zone</span> — The price range where taking profits has historically been rewarding. Dotted red band on the chart.</div>
          </div>
        </div>
      </div>

      {/* Metrics */}
      <MetricsTable metrics={metrics} />

      {/* Smart Analysis */}
      <AIAnalysis ticker={ticker} />

      {/* Q&A Chat */}
      <StockChat ticker={ticker} metrics={metrics} />

      {/* Disclaimer */}
      <div className="text-center text-xs text-muted pb-4">
        Data from Yahoo Finance (15–20 min delay) •{' '}
        <a
          href={`https://finance.yahoo.com/quote/${ticker}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-0.5 hover:text-accent transition-colors"
        >
          View on Yahoo Finance <ExternalLink className="w-3 h-3" />
        </a>
        {' '}• Not financial advice
      </div>
    </div>
  );
}

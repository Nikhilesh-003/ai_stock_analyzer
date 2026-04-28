import type { StockMetrics } from '@/lib/yahoo-finance';
import { formatCurrency } from '@/lib/yahoo-finance';

interface Props {
  metrics: StockMetrics;
}

function MetricRow({
  label,
  value,
  tooltip,
  highlight,
}: {
  label: string;
  value: string;
  tooltip: string;
  highlight?: 'good' | 'bad' | 'neutral';
}) {
  const color =
    highlight === 'good' ? 'text-buy' : highlight === 'bad' ? 'text-sell' : 'text-white';
  return (
    <div className="metric-card group relative">
      <div className="text-xs text-muted">{label}</div>
      <div className={`text-base font-semibold font-mono ${color}`}>{value}</div>
      <div className="absolute bottom-full left-0 mb-2 hidden group-hover:block z-20 bg-gray-900 border border-border text-xs text-muted rounded-lg px-3 py-2 max-w-[220px] shadow-xl leading-relaxed pointer-events-none">
        {tooltip}
      </div>
    </div>
  );
}

type Highlight = 'good' | 'bad' | 'neutral';

function getHighlight(value: number | null, goodBelow?: number, badAbove?: number): Highlight {
  if (value == null) return 'neutral';
  if (goodBelow != null && value < goodBelow) return 'good';
  if (badAbove != null && value > badAbove) return 'bad';
  return 'neutral';
}

export default function MetricsTable({ metrics }: Props) {
  const c = metrics.currency === 'INR' ? '₹' : '$';
  const pct = (v: number | null) => (v != null ? `${(v * 100).toFixed(2)}%` : 'N/A');

  const rows: Array<{ label: string; value: string; tooltip: string; highlight?: Highlight }> = [
    {
      label: 'P/E Ratio',
      value: metrics.pe?.toFixed(2) ?? 'N/A',
      tooltip: 'Price-to-Earnings: how many rupees you pay for every ₹1 of profit. Lower = cheaper. Think of it as how many years of earnings you are buying.',
      highlight: getHighlight(metrics.pe, 20, 40),
    },
    {
      label: 'P/B Ratio',
      value: metrics.pb?.toFixed(2) ?? 'N/A',
      tooltip: 'Price-to-Book: compares market price to the company\'s accounting value. Below 1 often means undervalued.',
      highlight: getHighlight(metrics.pb, 1.5, 5),
    },
    {
      label: 'EPS',
      value: metrics.eps != null ? `${c}${metrics.eps.toFixed(2)}` : 'N/A',
      tooltip: 'Earnings Per Share: profit divided by number of shares. Higher EPS = more profit per share you own.',
      highlight: getHighlight(metrics.eps, undefined, 0),
    },
    {
      label: 'Dividend Yield',
      value: pct(metrics.dividendYield),
      tooltip: 'Annual dividend paid divided by current price. Like earning interest on your stock. Higher = more passive income.',
      highlight: metrics.dividendYield != null && metrics.dividendYield > 0.01 ? 'good' : 'neutral',
    },
    {
      label: 'Market Cap',
      value: formatCurrency(metrics.marketCap, metrics.currency),
      tooltip: 'Total value of the company = price × number of shares. Large-cap (>₹20,000 Cr) are generally safer bets.',
      highlight: 'neutral' as const,
    },
    {
      label: 'ROE',
      value: pct(metrics.roe),
      tooltip: 'Return on Equity: how efficiently the company uses shareholders\' money to generate profit. Above 15% is generally healthy.',
      highlight: getHighlight(metrics.roe != null ? metrics.roe * 100 : null, undefined, 0) === 'bad'
        ? 'bad'
        : metrics.roe != null && metrics.roe > 0.15 ? 'good' : 'neutral',
    },
    {
      label: 'Debt / Equity',
      value: metrics.debtToEquity?.toFixed(2) ?? 'N/A',
      tooltip: 'How much debt the company has vs equity. Below 1 is healthy. Very high D/E means high financial risk.',
      highlight: getHighlight(metrics.debtToEquity, 0.5, 2),
    },
    {
      label: 'Beta',
      value: metrics.beta?.toFixed(2) ?? 'N/A',
      tooltip: 'Measures how volatile the stock is compared to the market. Beta=1 moves with market. >1 more volatile. <1 more stable.',
      highlight: 'neutral' as const,
    },
    {
      label: '52W High',
      value: metrics.high52w != null ? `${c}${metrics.high52w.toFixed(2)}` : 'N/A',
      tooltip: 'Highest price in the last 52 weeks. If current price is near the high, the stock may face resistance.',
      highlight: 'neutral' as const,
    },
    {
      label: '52W Low',
      value: metrics.low52w != null ? `${c}${metrics.low52w.toFixed(2)}` : 'N/A',
      tooltip: 'Lowest price in the last 52 weeks. If current price is near the low, it could be an entry opportunity (or a falling knife — check fundamentals first!).',
      highlight: 'neutral' as const,
    },
    {
      label: 'Gross Margin',
      value: pct(metrics.grossMargins),
      tooltip: 'Gross Margin = (Revenue - Cost of Goods) / Revenue. Higher % means the company keeps more from each sale.',
      highlight: getHighlight(metrics.grossMargins != null ? metrics.grossMargins * 100 : null, undefined, 0) === 'bad'
        ? 'bad'
        : metrics.grossMargins != null && metrics.grossMargins > 0.2 ? 'good' : 'neutral',
    },
    {
      label: 'Operating Margin',
      value: pct(metrics.operatingMargins),
      tooltip: 'Operating Margin = Operating Profit / Revenue. Shows how efficiently the company runs its core business.',
      highlight: metrics.operatingMargins != null && metrics.operatingMargins > 0.1 ? 'good' : 'neutral',
    },
  ];

  return (
    <div>
      <h2 className="text-base font-semibold text-white mb-3">Key Metrics <span className="text-xs font-normal text-muted">(hover for explanation)</span></h2>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
        {rows.map((r) => (
          <MetricRow key={r.label} {...r} />
        ))}
      </div>
    </div>
  );
}

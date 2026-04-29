import type { StockMetrics } from '@/lib/yahoo-finance';
import { formatCurrency } from '@/lib/yahoo-finance';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

type Highlight = 'good' | 'bad' | 'neutral';

function getHighlight(value: number | null, goodBelow?: number, badAbove?: number): Highlight {
  if (value == null) return 'neutral';
  if (goodBelow != null && value < goodBelow) return 'good';
  if (badAbove != null && value > badAbove) return 'bad';
  return 'neutral';
}

function PEComparison({ stockPE, industryPE }: { stockPE: number | null; industryPE: number | null }) {
  if (!stockPE) return <span className="font-mono text-white">N/A</span>;
  if (!industryPE) return <span className="font-mono text-white">{stockPE.toFixed(1)}</span>;

  const diff = stockPE - industryPE;
  const pct = Math.abs((diff / industryPE) * 100).toFixed(0);
  const isAbove = diff > 0;
  const isSignificant = Math.abs(diff) > industryPE * 0.1;

  return (
    <div className="space-y-1">
      <div className="font-mono text-white font-semibold">{stockPE.toFixed(1)}</div>
      {isSignificant && (
        <div className={`flex items-center gap-1 text-xs ${isAbove ? 'text-sell' : 'text-buy'}`}>
          {isAbove ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
          {isAbove ? '+' : '-'}{pct}% vs sector avg {industryPE.toFixed(1)}
        </div>
      )}
      {!isSignificant && (
        <div className="flex items-center gap-1 text-xs text-muted">
          <Minus className="w-3 h-3" />
          In line with sector {industryPE.toFixed(1)}
        </div>
      )}
    </div>
  );
}

interface MetricCardProps {
  label: string;
  value: string | React.ReactNode;
  tooltip: string;
  highlight?: Highlight;
  subtext?: string;
}

function MetricCard({ label, value, tooltip, highlight, subtext }: MetricCardProps) {
  const color = highlight === 'good' ? 'text-buy' : highlight === 'bad' ? 'text-sell' : 'text-white';
  return (
    <div className="metric-card group relative">
      <div className="text-xs text-muted">{label}</div>
      <div className={`text-base font-semibold ${color}`}>{value}</div>
      {subtext && <div className="text-xs text-muted">{subtext}</div>}
      <div className="absolute bottom-full left-0 mb-2 hidden group-hover:block z-20 bg-gray-900 border border-border text-xs text-muted rounded-lg px-3 py-2 max-w-[220px] shadow-xl leading-relaxed pointer-events-none whitespace-normal">
        {tooltip}
      </div>
    </div>
  );
}

export default function MetricsTable({ metrics }: { metrics: StockMetrics }) {
  const c = metrics.currency === 'INR' ? '₹' : '$';
  const pct = (v: number | null) => (v != null ? `${(v * 100).toFixed(2)}%` : 'N/A');

  const rows: Array<MetricCardProps & { key: string }> = [
    {
      key: 'pe',
      label: 'P/E Ratio',
      value: <PEComparison stockPE={metrics.pe} industryPE={metrics.industryPE} />,
      tooltip: 'Price-to-Earnings: how many rupees you pay for ₹1 of profit. Lower = cheaper. Think of it as how many years of earnings you are buying.',
      highlight: getHighlight(metrics.pe, 20, 40),
    },
    {
      key: 'pb',
      label: 'P/B Ratio',
      value: metrics.pb?.toFixed(2) ?? 'N/A',
      tooltip: 'Price-to-Book: compares market price to the company\'s book value. Below 1 often means undervalued. Above 5 may mean overvalued.',
      highlight: getHighlight(metrics.pb, 1.5, 5),
    },
    {
      key: 'eps',
      label: 'EPS (TTM)',
      value: metrics.eps != null ? `${c}${metrics.eps.toFixed(2)}` : 'N/A',
      tooltip: 'Earnings Per Share: total profit divided by shares. Higher and growing EPS = company is making more money per share you own.',
      highlight: metrics.eps != null && metrics.eps > 0 ? 'good' : metrics.eps != null && metrics.eps < 0 ? 'bad' : 'neutral',
    },
    {
      key: 'dividendYield',
      label: 'Div. Yield',
      value: pct(metrics.dividendYield),
      tooltip: 'Annual dividend paid as % of current price — like earning interest on your stock. >2% is considered decent for income investors.',
      highlight: metrics.dividendYield != null && metrics.dividendYield > 0.015 ? 'good' : 'neutral',
    },
    {
      key: 'marketCap',
      label: 'Market Cap',
      value: formatCurrency(metrics.marketCap, metrics.currency),
      tooltip: 'Total market value = price × shares outstanding. Large-cap (>₹20,000 Cr) companies are generally more stable.',
      highlight: 'neutral',
    },
    {
      key: 'roe',
      label: 'ROE',
      value: pct(metrics.roe),
      tooltip: 'Return on Equity: how efficiently shareholders\' money generates profit. >15% is healthy. Like a savings account — higher rate = better.',
      highlight: metrics.roe != null
        ? metrics.roe > 0.15 ? 'good' : metrics.roe < 0 ? 'bad' : 'neutral'
        : 'neutral',
    },
    {
      key: 'roce',
      label: 'ROCE',
      value: metrics.roce != null ? `${metrics.roce.toFixed(2)}%` : 'N/A',
      tooltip: 'Return on Capital Employed: efficiency of total capital (debt + equity). >15% is good. More comprehensive than ROE.',
      highlight: metrics.roce != null
        ? metrics.roce > 15 ? 'good' : metrics.roce < 8 ? 'bad' : 'neutral'
        : 'neutral',
    },
    {
      key: 'de',
      label: 'Debt / Equity',
      value: metrics.debtToEquity?.toFixed(2) ?? 'N/A',
      tooltip: 'How much borrowed money vs shareholder money. <0.5 = low debt (safer). >2 = high debt (risky). Think of it like a home loan-to-own ratio.',
      highlight: getHighlight(metrics.debtToEquity, 0.5, 2),
    },
    {
      key: '52h',
      label: '52W High',
      value: metrics.high52w != null ? `${c}${metrics.high52w.toFixed(2)}` : 'N/A',
      tooltip: 'Highest price in last 52 weeks. If current price is near this, the stock may face strong resistance here.',
      highlight: 'neutral',
    },
    {
      key: '52l',
      label: '52W Low',
      value: metrics.low52w != null ? `${c}${metrics.low52w.toFixed(2)}` : 'N/A',
      tooltip: 'Lowest price in last 52 weeks. Near the low can be a bargain entry — or a warning sign. Always check fundamentals first.',
      highlight: 'neutral',
    },
    {
      key: 'cr',
      label: 'Current Ratio',
      value: metrics.currentRatio?.toFixed(2) ?? 'N/A',
      tooltip: 'Current Assets / Current Liabilities. >1.5 means the company can comfortably pay short-term bills. <1 is a warning sign.',
      highlight: getHighlight(metrics.currentRatio, undefined, 0.9) === 'bad'
        ? 'bad'
        : metrics.currentRatio != null && metrics.currentRatio > 1.5 ? 'good' : 'neutral',
    },
    {
      key: 'divpct',
      label: metrics.industryPE ? 'Sector P/E' : 'EPS Growth',
      value: metrics.industryPE ? metrics.industryPE.toFixed(1) : 'N/A',
      tooltip: metrics.industryPE
        ? 'Industry/sector average P/E ratio. Compare with the stock P/E to see if this stock is cheap or expensive vs peers.'
        : 'Sector P/E data not available for this ticker.',
      highlight: 'neutral',
    },
  ];

  return (
    <div>
      <h2 className="text-base font-semibold text-white mb-3">
        Key Metrics
        <span className="text-xs font-normal text-muted ml-2">(hover any metric for explanation)</span>
      </h2>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
        {rows.map((r) => (
          <MetricCard key={r.key} label={r.label} value={r.value} tooltip={r.tooltip} highlight={r.highlight} />
        ))}
      </div>
    </div>
  );
}

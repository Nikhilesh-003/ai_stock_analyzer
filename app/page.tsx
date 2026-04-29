import SearchBar from '@/components/SearchBar';
import Watchlist from '@/components/Watchlist';
import { TrendingUp, BarChart2, Brain, Shield } from 'lucide-react';

export default function HomePage() {
  return (
    <div className="space-y-10">
      {/* Hero */}
      <div className="text-center py-10 space-y-4">
        <div className="inline-flex items-center gap-2 text-xs bg-accent/10 text-accent border border-accent/20 rounded-full px-3 py-1">
          <Brain className="w-3.5 h-3.5" />
          NSE · BSE · Free · No account needed
        </div>
        <h1 className="text-3xl sm:text-4xl font-bold text-white">
          Serious Stock Analysis<br />
          <span className="text-accent">For Every Investor</span>
        </h1>
        <p className="text-muted max-w-lg mx-auto text-sm">
          Enter any NSE/BSE stock to get interactive candlestick charts, support & resistance zones,
          sector-benchmarked metrics, and plain-English analysis — built for beginners and serious investors alike.
        </p>
        <div className="flex justify-center pt-2">
          <SearchBar />
        </div>
      </div>

      {/* Feature pills */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { icon: BarChart2, label: 'Candlestick Charts', desc: 'Interactive charts with 7 time periods' },
          { icon: TrendingUp, label: 'Buy & Sell Zones', desc: 'AI-identified optimal entry/exit points' },
          { icon: Brain, label: 'Smart Analysis Engine', desc: 'Sector-benchmarked metrics + Q&A chat' },
          { icon: Shield, label: 'Key Metrics', desc: 'PE vs sector avg, ROE, D/E & more' },
        ].map(({ icon: Icon, label, desc }) => (
          <div key={label} className="bg-surface border border-border rounded-xl p-4 space-y-1.5">
            <Icon className="w-5 h-5 text-accent" />
            <div className="text-sm font-medium text-white">{label}</div>
            <div className="text-xs text-muted">{desc}</div>
          </div>
        ))}
      </div>

      {/* Watchlist */}
      <Watchlist />

      {/* Quick guide */}
      <div className="bg-surface border border-border rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-white">How to use StockSense</h2>
        <div className="grid gap-4 sm:grid-cols-3 text-sm">
          {[
            { step: '1', title: 'Search a stock', body: 'Type any NSE stock name or ticker (e.g. RELIANCE, INFY, TCS) in the search bar above.' },
            { step: '2', title: 'Read the chart', body: 'Green lines = support (buy zones). Red lines = resistance (sell zones). Dotted lines mark the exact buy/sell ranges.' },
            { step: '3', title: 'Follow the AI guidance', body: 'Scroll below the chart for plain-English analysis of what to do, why, and for how long to hold.' },
          ].map(({ step, title, body }) => (
            <div key={step} className="flex gap-3">
              <div className="w-7 h-7 rounded-full bg-accent/10 border border-accent/30 text-accent text-sm font-bold flex items-center justify-center flex-shrink-0">
                {step}
              </div>
              <div>
                <div className="font-medium text-white">{title}</div>
                <div className="text-muted mt-0.5 leading-relaxed">{body}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

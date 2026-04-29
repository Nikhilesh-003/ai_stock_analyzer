'use client';

import { useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, Loader2 } from 'lucide-react';
import type { SRLevel, Zone } from '@/lib/technical-analysis';
import type { StockMetrics } from '@/lib/yahoo-finance';

interface Props {
  ticker: string;
  metrics: StockMetrics;
}

interface Message {
  role: 'user' | 'assistant';
  text: string;
}

interface AnalysisData {
  levels: SRLevel[];
  buyZone: Zone | null;
  sellZone: Zone | null;
}

const QUICK_QUESTIONS = [
  'Should I buy now?',
  'What is the price target?',
  'Is it overvalued?',
  'What is the dividend?',
  'Where is the support?',
];

// ── Rule-based answer engine ──────────────────────────────────────────────

function answer(q: string, metrics: StockMetrics, data: AnalysisData): string {
  const lower = q.toLowerCase();
  const cs = metrics.currency === 'INR' ? '₹' : '$';
  const { levels, buyZone, sellZone } = data;
  const supports = levels.filter((l) => l.type === 'support').sort((a, b) => b.price - a.price);
  const resistances = levels.filter((l) => l.type === 'resistance').sort((a, b) => a.price - b.price);
  const price = metrics.price;

  // "What if it drops/falls/reaches ₹X?"
  const priceMatch = lower.match(/(?:drops?|falls?|reaches?|goes?\s+to|at|price\s+of)\s+(?:₹|rs\.?|inr)?\s*(\d[\d,.]*)/i);
  if (priceMatch) {
    const target = parseFloat(priceMatch[1].replace(/,/g, ''));
    const nearSupport = supports.find((s) => Math.abs(s.price - target) / target < 0.03);
    const inBuy = buyZone && target >= buyZone.lower && target <= buyZone.upper;
    const belowBuy = buyZone && target < buyZone.lower;

    let resp = `If ${metrics.ticker.replace(/\.(NS|BO)$/, '')} reaches ${cs}${target.toFixed(2)}: `;
    if (inBuy) {
      resp += `That falls right inside the buy zone (${cs}${buyZone.lower.toFixed(2)}–${cs}${buyZone.upper.toFixed(2)}). Historically a strong entry point. Consider buying in 2–3 tranches.`;
    } else if (nearSupport) {
      resp += `There's a support level at ${cs}${nearSupport.price.toFixed(2)} very close to this. The price may bounce here. Watch for confirmation (green candles, rising volume) before buying.`;
    } else if (belowBuy) {
      resp += `This is below the identified buy zone. It may indicate a deeper correction — wait for price to stabilize and find support before entering.`;
    } else {
      resp += `No significant support identified near this level. Use caution and watch price action closely.`;
    }
    if (metrics.low52w && target <= metrics.low52w * 1.05) {
      resp += ` Note: this is near the 52-week low (${cs}${metrics.low52w.toFixed(2)}) — a historically significant level.`;
    }
    return resp;
  }

  // Buy now?
  if (/buy now|good time|should i buy|right time|enter now/i.test(lower)) {
    if (buyZone) {
      const inZone = price >= buyZone.lower && price <= buyZone.upper;
      const above = price > buyZone.upper;
      const gap = above ? (((price - buyZone.upper) / price) * 100).toFixed(1) : null;
      if (inZone) return `Yes — current price (${cs}${price.toFixed(2)}) is within the buy zone (${cs}${buyZone.lower.toFixed(2)}–${cs}${buyZone.upper.toFixed(2)}). This is historically a good entry area. Consider splitting your investment into 2–3 parts rather than going all-in at once.`;
      if (above) return `The current price (${cs}${price.toFixed(2)}) is ${gap}% above the buy zone (${cs}${buyZone.lower.toFixed(2)}–${cs}${buyZone.upper.toFixed(2)}). It may be worth waiting for a pullback. Set a price alert around ${cs}${buyZone.upper.toFixed(2)}.`;
      return `Price is below the identified buy zone. The zone is at ${cs}${buyZone.lower.toFixed(2)}–${cs}${buyZone.upper.toFixed(2)}.`;
    }
    return `Not enough price history to define a clear buy zone. Use the support levels on the chart as reference for entry points.`;
  }

  // Price target / upside
  if (/target|upside|potential|how high|how much profit/i.test(lower)) {
    const nearestRes = resistances.find((r) => r.price > price);
    if (nearestRes) {
      const upside = (((nearestRes.price - price) / price) * 100).toFixed(1);
      const nextRes = resistances.find((r) => r.price > nearestRes.price);
      let resp = `Nearest resistance target: ${cs}${nearestRes.price.toFixed(2)} — ${upside}% above current price.`;
      if (nextRes) resp += ` If that breaks, the next target is ${cs}${nextRes.price.toFixed(2)}.`;
      resp += ' These are not guaranteed targets — they are price levels where selling pressure has historically appeared.';
      return resp;
    }
    if (sellZone) return `The sell zone (${cs}${sellZone.lower.toFixed(2)}–${cs}${sellZone.upper.toFixed(2)}) is the current profit-taking area based on historical resistance.`;
    return 'Insufficient price history to project reliable resistance targets.';
  }

  // Overvalued / PE / valuation
  if (/overvalued|undervalued|p\/e|pe ratio|cheap|expensive|fair value|worth/i.test(lower)) {
    if (metrics.pe) {
      const sectorNote = metrics.industryPE
        ? ` vs sector average of ${metrics.industryPE.toFixed(1)}`
        : '';
      const verdict =
        metrics.pe < 15 ? `looks undervalued at ${metrics.pe.toFixed(1)}${sectorNote}. Below 15 generally signals the market is pricing the stock cheaply relative to earnings.`
        : metrics.pe < 25 ? `appears fairly valued at ${metrics.pe.toFixed(1)}${sectorNote}. A P/E in this range is reasonable for most stable businesses.`
        : metrics.pe < 40 ? `is somewhat expensive at a P/E of ${metrics.pe.toFixed(1)}${sectorNote}. The market is pricing in future growth — check if that growth is materializing.`
        : `looks expensive with a P/E of ${metrics.pe.toFixed(1)}${sectorNote}. High P/E is only justified by high growth. Check revenue and profit growth trends.`;
      return `${metrics.name} ${verdict}`;
    }
    return 'P/E data is currently unavailable for this stock from screener.in.';
  }

  // Dividend
  if (/dividend|income|yield/i.test(lower)) {
    if (metrics.dividendYield && metrics.dividendYield > 0) {
      const pctStr = (metrics.dividendYield * 100).toFixed(2);
      const annualIncome = (price * metrics.dividendYield).toFixed(2);
      const verdict = metrics.dividendYield > 0.03
        ? 'A solid yield — suitable for income-focused investors.'
        : metrics.dividendYield > 0.015
        ? 'A modest yield. This is primarily a growth stock, not an income play.'
        : 'A low yield. The company reinvests most profits for growth.';
      return `${metrics.name} pays a dividend yield of ${pctStr}%, roughly ${cs}${annualIncome} per share per year at the current price. ${verdict}`;
    }
    return `${metrics.name} currently pays no dividend, or data is unavailable. Common for growth-stage companies that reinvest profits.`;
  }

  // Support levels
  if (/support|floor|bottom/i.test(lower)) {
    if (supports.length > 0) {
      return `Key support levels for ${metrics.ticker.replace(/\.(NS|BO)$/, '')}: ${supports.map((s) => `${cs}${s.price.toFixed(2)} (${s.touchCount} touches)`).join(', ')}. These are price floors where buyers have historically stepped in. Stronger support = more times tested.`;
    }
    return 'Not enough price history to identify reliable support levels.';
  }

  // Resistance
  if (/resistance|ceiling|top|sell zone/i.test(lower)) {
    if (resistances.length > 0) {
      return `Key resistance levels: ${resistances.map((r) => `${cs}${r.price.toFixed(2)} (${r.touchCount} touches)`).join(', ')}. These are price ceilings where sellers have historically dominated. A breakout above resistance can lead to sharp moves upward.`;
    }
    return 'Not enough price history to identify clear resistance levels.';
  }

  // ROE / profitability
  if (/roe|return on equity|profitable|profitability/i.test(lower)) {
    if (metrics.roe != null) {
      const roePct = (metrics.roe * 100).toFixed(1);
      const verdict = metrics.roe > 0.2 ? 'Excellent — the company generates strong returns on shareholder capital.'
        : metrics.roe > 0.12 ? 'Decent — returns are healthy but not exceptional.'
        : metrics.roe > 0 ? 'Weak — returns are positive but low. Management efficiency may be an issue.'
        : 'Negative ROE — the company is currently losing money on equity.';
      return `${metrics.name} has an ROE of ${roePct}%. ${verdict}`;
    }
    return 'ROE data is unavailable for this stock.';
  }

  // 52 week range
  if (/52.?week|year high|year low|52w/i.test(lower)) {
    const fromHigh = metrics.high52w ? (((price - metrics.high52w) / metrics.high52w) * 100).toFixed(1) : null;
    const fromLow = metrics.low52w ? (((price - metrics.low52w) / metrics.low52w) * 100).toFixed(1) : null;
    return `52-week range: ${cs}${metrics.low52w?.toFixed(2) ?? 'N/A'} – ${cs}${metrics.high52w?.toFixed(2) ?? 'N/A'}. Current price (${cs}${price.toFixed(2)}) is ${fromHigh ? `${fromHigh}% from the 52W high` : '—'} and ${fromLow ? `+${fromLow}% from the 52W low` : '—'}.`;
  }

  // Sell / exit
  if (/sell|exit|book profit|take profit/i.test(lower)) {
    if (sellZone) {
      const upside = (((sellZone.midpoint - price) / price) * 100).toFixed(1);
      return `Sell zone is at ${cs}${sellZone.lower.toFixed(2)}–${cs}${sellZone.upper.toFixed(2)}, roughly ${upside}% from current price. Consider selling in 2–3 tranches as price approaches this zone — don't try to catch the exact top.`;
    }
    return 'No clear sell zone identified. Use the resistance levels on the chart as your exit guide.';
  }

  // Debt
  if (/debt|leverage|borrowing/i.test(lower)) {
    if (metrics.debtToEquity != null) {
      const verdict = metrics.debtToEquity < 0.5 ? 'Very low — the company is conservatively financed.'
        : metrics.debtToEquity < 1.5 ? 'Moderate — manageable debt levels.'
        : metrics.debtToEquity < 3 ? 'High — significant debt could be a risk in rising interest rate environments.'
        : 'Very high — this is a heavily leveraged company. Check if earnings cover interest payments.';
      return `${metrics.name} has a Debt/Equity ratio of ${metrics.debtToEquity.toFixed(2)}. ${verdict}`;
    }
    return 'Debt/Equity data is unavailable.';
  }

  // Fallback
  return `I can help you analyze ${metrics.ticker.replace(/\.(NS|BO)$/, '')}. Try asking:\n• "Should I buy now?"\n• "What if it drops to ₹X?"\n• "What is the price target?"\n• "Is it overvalued?"\n• "What is the dividend?"\n• "Where is support / resistance?"\n• "What is the ROE?"\n• "Show me the 52-week range"`;
}

// ── Component ─────────────────────────────────────────────────────────────

export default function StockChat({ ticker, metrics }: Props) {
  const [messages, setMessages] = useState<Message[]>([
    { role: 'assistant', text: `Hi! I can answer questions about ${metrics.name}. Try one of the quick questions below or type your own.` },
  ]);
  const [input, setInput] = useState('');
  const [analysisData, setAnalysisData] = useState<AnalysisData | null>(null);
  const [loadingData, setLoadingData] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch(`/api/stock/analysis?ticker=${encodeURIComponent(ticker)}`)
      .then((r) => r.json())
      .then((d) => { if (!d.error) setAnalysisData(d); })
      .finally(() => setLoadingData(false));
  }, [ticker]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  function ask(q: string) {
    if (!q.trim() || !analysisData) return;
    const userMsg: Message = { role: 'user', text: q.trim() };
    const reply = answer(q, metrics, analysisData);
    setMessages((prev) => [...prev, userMsg, { role: 'assistant', text: reply }]);
    setInput('');
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(input); }
  }

  return (
    <div className="bg-surface border border-border rounded-xl overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
        <MessageCircle className="w-4 h-4 text-accent" />
        <h2 className="text-sm font-semibold text-white">Ask About This Stock</h2>
        {loadingData && <Loader2 className="w-3.5 h-3.5 animate-spin text-muted ml-auto" />}
      </div>

      {/* Messages */}
      <div className="h-64 overflow-y-auto p-4 space-y-3">
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] rounded-xl px-3 py-2 text-sm leading-relaxed whitespace-pre-line ${
              m.role === 'user'
                ? 'bg-accent text-bg font-medium'
                : 'bg-bg border border-border text-gray-300'
            }`}>
              {m.text}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Quick questions */}
      <div className="px-4 py-2 border-t border-border flex flex-wrap gap-2">
        {QUICK_QUESTIONS.map((q) => (
          <button
            key={q}
            onClick={() => ask(q)}
            disabled={loadingData || !analysisData}
            className="text-xs bg-bg border border-border text-muted hover:text-accent hover:border-accent/40 px-2.5 py-1 rounded-full transition-colors disabled:opacity-40"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Input */}
      <div className="px-4 pb-4 pt-2 flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={loadingData ? 'Loading stock data…' : 'Ask anything about this stock…'}
          disabled={loadingData || !analysisData}
          className="flex-1 bg-bg border border-border rounded-lg px-3 py-2 text-sm text-white placeholder-muted focus:outline-none focus:border-accent transition-colors disabled:opacity-40"
        />
        <button
          onClick={() => ask(input)}
          disabled={!input.trim() || loadingData || !analysisData}
          className="p-2 bg-accent text-bg rounded-lg hover:bg-accent/90 transition-colors disabled:opacity-40"
        >
          <Send className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

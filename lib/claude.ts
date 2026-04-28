import Anthropic from '@anthropic-ai/sdk';
import type { StockMetrics } from './yahoo-finance';
import type { SRLevel, Zone } from './technical-analysis';

export interface StockAnalysis {
  overallSignal: 'STRONG_BUY' | 'BUY' | 'HOLD' | 'SELL' | 'STRONG_SELL';
  supportResistanceExplanation: string;
  buyZoneAnalysis: string;
  sellZoneAnalysis: string;
  holdingPeriod: string;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  riskAssessment: string;
  keyPoints: string[];
  fundamentalOutlook: string;
}

function fmt(v: number | null, decimals = 2, suffix = '') {
  if (v == null) return 'N/A';
  return `${v.toFixed(decimals)}${suffix}`;
}

export async function analyzeStock(params: {
  metrics: StockMetrics;
  levels: SRLevel[];
  buyZone: Zone | null;
  sellZone: Zone | null;
}): Promise<StockAnalysis> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return getFallbackAnalysis(params);
  }

  const client = new Anthropic({ apiKey });
  const { metrics, levels, buyZone, sellZone } = params;
  const { ticker, name, price, changePercent, pe, pb, eps, dividendYield, high52w, low52w, beta, roe, debtToEquity, marketCap, currency } = metrics;

  const currSymbol = currency === 'INR' ? '₹' : '$';
  const supports = levels.filter((l) => l.type === 'support');
  const resistances = levels.filter((l) => l.type === 'resistance');

  const prompt = `You are a friendly stock market expert who explains concepts in simple, beginner-friendly language.

STOCK: ${ticker} — ${name}
Current Price: ${currSymbol}${fmt(price)} | Day Change: ${fmt(changePercent * 100, 2)}%

FUNDAMENTAL METRICS:
- P/E Ratio: ${fmt(pe)} (how many years of earnings you pay for; lower = cheaper)
- P/B Ratio: ${fmt(pb)} (price vs book value; <1 often undervalued)
- EPS: ${currSymbol}${fmt(eps)} (earnings per share)
- Dividend Yield: ${fmt(dividendYield != null ? dividendYield * 100 : null, 2)}%
- Market Cap: ${marketCap ? (marketCap / 1e9).toFixed(1) + 'B' : 'N/A'}
- ROE: ${fmt(roe != null ? roe * 100 : null, 2)}% (how well company uses shareholder money)
- Debt/Equity: ${fmt(debtToEquity, 2)} (lower = less debt risk)
- Beta: ${fmt(beta)} (how volatile vs market; 1=same as market)
- 52-Week Range: ${currSymbol}${fmt(low52w)} – ${currSymbol}${fmt(high52w)}

TECHNICAL LEVELS:
Support levels (price floors where stock tends to bounce):
${supports.length ? supports.map((l) => `  • ${currSymbol}${l.price.toFixed(2)} (touched ${l.touchCount} times)`).join('\n') : '  • No clear support found'}

Resistance levels (price ceilings where stock tends to stall):
${resistances.length ? resistances.map((l) => `  • ${currSymbol}${l.price.toFixed(2)} (touched ${l.touchCount} times)`).join('\n') : '  • No clear resistance found'}

${buyZone ? `Buy Zone: ${currSymbol}${buyZone.lower.toFixed(2)} – ${currSymbol}${buyZone.upper.toFixed(2)}` : 'No clear buy zone identified'}
${sellZone ? `Sell Zone: ${currSymbol}${sellZone.lower.toFixed(2)} – ${currSymbol}${sellZone.upper.toFixed(2)}` : 'No clear sell zone identified'}

Respond ONLY with a valid JSON object — no markdown, no code fences:
{
  "overallSignal": "STRONG_BUY" | "BUY" | "HOLD" | "SELL" | "STRONG_SELL",
  "supportResistanceExplanation": "2-3 sentences explaining what these price levels mean using a simple analogy (e.g. floor/ceiling of a building)",
  "buyZoneAnalysis": "2-3 sentences on why this is a good buy price, what to watch for, price target",
  "sellZoneAnalysis": "2-3 sentences on when to take profits and why",
  "holdingPeriod": "Suggested holding time for a long-term investor (1-2 sentences)",
  "riskLevel": "LOW" | "MEDIUM" | "HIGH",
  "riskAssessment": "Main risks in simple language (2-3 sentences)",
  "keyPoints": ["3-5 short bullet points summarizing the whole analysis"],
  "fundamentalOutlook": "1-2 sentences on company's fundamental health based on the metrics"
}`;

  const message = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 1024,
    messages: [{ role: 'user', content: prompt }],
  });

  const text = message.content[0].type === 'text' ? message.content[0].text : '';
  try {
    return JSON.parse(text) as StockAnalysis;
  } catch {
    return getFallbackAnalysis(params);
  }
}

function getFallbackAnalysis(params: { metrics: StockMetrics; buyZone: Zone | null; sellZone: Zone | null }): StockAnalysis {
  const { metrics, buyZone, sellZone } = params;
  const pe = metrics.pe;
  let signal: StockAnalysis['overallSignal'] = 'HOLD';
  if (pe != null && pe < 15) signal = 'BUY';
  if (pe != null && pe > 40) signal = 'SELL';

  return {
    overallSignal: signal,
    supportResistanceExplanation:
      'Support levels act like a floor — the price tends to bounce back up when it reaches these levels. Resistance levels act like a ceiling — the price often struggles to break above them.',
    buyZoneAnalysis: buyZone
      ? `Consider buying between ₹${buyZone.lower.toFixed(2)} and ₹${buyZone.upper.toFixed(2)}, near the strong support level. This gives you a good risk/reward ratio.`
      : 'No clear buy zone identified based on recent price history.',
    sellZoneAnalysis: sellZone
      ? `Consider selling near ₹${sellZone.lower.toFixed(2)} – ₹${sellZone.upper.toFixed(2)}, where the stock has historically faced selling pressure.`
      : 'No clear sell zone identified based on recent price history.',
    holdingPeriod: 'For long-term investors, a holding period of 1–3 years allows fundamentals to play out.',
    riskLevel: 'MEDIUM',
    riskAssessment:
      'All equity investments carry market risk. Diversify your portfolio and only invest what you can afford to hold long-term.',
    keyPoints: [
      `Current signal: ${signal}`,
      `P/E Ratio: ${metrics.pe?.toFixed(1) ?? 'N/A'}`,
      'Add your Anthropic API key for AI-powered analysis',
    ],
    fundamentalOutlook: 'Set ANTHROPIC_API_KEY in your environment for detailed AI-powered fundamental analysis.',
  };
}

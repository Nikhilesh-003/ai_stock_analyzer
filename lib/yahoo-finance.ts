import * as cheerio from 'cheerio';

export interface OHLCVCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface StockMetrics {
  ticker: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  currency: string;
  marketCap: number | null;
  pe: number | null;
  pb: number | null;
  eps: number | null;
  dividendYield: number | null;
  high52w: number | null;
  low52w: number | null;
  beta: number | null;
  roe: number | null;
  debtToEquity: number | null;
  revenuePerShare: number | null;
  currentRatio: number | null;
  grossMargins: number | null;
  operatingMargins: number | null;
}

export interface SearchResult {
  ticker: string;
  name: string;
  exchange: string;
  type: string;
}

const YF_BASE = 'https://query1.finance.yahoo.com';

const YF_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  Accept: 'application/json',
  'Accept-Language': 'en-US,en;q=0.9',
};

const SCREENER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.5',
};

// ── Yahoo Finance: chart data (no auth needed) ────────────────────────────

export async function getHistoricalData(
  ticker: string,
  range: string = '1y',
  interval: string = '1d'
): Promise<OHLCVCandle[]> {
  const url = `${YF_BASE}/v8/finance/chart/${encodeURIComponent(ticker)}?interval=${interval}&range=${range}`;
  const res = await fetch(url, { headers: YF_HEADERS, next: { revalidate: 300 } });
  if (!res.ok) throw new Error(`Chart data unavailable (${res.status}) for ${ticker}`);
  const data = await res.json() as { chart?: { result?: Array<{ timestamp?: number[]; indicators?: { quote?: Array<{ open?: (number|null)[]; high?: (number|null)[]; low?: (number|null)[]; close?: (number|null)[]; volume?: (number|null)[] }> } }> } };

  const result = data?.chart?.result?.[0];
  if (!result) throw new Error(`No chart data for ${ticker}`);

  const timestamps = result.timestamp ?? [];
  const q = result.indicators?.quote?.[0] ?? {};

  const candles: OHLCVCandle[] = [];
  for (let i = 0; i < timestamps.length; i++) {
    const c = q.close?.[i];
    if (c == null) continue;
    candles.push({
      time: timestamps[i],
      open: q.open?.[i] ?? c,
      high: q.high?.[i] ?? c,
      low: q.low?.[i] ?? c,
      close: c,
      volume: q.volume?.[i] ?? 0,
    });
  }
  return candles;
}

// ── Yahoo Finance: basic price quote ─────────────────────────────────────

async function getYFQuote(ticker: string): Promise<{ price: number; change: number; changePercent: number; high52w: number | null; low52w: number | null; marketCap: number | null; name: string; currency: string }> {
  // Use the chart meta which is available without crumb
  const url = `${YF_BASE}/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=5d`;
  const res = await fetch(url, { headers: YF_HEADERS, next: { revalidate: 60 } });
  if (!res.ok) throw new Error(`Price data unavailable (${res.status}) for ${ticker}`);
  const data = await res.json() as { chart?: { result?: Array<{ meta?: { regularMarketPrice?: number; previousClose?: number; chartPreviousClose?: number; currency?: string; longName?: string; shortName?: string; fiftyTwoWeekHigh?: number; fiftyTwoWeekLow?: number; marketCap?: number } }> } };

  const meta = data?.chart?.result?.[0]?.meta;
  if (!meta?.regularMarketPrice) throw new Error(`No price data for ${ticker}`);

  const price = meta.regularMarketPrice;
  const prevClose = meta.previousClose ?? meta.chartPreviousClose ?? price;
  const change = price - prevClose;

  return {
    price,
    change,
    changePercent: prevClose ? change / prevClose : 0,
    high52w: meta.fiftyTwoWeekHigh ?? null,
    low52w: meta.fiftyTwoWeekLow ?? null,
    marketCap: meta.marketCap ?? null,
    name: meta.longName ?? meta.shortName ?? ticker,
    currency: meta.currency ?? 'INR',
  };
}

// ── Screener.in: fundamentals ─────────────────────────────────────────────

function parseScreenerNumber(raw: string): number | null {
  if (!raw) return null;
  // Remove commas, %, ₹ signs; handle negative values
  const cleaned = raw.replace(/[₹,%\s]/g, '').replace(/,/g, '');
  const n = parseFloat(cleaned);
  return isNaN(n) ? null : n;
}

async function getScreenerFundamentals(nseSymbol: string): Promise<{
  pe: number | null; pb: number | null; dividendYield: number | null;
  roe: number | null; eps: number | null; debtToEquity: number | null;
  grossMargins: number | null; operatingMargins: number | null;
  currentRatio: number | null; revenuePerShare: number | null;
}> {
  const empty = { pe: null, pb: null, dividendYield: null, roe: null, eps: null, debtToEquity: null, grossMargins: null, operatingMargins: null, currentRatio: null, revenuePerShare: null };

  try {
    // Remove .NS / .BO suffix; screener uses base symbol
    const symbol = nseSymbol.replace(/\.(NS|BO)$/i, '').toUpperCase();
    const url = `https://www.screener.in/company/${symbol}/consolidated/`;

    const res = await fetch(url, {
      headers: SCREENER_HEADERS,
      next: { revalidate: 3600 },
    });

    if (!res.ok) return empty;
    const html = await res.text();
    const $ = cheerio.load(html);

    const ratios: Record<string, number | null> = {};

    // Parse the top-ratios section
    $('#top-ratios li').each((_, el) => {
      const name = $(el).find('.name').text().trim().toLowerCase();
      const value = $(el).find('.value, .number').first().text().trim();
      ratios[name] = parseScreenerNumber(value);
    });

    // Fallback: parse from ratio list with different selectors
    $('[class*="ratio"]').each((_, el) => {
      const text = $(el).text();
      const peMatch = text.match(/Stock P\/E[\s:]+([0-9,.]+)/i);
      if (peMatch) ratios['stock p/e'] = parseScreenerNumber(peMatch[1]);
    });

    return {
      pe: ratios['stock p/e'] ?? ratios['p/e'] ?? null,
      pb: ratios['price to book value'] ?? ratios['p/b'] ?? null,
      dividendYield: ratios['dividend yield'] ?? null,
      roe: ratios['return on equity'] ?? ratios['roe'] ?? null,
      eps: ratios['earning per share (eps)'] ?? ratios['eps'] ?? null,
      debtToEquity: ratios['debt to equity'] ?? null,
      grossMargins: null,
      operatingMargins: null,
      currentRatio: ratios['current ratio'] ?? null,
      revenuePerShare: null,
    };
  } catch {
    return empty;
  }
}

// ── Main getMetrics ───────────────────────────────────────────────────────

export async function getMetrics(ticker: string): Promise<StockMetrics> {
  const [quote, fundamentals] = await Promise.all([
    getYFQuote(ticker),
    getScreenerFundamentals(ticker),
  ]);

  return {
    ticker,
    ...quote,
    ...fundamentals,
    beta: null,
    revenuePerShare: fundamentals.revenuePerShare ?? null,
  };
}

// ── Search ────────────────────────────────────────────────────────────────

export async function searchStocks(query: string): Promise<SearchResult[]> {
  const url = `${YF_BASE}/v1/finance/search?q=${encodeURIComponent(query)}&quotesCount=8&newsCount=0&listsCount=0`;
  const res = await fetch(url, { headers: YF_HEADERS });
  if (!res.ok) return [];
  const data = await res.json() as { quotes?: Array<{ quoteType?: string; symbol?: string; longname?: string; shortname?: string; exchange?: string }> };
  return (data?.quotes ?? [])
    .filter((q) => q.quoteType === 'EQUITY')
    .map((q) => ({
      ticker: q.symbol ?? '',
      name: q.longname ?? q.shortname ?? q.symbol ?? '',
      exchange: q.exchange ?? '',
      type: q.quoteType ?? '',
    }));
}

// ── Helpers ───────────────────────────────────────────────────────────────

export function resolveNSETicker(input: string): string {
  const upper = input.trim().toUpperCase();
  if (upper.endsWith('.NS') || upper.endsWith('.BO') || upper.includes('.')) return upper;
  return `${upper}.NS`;
}

export function formatCurrency(value: number | null, currency = 'INR'): string {
  if (value == null) return 'N/A';
  if (currency === 'INR') {
    if (value >= 1e12) return `₹${(value / 1e12).toFixed(2)}T`;
    if (value >= 1e9) return `₹${(value / 1e9).toFixed(2)}B`;
    if (value >= 1e7) return `₹${(value / 1e7).toFixed(2)}Cr`;
    if (value >= 1e5) return `₹${(value / 1e5).toFixed(2)}L`;
    return `₹${value.toFixed(2)}`;
  }
  if (value >= 1e12) return `$${(value / 1e12).toFixed(2)}T`;
  if (value >= 1e9) return `$${(value / 1e9).toFixed(2)}B`;
  if (value >= 1e6) return `$${(value / 1e6).toFixed(2)}M`;
  return `$${value.toFixed(2)}`;
}

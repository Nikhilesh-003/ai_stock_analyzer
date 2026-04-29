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
  industryPE: number | null;
  pb: number | null;
  eps: number | null;
  dividendYield: number | null;
  high52w: number | null;
  low52w: number | null;
  beta: number | null;
  roe: number | null;
  roce: number | null;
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

// Retry wrapper for transient failures
async function fetchWithRetry(url: string, options: RequestInit, retries = 2): Promise<Response> {
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, options);
      if (res.ok || res.status === 404) return res; // don't retry 404
      if (i === retries) return res;
      await new Promise((r) => setTimeout(r, 300 * (i + 1)));
    } catch (e) {
      if (i === retries) throw e;
      await new Promise((r) => setTimeout(r, 300 * (i + 1)));
    }
  }
  throw new Error('Unexpected retry exhaustion');
}

// ── Yahoo Finance: historical OHLCV ──────────────────────────────────────

export async function getHistoricalData(
  ticker: string,
  range: string = '1y',
  interval: string = '1d'
): Promise<OHLCVCandle[]> {
  const url = `${YF_BASE}/v8/finance/chart/${encodeURIComponent(ticker)}?interval=${interval}&range=${range}`;
  const res = await fetchWithRetry(url, { headers: YF_HEADERS, next: { revalidate: 300 } } as RequestInit);
  if (!res.ok) throw new Error(`Chart data unavailable (${res.status}) for ${ticker}`);

  type ChartResponse = {
    chart?: {
      result?: Array<{
        timestamp?: number[];
        indicators?: {
          quote?: Array<{
            open?: (number | null)[];
            high?: (number | null)[];
            low?: (number | null)[];
            close?: (number | null)[];
            volume?: (number | null)[];
          }>;
        };
      }>;
    };
  };
  const data = (await res.json()) as ChartResponse;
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

// ── Yahoo Finance: basic price quote (chart meta, no crumb needed) ────────

async function getYFQuote(ticker: string): Promise<{
  price: number; change: number; changePercent: number;
  high52w: number | null; low52w: number | null;
  marketCap: number | null; name: string; currency: string;
}> {
  const url = `${YF_BASE}/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=5d`;
  const res = await fetchWithRetry(url, { headers: YF_HEADERS, next: { revalidate: 60 } } as RequestInit);
  if (!res.ok) throw new Error(`Price data unavailable (${res.status}) for ${ticker}`);

  type QuoteResponse = {
    chart?: {
      result?: Array<{
        meta?: {
          regularMarketPrice?: number; previousClose?: number; chartPreviousClose?: number;
          currency?: string; longName?: string; shortName?: string;
          fiftyTwoWeekHigh?: number; fiftyTwoWeekLow?: number; marketCap?: number;
        };
      }>;
    };
  };
  const data = (await res.json()) as QuoteResponse;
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

// ── Screener.in: fundamentals + sector PE ────────────────────────────────

function parseNum(raw: string): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[₹,%\s]/g, '').replace(/,/g, '');
  const n = parseFloat(cleaned);
  return isNaN(n) ? null : n;
}

type ScreenerFundamentals = {
  pe: number | null; industryPE: number | null; pb: number | null;
  dividendYield: number | null; roe: number | null; roce: number | null;
  eps: number | null; debtToEquity: number | null; currentRatio: number | null;
  grossMargins: number | null; operatingMargins: number | null; revenuePerShare: number | null;
};

const EMPTY_FUNDAMENTALS: ScreenerFundamentals = {
  pe: null, industryPE: null, pb: null, dividendYield: null, roe: null,
  roce: null, eps: null, debtToEquity: null, currentRatio: null,
  grossMargins: null, operatingMargins: null, revenuePerShare: null,
};

async function getScreenerFundamentals(nseSymbol: string): Promise<ScreenerFundamentals> {
  try {
    const symbol = nseSymbol.replace(/\.(NS|BO)$/i, '').toUpperCase();

    // Try consolidated first, fall back to standalone
    for (const variant of ['consolidated', '']) {
      const url = `https://www.screener.in/company/${symbol}/${variant ? variant + '/' : ''}`;
      const res = await fetchWithRetry(url, {
        headers: SCREENER_HEADERS,
        next: { revalidate: 3600 },
      } as RequestInit);

      if (!res.ok) continue;
      const html = await res.text();
      const $ = cheerio.load(html);

      const ratios: Record<string, number | null> = {};

      $('#top-ratios li').each((_, el) => {
        const name = $(el).find('.name').text().trim().toLowerCase();
        const rawVal = $(el).find('.value, .number').first().text().trim();
        // Some values have a sub-span (e.g. "23.5 / 27.1") — take first number
        const firstNum = rawVal.split('/')[0].trim();
        ratios[name] = parseNum(firstNum);
      });

      // If we got at least PE, use this variant
      const pe = ratios['stock p/e'] ?? ratios['p/e'] ?? null;
      if (pe !== null || Object.keys(ratios).length > 2) {
        return {
          pe,
          industryPE: ratios['industry p/e'] ?? null,
          pb: ratios['price to book value'] ?? ratios['p/b'] ?? null,
          dividendYield: ratios['dividend yield'] ?? null,
          roe: ratios['return on equity'] ?? ratios['roe'] ?? null,
          roce: ratios['roce'] ?? ratios['return on capital employed'] ?? null,
          eps: ratios['earning per share (eps)'] ?? ratios['eps (ttm)'] ?? ratios['eps'] ?? null,
          debtToEquity: ratios['debt to equity'] ?? null,
          currentRatio: ratios['current ratio'] ?? null,
          grossMargins: null,
          operatingMargins: null,
          revenuePerShare: null,
        };
      }
    }
    return EMPTY_FUNDAMENTALS;
  } catch {
    return EMPTY_FUNDAMENTALS;
  }
}

// ── Main getMetrics ───────────────────────────────────────────────────────

export async function getMetrics(ticker: string): Promise<StockMetrics> {
  const [quote, fundamentals] = await Promise.all([
    getYFQuote(ticker),
    getScreenerFundamentals(ticker),
  ]);

  return { ticker, ...quote, ...fundamentals, beta: null };
}

// ── Search ────────────────────────────────────────────────────────────────

export async function searchStocks(query: string): Promise<SearchResult[]> {
  const url = `${YF_BASE}/v1/finance/search?q=${encodeURIComponent(query)}&quotesCount=8&newsCount=0&listsCount=0`;
  const res = await fetch(url, { headers: YF_HEADERS });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    quotes?: Array<{ quoteType?: string; symbol?: string; longname?: string; shortname?: string; exchange?: string }>;
  };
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

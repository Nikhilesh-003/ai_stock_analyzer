import { NextRequest, NextResponse } from 'next/server';
import { getHistoricalData, resolveNSETicker } from '@/lib/yahoo-finance';

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const ticker = searchParams.get('ticker');
  const range = searchParams.get('range') ?? '1y';
  const interval = searchParams.get('interval') ?? '1d';

  if (!ticker) return NextResponse.json({ error: 'ticker required' }, { status: 400 });

  try {
    const resolved = resolveNSETicker(ticker);
    const candles = await getHistoricalData(resolved, range, interval);
    return NextResponse.json({ ticker: resolved, candles }, { headers: { 'Cache-Control': 'public, s-maxage=300' } });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

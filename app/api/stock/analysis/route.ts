import { NextRequest, NextResponse } from 'next/server';
import { getMetrics, getHistoricalData, resolveNSETicker } from '@/lib/yahoo-finance';
import { findSupportResistanceLevels, getBuyZone, getSellZone } from '@/lib/technical-analysis';
import { analyzeStock } from '@/lib/claude';

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const ticker = searchParams.get('ticker');

  if (!ticker) return NextResponse.json({ error: 'ticker required' }, { status: 400 });

  try {
    const resolved = resolveNSETicker(ticker);
    const [metrics, candles] = await Promise.all([
      getMetrics(resolved),
      getHistoricalData(resolved, '1y', '1d'),
    ]);

    const levels = findSupportResistanceLevels(candles);
    const buyZone = getBuyZone(levels, metrics.price);
    const sellZone = getSellZone(levels, metrics.price);

    const analysis = await analyzeStock({ metrics, levels, buyZone, sellZone });

    return NextResponse.json(
      { analysis, levels, buyZone, sellZone },
      { headers: { 'Cache-Control': 'public, s-maxage=1800' } }
    );
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

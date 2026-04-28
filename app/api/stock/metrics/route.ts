import { NextRequest, NextResponse } from 'next/server';
import { getMetrics, resolveNSETicker } from '@/lib/yahoo-finance';

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const ticker = searchParams.get('ticker');

  if (!ticker) return NextResponse.json({ error: 'ticker required' }, { status: 400 });

  try {
    const resolved = resolveNSETicker(ticker);
    const metrics = await getMetrics(resolved);
    return NextResponse.json(metrics, { headers: { 'Cache-Control': 'public, s-maxage=60' } });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

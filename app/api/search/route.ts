import { NextRequest, NextResponse } from 'next/server';
import { searchStocks } from '@/lib/yahoo-finance';

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const q = searchParams.get('q');

  if (!q || q.length < 1) return NextResponse.json([]);

  try {
    const results = await searchStocks(q);
    return NextResponse.json(results);
  } catch {
    return NextResponse.json([]);
  }
}

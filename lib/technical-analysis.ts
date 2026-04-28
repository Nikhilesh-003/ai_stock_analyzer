import type { OHLCVCandle } from './yahoo-finance';

export interface SRLevel {
  price: number;
  strength: number;
  type: 'support' | 'resistance';
  touchCount: number;
}

export interface Zone {
  lower: number;
  upper: number;
  midpoint: number;
  anchorLevel: SRLevel;
}

export function findSupportResistanceLevels(
  candles: OHLCVCandle[],
  lookback = 5,
  clusterThreshold = 0.015
): SRLevel[] {
  if (candles.length < lookback * 2 + 1) return [];

  const pivotHighs: number[] = [];
  const pivotLows: number[] = [];

  for (let i = lookback; i < candles.length - lookback; i++) {
    const curr = candles[i];
    let isHigh = true;
    let isLow = true;

    for (let j = 1; j <= lookback; j++) {
      if (candles[i - j].high >= curr.high) isHigh = false;
      if (candles[i + j].high >= curr.high) isHigh = false;
      if (candles[i - j].low <= curr.low) isLow = false;
      if (candles[i + j].low <= curr.low) isLow = false;
    }

    if (isHigh) pivotHighs.push(curr.high);
    if (isLow) pivotLows.push(curr.low);
  }

  const currentPrice = candles[candles.length - 1].close;

  function clusterLevels(
    prices: number[],
    type: 'support' | 'resistance'
  ): SRLevel[] {
    const clusters: { sum: number; count: number }[] = [];

    for (const p of prices) {
      const existing = clusters.find(
        (c) => Math.abs(c.sum / c.count - p) / p < clusterThreshold
      );
      if (existing) {
        existing.sum += p;
        existing.count++;
      } else {
        clusters.push({ sum: p, count: 1 });
      }
    }

    return clusters
      .map((c) => ({
        price: c.sum / c.count,
        strength: c.count,
        touchCount: c.count,
        type,
      }))
      .sort((a, b) => b.strength - a.strength);
  }

  const resistanceCandidates = clusterLevels(pivotHighs, 'resistance').filter(
    (l) => l.price > currentPrice * 0.98
  );
  const supportCandidates = clusterLevels(pivotLows, 'support').filter(
    (l) => l.price < currentPrice * 1.02
  );

  const supports = supportCandidates.slice(0, 3);
  const resistances = resistanceCandidates.slice(0, 3);

  return [...supports, ...resistances].sort((a, b) => a.price - b.price);
}

export function getBuyZone(levels: SRLevel[], currentPrice: number): Zone | null {
  const supports = levels
    .filter((l) => l.type === 'support' && l.price < currentPrice * 1.05)
    .sort((a, b) => b.strength - a.strength);

  if (!supports.length) return null;

  const anchor = supports[0];
  return {
    lower: anchor.price * 0.98,
    upper: anchor.price * 1.025,
    midpoint: anchor.price,
    anchorLevel: anchor,
  };
}

export function getSellZone(levels: SRLevel[], currentPrice: number): Zone | null {
  const resistances = levels
    .filter((l) => l.type === 'resistance' && l.price > currentPrice * 0.95)
    .sort((a, b) => b.strength - a.strength);

  if (!resistances.length) return null;

  const anchor = resistances[0];
  return {
    lower: anchor.price * 0.975,
    upper: anchor.price * 1.02,
    midpoint: anchor.price,
    anchorLevel: anchor,
  };
}

export function getPricePosition(
  currentPrice: number,
  buyZone: Zone | null,
  sellZone: Zone | null
): 'in_buy_zone' | 'in_sell_zone' | 'between_zones' | 'above_sell' | 'below_buy' {
  if (buyZone && currentPrice >= buyZone.lower && currentPrice <= buyZone.upper)
    return 'in_buy_zone';
  if (sellZone && currentPrice >= sellZone.lower && currentPrice <= sellZone.upper)
    return 'in_sell_zone';
  if (buyZone && currentPrice < buyZone.lower) return 'below_buy';
  if (sellZone && currentPrice > sellZone.upper) return 'above_sell';
  return 'between_zones';
}

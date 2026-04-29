'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import {
  createChart,
  ColorType,
  LineStyle,
  type IChartApi,
  type ISeriesApi,
  type CandlestickSeriesOptions,
  type HistogramSeriesOptions,
} from 'lightweight-charts';
import { Loader2 } from 'lucide-react';
import type { OHLCVCandle } from '@/lib/yahoo-finance';
import { findSupportResistanceLevels, getBuyZone, getSellZone } from '@/lib/technical-analysis';

interface Props {
  ticker: string;
}

const PERIODS = [
  { label: '1W', range: '5d', interval: '30m' },
  { label: '1M', range: '1mo', interval: '1d' },
  { label: '3M', range: '3mo', interval: '1d' },
  { label: '6M', range: '6mo', interval: '1d' },
  { label: '1Y', range: '1y', interval: '1d' },
  { label: '3Y', range: '3y', interval: '1wk' },
  { label: '5Y', range: '5y', interval: '1wk' },
];

export default function CandlestickChart({ ticker }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);

  const [period, setPeriod] = useState(PERIODS[4]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentPrice, setCurrentPrice] = useState<number | null>(null);
  const [srInfo, setSrInfo] = useState<{ supports: number[]; resistances: number[]; buyLower: number | null; buyUpper: number | null; sellLower: number | null; sellUpper: number | null } | null>(null);

  const initChart = useCallback(() => {
    if (!containerRef.current) return;
    if (chartRef.current) {
      chartRef.current.remove();
      chartRef.current = null;
    }

    const chart = createChart(containerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: '#161b22' },
        textColor: '#8b949e',
        fontSize: 12,
      },
      grid: {
        vertLines: { color: '#21262d' },
        horzLines: { color: '#21262d' },
      },
      crosshair: {
        vertLine: { color: '#58a6ff', width: 1, style: LineStyle.Dashed },
        horzLine: { color: '#58a6ff', width: 1, style: LineStyle.Dashed },
      },
      rightPriceScale: {
        borderColor: '#30363d',
        scaleMargins: { top: 0.1, bottom: 0.3 },
      },
      timeScale: {
        borderColor: '#30363d',
        timeVisible: true,
        secondsVisible: false,
      },
      width: containerRef.current.clientWidth,
      height: 480,
    });

    const candleSeries = chart.addCandlestickSeries({
      upColor: '#3fb950',
      downColor: '#f85149',
      borderUpColor: '#3fb950',
      borderDownColor: '#f85149',
      wickUpColor: '#3fb950',
      wickDownColor: '#f85149',
    } as Partial<CandlestickSeriesOptions>);

    const volumeSeries = chart.addHistogramSeries({
      color: '#58a6ff',
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
    } as Partial<HistogramSeriesOptions>);

    chart.priceScale('volume').applyOptions({
      scaleMargins: { top: 0.75, bottom: 0 },
    });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;

    const handleResize = () => {
      if (containerRef.current && chartRef.current) {
        chartRef.current.applyOptions({ width: containerRef.current.clientWidth });
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const loadData = useCallback(async () => {
    if (!candleSeriesRef.current || !volumeSeriesRef.current) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(
        `/api/stock/chart?ticker=${encodeURIComponent(ticker)}&range=${period.range}&interval=${period.interval}`
      );
      const data = await res.json();
      if (data.error) throw new Error(data.error);

      const candles: OHLCVCandle[] = data.candles;
      if (!candles.length) throw new Error('No price data available');

      const chartCandles = candles.map((c) => ({
        time: c.time as unknown as import('lightweight-charts').Time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }));

      const volumeData = candles.map((c) => ({
        time: c.time as unknown as import('lightweight-charts').Time,
        value: c.volume,
        color: c.close >= c.open ? '#3fb95055' : '#f8514955',
      }));

      candleSeriesRef.current.setData(chartCandles);
      volumeSeriesRef.current.setData(volumeData);
      chartRef.current?.timeScale().fitContent();

      const lastPrice = candles[candles.length - 1].close;
      setCurrentPrice(lastPrice);

      // Compute support/resistance on 1Y daily data if we have enough candles
      const analysisCandles = candles.length >= 60 ? candles : candles;
      const levels = findSupportResistanceLevels(analysisCandles);
      const buyZone = getBuyZone(levels, lastPrice);
      const sellZone = getSellZone(levels, lastPrice);

      // Clear previous price lines by recreating series (simpler approach)
      const supports = levels.filter((l) => l.type === 'support').slice(0, 3);
      const resistances = levels.filter((l) => l.type === 'resistance').slice(0, 3);

      supports.forEach((l) => {
        candleSeriesRef.current?.createPriceLine({
          price: l.price,
          color: '#3fb950',
          lineWidth: 1,
          lineStyle: l.strength > 2 ? LineStyle.Solid : LineStyle.Dashed,
          axisLabelVisible: true,
          title: `S${l.strength > 2 ? '★' : ''}`,
        });
      });

      resistances.forEach((l) => {
        candleSeriesRef.current?.createPriceLine({
          price: l.price,
          color: '#f85149',
          lineWidth: 1,
          lineStyle: l.strength > 2 ? LineStyle.Solid : LineStyle.Dashed,
          axisLabelVisible: true,
          title: `R${l.strength > 2 ? '★' : ''}`,
        });
      });

      if (buyZone) {
        candleSeriesRef.current?.createPriceLine({
          price: buyZone.lower,
          color: '#3fb95070',
          lineWidth: 2,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: true,
          title: '▼ BUY ZONE',
        });
        candleSeriesRef.current?.createPriceLine({
          price: buyZone.upper,
          color: '#3fb95070',
          lineWidth: 2,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: true,
          title: '▲ BUY ZONE',
        });
      }

      if (sellZone) {
        candleSeriesRef.current?.createPriceLine({
          price: sellZone.lower,
          color: '#f8514970',
          lineWidth: 2,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: true,
          title: '▼ SELL ZONE',
        });
        candleSeriesRef.current?.createPriceLine({
          price: sellZone.upper,
          color: '#f8514970',
          lineWidth: 2,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: true,
          title: '▲ SELL ZONE',
        });
      }

      setSrInfo({
        supports: supports.map((l) => l.price),
        resistances: resistances.map((l) => l.price),
        buyLower: buyZone?.lower ?? null,
        buyUpper: buyZone?.upper ?? null,
        sellLower: sellZone?.lower ?? null,
        sellUpper: sellZone?.upper ?? null,
      });
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, [ticker, period]);

  useEffect(() => {
    const cleanup = initChart();
    return () => { cleanup?.(); if (chartRef.current) { chartRef.current.remove(); chartRef.current = null; } };
  }, [initChart]);

  useEffect(() => {
    if (chartRef.current) loadData();
  }, [loadData]);

  return (
    <div className="bg-surface border border-border rounded-xl overflow-hidden">
      {/* Period selector */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border">
        <div className="flex gap-1">
          {PERIODS.map((p) => (
            <button
              key={p.label}
              onClick={() => setPeriod(p)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                period.label === p.label
                  ? 'bg-accent text-bg'
                  : 'text-muted hover:text-white hover:bg-white/5'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        {currentPrice != null && (
          <div className="text-xs text-muted hidden sm:flex items-center gap-3">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-0.5 bg-buy inline-block" /> Support
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-0.5 bg-sell inline-block" /> Resistance
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-0.5 bg-buy/50 inline-block border-dashed border-t border-buy" /> Buy Zone
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-0.5 bg-sell/50 inline-block" /> Sell Zone
            </span>
          </div>
        )}
      </div>

      {/* Chart */}
      <div className="relative">
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-surface/80 z-10">
            <Loader2 className="w-6 h-6 text-accent animate-spin" />
          </div>
        )}
        {error && (
          <div className="absolute inset-0 flex items-center justify-center bg-surface z-10 text-sm text-muted">
            {error}
          </div>
        )}
        <div ref={containerRef} className="w-full" style={{ height: 480 }} />
      </div>

      {/* SR level legend */}
      {srInfo && !loading && (
        <div className="px-4 py-3 border-t border-border text-xs text-muted flex flex-wrap gap-x-6 gap-y-1">
          {srInfo.supports.length > 0 && (
            <span>
              <span className="text-buy font-medium">Support: </span>
              {srInfo.supports.map((p) => p.toFixed(2)).join(' | ')}
            </span>
          )}
          {srInfo.resistances.length > 0 && (
            <span>
              <span className="text-sell font-medium">Resistance: </span>
              {srInfo.resistances.map((p) => p.toFixed(2)).join(' | ')}
            </span>
          )}
          {srInfo.buyLower != null && (
            <span>
              <span className="text-buy font-medium">Buy Zone: </span>
              {srInfo.buyLower.toFixed(2)} – {srInfo.buyUpper?.toFixed(2)}
            </span>
          )}
          {srInfo.sellLower != null && (
            <span>
              <span className="text-sell font-medium">Sell Zone: </span>
              {srInfo.sellLower.toFixed(2)} – {srInfo.sellUpper?.toFixed(2)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

'use client';

import { useEffect, useState } from 'react';
import { BarChart2, TrendingUp, TrendingDown, AlertTriangle, Clock, CheckCircle2, Loader2 } from 'lucide-react';
import type { StockAnalysis } from '@/lib/claude';
import type { SRLevel, Zone } from '@/lib/technical-analysis';

interface Props {
  ticker: string;
}

interface AnalysisData {
  analysis: StockAnalysis;
  levels: SRLevel[];
  buyZone: Zone | null;
  sellZone: Zone | null;
}

const SIGNAL_LABELS: Record<string, string> = {
  STRONG_BUY: 'Strong Buy',
  BUY: 'Buy',
  HOLD: 'Hold',
  SELL: 'Sell',
  STRONG_SELL: 'Strong Sell',
};

const RISK_COLORS: Record<string, string> = {
  LOW: 'text-buy',
  MEDIUM: 'text-yellow-400',
  HIGH: 'text-sell',
};

function Section({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm font-semibold text-white">
        {icon}
        {title}
      </div>
      <div className="text-sm text-gray-300 leading-relaxed pl-6">{children}</div>
    </div>
  );
}

export default function AIAnalysis({ ticker }: Props) {
  const [data, setData] = useState<AnalysisData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetch(`/api/stock/analysis?ticker=${encodeURIComponent(ticker)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.error) setError(d.error);
        else setData(d);
      })
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false));
  }, [ticker]);

  if (loading) {
    return (
      <div className="bg-surface border border-border rounded-xl p-6 flex items-center gap-3 text-muted">
        <Loader2 className="w-5 h-5 animate-spin text-accent" />
        <span className="text-sm">Running analysis…</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-surface border border-border rounded-xl p-6 text-sm text-muted">
        Analysis unavailable: {error ?? 'Unknown error'}
      </div>
    );
  }

  const { analysis, buyZone, sellZone } = data;
  const signal = analysis.overallSignal;

  return (
    <div className="bg-surface border border-border rounded-xl p-6 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-2">
          <BarChart2 className="w-5 h-5 text-accent" />
          <h2 className="text-base font-semibold text-white">Smart Analysis</h2>
          <span className="text-xs text-muted bg-border px-2 py-0.5 rounded">Rule-based engine</span>
        </div>
        <span className={`signal-badge signal-${signal}`}>
          {signal === 'STRONG_BUY' || signal === 'BUY' ? (
            <TrendingUp className="w-3.5 h-3.5" />
          ) : signal === 'STRONG_SELL' || signal === 'SELL' ? (
            <TrendingDown className="w-3.5 h-3.5" />
          ) : null}
          {SIGNAL_LABELS[signal]}
        </span>
      </div>

      {analysis.keyPoints.length > 0 && (
        <div className="bg-accent/5 border border-accent/20 rounded-lg p-4 space-y-2">
          <div className="text-xs font-semibold text-accent uppercase tracking-wide">Quick Summary</div>
          <ul className="space-y-1.5">
            {analysis.keyPoints.map((pt, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-gray-300">
                <CheckCircle2 className="w-3.5 h-3.5 text-accent mt-0.5 flex-shrink-0" />
                {pt}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <Section
          icon={<div className="w-4 h-4 rounded-full bg-gradient-to-br from-blue-400 to-accent flex-shrink-0" />}
          title="Support & Resistance Explained"
        >
          {analysis.supportResistanceExplanation}
        </Section>

        <Section
          icon={<TrendingUp className="w-4 h-4 text-buy flex-shrink-0" />}
          title="Buy Zone"
        >
          {buyZone && (
            <div className="inline-flex items-center gap-1 text-xs bg-buy/10 text-buy border border-buy/20 rounded px-2 py-0.5 mb-2 font-mono">
              ₹{buyZone.lower.toFixed(2)} – ₹{buyZone.upper.toFixed(2)}
            </div>
          )}
          <div>{analysis.buyZoneAnalysis}</div>
        </Section>

        <Section
          icon={<TrendingDown className="w-4 h-4 text-sell flex-shrink-0" />}
          title="Sell Zone"
        >
          {sellZone && (
            <div className="inline-flex items-center gap-1 text-xs bg-sell/10 text-sell border border-sell/20 rounded px-2 py-0.5 mb-2 font-mono">
              ₹{sellZone.lower.toFixed(2)} – ₹{sellZone.upper.toFixed(2)}
            </div>
          )}
          <div>{analysis.sellZoneAnalysis}</div>
        </Section>

        <Section
          icon={<Clock className="w-4 h-4 text-yellow-400 flex-shrink-0" />}
          title="Suggested Holding Period"
        >
          {analysis.holdingPeriod}
        </Section>

        <Section
          icon={<AlertTriangle className={`w-4 h-4 flex-shrink-0 ${RISK_COLORS[analysis.riskLevel]}`} />}
          title={`Risk Assessment — ${analysis.riskLevel}`}
        >
          <span className={`text-xs font-semibold ${RISK_COLORS[analysis.riskLevel]} mr-2`}>
            [{analysis.riskLevel} RISK]
          </span>
          {analysis.riskAssessment}
        </Section>

        <Section
          icon={<CheckCircle2 className="w-4 h-4 text-accent flex-shrink-0" />}
          title="Fundamental Outlook"
        >
          {analysis.fundamentalOutlook}
        </Section>
      </div>

      <p className="text-xs text-muted border-t border-border pt-4">
        Analysis is based on technical support/resistance levels and fundamental ratios. Not financial advice — always do your own research.
      </p>
    </div>
  );
}

import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Cell,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { ArrowLeft, Volume2, Waves } from 'lucide-react';
import { ENSO_1950_2026 } from '../data/ensoHistorical1950';
import ensoData from '../data/ensoNino34.json';
import type { EnsoPhase, EnsoYearRecord, SectionId } from '../types/climate';
import { ProbabilityBadge } from './ProbabilityBadge';

interface EnsoDashboardProps {
  isHighlighted: boolean;
  onExplainSection: (section: SectionId, customPrompt?: string) => void;
  onBackHome: () => void;
}

const PHASE_COLOR: Record<EnsoPhase, string> = {
  'El Niño': '#ea580c',
  'La Niña': '#0284c7',
  Neutral: '#10b981',
};

const PHASE_PILL: Record<EnsoPhase, string> = {
  'El Niño': 'bg-orange-50 text-orange-900 border-orange-200',
  'La Niña': 'bg-sky-50 text-sky-900 border-sky-200',
  Neutral: 'bg-emerald-50 text-emerald-900 border-emerald-200',
};

export const EnsoDashboard: React.FC<EnsoDashboardProps> = ({
  isHighlighted,
  onExplainSection,
  onBackHome,
}) => {
  const [phaseFilter, setPhaseFilter] = useState<'ALL' | EnsoPhase>('ALL');

  const filteredYears = useMemo(
    () =>
      phaseFilter === 'ALL'
        ? ENSO_1950_2026
        : ENSO_1950_2026.filter((y) => y.phase === phaseFilter),
    [phaseFilter]
  );

  const counts = useMemo(() => {
    const el = ENSO_1950_2026.filter((y) => y.phase === 'El Niño').length;
    const la = ENSO_1950_2026.filter((y) => y.phase === 'La Niña').length;
    const neu = ENSO_1950_2026.filter((y) => y.phase === 'Neutral').length;
    return { el, la, neu };
  }, []);

  return (
    <section
      id="section-enso"
      data-jarvis-section="enso"
      aria-labelledby="enso-heading"
      className={`glass-panel overflow-hidden ${isHighlighted ? 'jarvis-section-active' : ''}`}
    >
      <div className="glass-panel-header flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-[#141e46]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1 rounded-[10px] border border-[#C9BFEA] bg-white px-2.5 py-1 text-xs font-semibold text-[#141e46] hover:bg-[#DCEBFA]/50"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Overview
          </button>
          <h2 id="enso-heading" className="flex items-center gap-2 text-sm font-bold text-[#141e46] sm:text-base">
            <Waves className="h-4 w-4 text-[#4C5EA8]" aria-hidden="true" />
            <span>Pacific El Niño (NOAA Niño 3.4: 1950–2026)</span>
          </h2>
        </div>

        <button
          type="button"
          onClick={() => onExplainSection('enso')}
          className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#141e46] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#22306b]"
        >
          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Explain Graph Aloud</span>
        </button>
      </div>

      <div className="space-y-5 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <ProbabilityBadge text={ensoData.metadata.currentOutlookText} tone="amber" />
            <ProbabilityBadge text={ensoData.metadata.laNinaTransitionText} tone="sky" />
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter ENSO phase">
            {(
              [
                { id: 'ALL', label: `All 77 Years` },
                { id: 'El Niño', label: `El Niño (${counts.el})` },
                { id: 'La Niña', label: `La Niña (${counts.la})` },
                { id: 'Neutral', label: `Neutral (${counts.neu})` },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setPhaseFilter(btn.id)}
                aria-pressed={phaseFilter === btn.id}
                className={`rounded-[8px] border px-2.5 py-1 text-xs font-semibold transition ${
                  phaseFilter === btn.id
                    ? 'border-emerald-700 bg-emerald-700 text-white'
                    : 'border-slate-200 bg-white/80 text-slate-700 hover:bg-white'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-[12px] border border-slate-200/80 bg-white/75 p-4">
          <h3 className="text-sm font-semibold text-slate-900">
            NOAA Niño 3.4 SST Anomaly (1950–2026) Coloured by El Niño / La Niña / Neutral
          </h3>
          <p className="mb-3 text-xs text-slate-600">
            Orange ≥ +0.5°C (El Niño) • Sky-Blue ≤ -0.5°C (La Niña) • Emerald Neutral (-0.5°C to +0.5°C)
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={filteredYears} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#475569' }} minTickGap={16} />
                <YAxis domain={[-1.8, 2.4]} tick={{ fontSize: 11, fill: '#475569' }} unit="°" />
                <Tooltip
                  formatter={(value: number) => [`${value > 0 ? '+' : ''}${value}°C`, 'Niño 3.4 Anomaly']}
                  labelFormatter={(_, payload) => {
                    const row = payload?.[0]?.payload as EnsoYearRecord | undefined;
                    return row
                      ? `${row.season} • ${row.phase} (${row.strength}) | India rain: ${row.indiaMonsoonDeparturePct}% | ${row.probabilityText}`
                      : '';
                  }}
                />
                <ReferenceLine y={0.5} stroke="#ea580c" strokeDasharray="4 4" label={{ value: '+0.5°C El Niño', position: 'insideTopRight', fontSize: 10, fill: '#c2410c' }} />
                <ReferenceLine y={0} stroke="#94a3b8" />
                <ReferenceLine y={-0.5} stroke="#0284c7" strokeDasharray="4 4" label={{ value: '-0.5°C La Niña', position: 'insideBottomRight', fontSize: 10, fill: '#0369a1' }} />
                <Bar dataKey="nino34AnomalyC" barSize={8}>
                  {filteredYears.map((entry) => (
                    <Cell key={entry.year} fill={PHASE_COLOR[entry.phase]} />
                  ))}
                </Bar>
                <Line
                  type="monotone"
                  dataKey="nino34AnomalyC"
                  stroke="#0f172a"
                  strokeWidth={1.4}
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-600">
            Recent &amp; Notable ENSO Years (1997–2026)
          </h3>
          <div className="flex flex-wrap gap-2">
            {ENSO_1950_2026.filter((y) => y.year >= 1997).map((y) => (
              <div
                key={y.year}
                className={`rounded-[8px] border px-2.5 py-1 text-xs font-medium ${PHASE_PILL[y.phase]}`}
                title={y.probabilityText}
              >
                <span className="font-semibold">{y.season}:</span> {y.phase} ({y.nino34AnomalyC > 0 ? '+' : ''}{y.nino34AnomalyC}°C, India {y.indiaMonsoonDeparturePct > 0 ? '+' : ''}{y.indiaMonsoonDeparturePct}%)
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

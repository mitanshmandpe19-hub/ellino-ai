import React from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { ArrowLeft, CalendarDays, Droplet, Sprout, Volume2 } from 'lucide-react';
import agriPlanning from '../data/agriPlanning.json';
import type { LeadTimeMonthPlan, RegionMetrics, SectionId } from '../types/climate';
import { ProbabilityBadge } from './ProbabilityBadge';

interface LeadTimePlannerProps {
  activeRegion: RegionMetrics;
  isHighlighted: boolean;
  onExplainSection: (section: SectionId) => void;
  onBackHome: () => void;
}

const RISK_STYLE: Record<LeadTimeMonthPlan['riskTag'], string> = {
  High: 'bg-rose-50 text-rose-800 border-rose-200',
  Moderate: 'bg-amber-50 text-amber-900 border-amber-200',
  Low: 'bg-emerald-50 text-emerald-800 border-emerald-200',
};

export const LeadTimePlanner: React.FC<LeadTimePlannerProps> = ({
  activeRegion,
  isHighlighted,
  onExplainSection,
  onBackHome,
}) => {
  const plan = agriPlanning.leadTimePlanner as LeadTimeMonthPlan[];

  return (
    <section
      id="section-planner"
      data-jarvis-section="planner"
      aria-labelledby="planner-heading"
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
          <h2 id="planner-heading" className="flex items-center gap-2 text-sm font-bold text-[#141e46] sm:text-base">
            <CalendarDays className="h-4 w-4 text-[#4C5EA8]" aria-hidden="true" />
            <span>Lead-Time Planner for {activeRegion.name} (Month-by-Month Risk Timeline)</span>
          </h2>
        </div>

        <button
          type="button"
          onClick={() => onExplainSection('planner')}
          className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#141e46] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#22306b]"
        >
          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Explain Timeline Aloud</span>
        </button>
      </div>

      <div className="space-y-5 p-5">
        <div className="rounded-[12px] border border-slate-200/80 bg-white/75 p-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Monthly Crop Water Demand vs Expected El Niño Rainfall (mm)
          </h3>
          <div className="mt-2 h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={plan} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} unit=" mm" />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="expectedRainMm" name="Expected Rain (mm)" fill="#0284c7" radius={[4, 4, 0, 0]} />
                <Line
                  type="monotone"
                  dataKey="waterNeedMm"
                  name="Crop Water Need (mm)"
                  stroke="#ea580c"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {plan.map((item) => (
            <article
              key={item.month}
              className="flex flex-col justify-between rounded-[12px] border border-slate-200 bg-white/80 p-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-slate-900">{item.month}</h3>
                  <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${RISK_STYLE[item.riskTag]}`}>
                    {item.riskTag} Risk
                  </span>
                </div>
                <p className="text-xs font-medium text-emerald-700">{item.seasonStage}</p>

                <div className="mt-2.5 space-y-1.5">
                  <ProbabilityBadge text={item.rainOutlookProb} tone="sky" compact />
                  <ProbabilityBadge text={item.tempOutlookProb} tone="amber" compact />
                </div>

                <div className="mt-3 space-y-2 text-xs text-slate-700">
                  <p>
                    <strong className="inline-flex items-center gap-1 text-emerald-700">
                      <Sprout className="h-3.5 w-3.5" aria-hidden="true" />
                      Crop &amp; Sowing:
                    </strong>{' '}
                    {item.sowingAction}
                  </p>
                  <p>
                    <strong className="inline-flex items-center gap-1 text-sky-700">
                      <Droplet className="h-3.5 w-3.5" aria-hidden="true" />
                      Irrigation:
                    </strong>{' '}
                    {item.irrigationAction}
                  </p>
                </div>
              </div>

              <div className="mt-3 border-t border-slate-200 pt-2 text-[11px] font-medium text-slate-600">
                Focus: {item.cropFocus}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
};

import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Legend,
} from 'recharts';
import { ArrowDownUp, ArrowLeft, CloudRain, Search, Volume2 } from 'lucide-react';
import { MONTHLY_INDIA_ANOMALY_SERIES } from '../data/ensoHistorical1950';
import type { RegionMetrics, SectionId } from '../types/climate';
import { ProbabilityBadge } from './ProbabilityBadge';

interface StateRankingSectionProps {
  states: RegionMetrics[];
  selectedStateId: string;
  isHighlighted: boolean;
  onSelectState: (stateId: string) => void;
  onExplainSection: (section: SectionId) => void;
  onBackHome: () => void;
  focusMode?: 'anomalies' | 'ranking';
}

type SortKey = 'name' | 'rainfallDeparturePct' | 'tempAnomalyC' | 'combinedRiskScore';
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export const StateRankingSection: React.FC<StateRankingSectionProps> = ({
  states,
  selectedStateId,
  isHighlighted,
  onSelectState,
  onExplainSection,
  onBackHome,
  focusMode = 'anomalies',
}) => {
  const [sortKey, setSortKey] = useState<SortKey>('combinedRiskScore');
  const [sortDir, setSortDir] = useState<'ascending' | 'descending'>('descending');
  const [query, setQuery] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const handleSort = (key: SortKey, label: string) => {
    const nextDir: 'ascending' | 'descending' =
      sortKey === key ? (sortDir === 'ascending' ? 'descending' : 'ascending') : 'descending';
    setSortKey(key);
    setSortDir(nextDir);
    setStatusMessage(`Sorted state ranking by ${label}, ${nextDir}`);
  };

  const filteredAndSorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? states.filter(
          (s) =>
            s.name.toLowerCase().includes(q) ||
            s.subLabel.toLowerCase().includes(q) ||
            s.primaryCrops.some((c) => c.toLowerCase().includes(q))
        )
      : [...states];

    const factor = sortDir === 'ascending' ? 1 : -1;
    return list.sort((a, b) =>
      sortKey === 'name' ? factor * collator.compare(a.name, b.name) : factor * (a[sortKey] - b[sortKey])
    );
  }, [states, query, sortKey, sortDir]);

  const mostAndLeastAffected = useMemo(() => {
    const sorted = [...states].sort((a, b) => b.combinedRiskScore - a.combinedRiskScore);
    return [...sorted.slice(0, 7), ...sorted.slice(-5)];
  }, [states]);

  return (
    <section
      id="section-ranking"
      data-jarvis-section="ranking"
      aria-labelledby="ranking-heading"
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
          <h2 id="ranking-heading" className="flex items-center gap-2 text-sm font-bold text-[#141e46] sm:text-base">
            <CloudRain className="h-4 w-4 text-[#4C5EA8]" aria-hidden="true" />
            <span>
              {focusMode === 'ranking'
                ? 'State Ranking: Most & Least Affected Indian States'
                : 'India Rainfall & Temperature Anomalies'}
            </span>
          </h2>
        </div>

        <button
          type="button"
          onClick={() => onExplainSection('ranking')}
          className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#141e46] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#22306b]"
        >
          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Explain Charts Aloud</span>
        </button>
      </div>

      <div className="space-y-5 p-5">
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-[12px] border border-slate-200/80 bg-white/75 p-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Monthly India Rainfall (%) &amp; Temperature (°C) Anomaly
            </h3>
            <p className="mb-3 text-xs text-slate-600">
              Expected El Niño departure month by month vs each month&apos;s historical normal.
            </p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={MONTHLY_INDIA_ANOMALY_SERIES} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis yAxisId="rain" tick={{ fontSize: 11, fill: '#0369a1' }} unit="%" />
                  <YAxis yAxisId="temp" orientation="right" tick={{ fontSize: 11, fill: '#dc2626' }} unit="°" />
                  <Tooltip
                    labelFormatter={(_, payload) => {
                      const row = payload?.[0]?.payload as { month?: string; probLabel?: string } | undefined;
                      return `${row?.month ?? ''} — ${row?.probLabel ?? ''}`;
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <ReferenceLine yAxisId="rain" y={0} stroke="#94a3b8" />
                  <Bar yAxisId="rain" dataKey="rainfallPct" name="Rainfall Anomaly (%)" fill="#0284c7" radius={[4, 4, 0, 0]} />
                  <Line yAxisId="temp" type="monotone" dataKey="tempAnomalyC" name="Temp Anomaly (+°C)" stroke="#dc2626" strokeWidth={2.5} dot={{ r: 3.5 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-[12px] border border-slate-200/80 bg-white/75 p-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Most vs Least Affected Indian States (vs Each State&apos;s Own Normal)
            </h3>
            <p className="mb-3 text-xs text-slate-600">
              Left 7: highest rainfall deficit &amp; heat • Right 5: least affected Northeast/Island states.
            </p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={mostAndLeastAffected} margin={{ top: 10, right: 16, left: -12, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="id" tick={{ fontSize: 11, fill: '#475569' }} interval={0} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip
                    formatter={(val: number, name: string) =>
                      name === 'rainfallDeparturePct'
                        ? [`${val}% vs state normal`, 'Rain Departure']
                        : [`+${(val / 10).toFixed(1)}°C`, 'Temp Anomaly']
                    }
                    labelFormatter={(id) => {
                      const st = states.find((s) => s.id === id);
                      return st ? `${st.name} — ${st.rainfallProbText}` : String(id);
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <ReferenceLine y={0} stroke="#94a3b8" />
                  <Bar dataKey="rainfallDeparturePct" name="Rainfall Departure (%)" fill="#ea580c" radius={[4, 4, 0, 0]} />
                  <Bar
                    dataKey={(r: RegionMetrics) => Math.round(r.tempAnomalyC * 10)}
                    name="Temp Anomaly (°C × 10)"
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <search>
            <label htmlFor="state-filter" className="visually-hidden">
              Filter states or crops
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" aria-hidden="true" />
              <input
                id="state-filter"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search state, UT, or crop (e.g. Maharashtra, Cotton)..."
                className="min-h-10 w-72 max-w-full rounded-[10px] border border-slate-300 bg-white/90 pr-3 pl-9 text-sm text-slate-900"
              />
            </div>
          </search>
          <p className="text-xs font-medium text-slate-600">
            Showing {filteredAndSorted.length} of {states.length} Indian states &amp; UTs.
          </p>
        </div>

        <div role="status" className="visually-hidden">
          {statusMessage}
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-labelledby="ranking-table-caption"
          className="max-h-[380px] overflow-auto rounded-[12px] border border-slate-200 bg-white/90"
        >
          <table className="min-w-[780px] w-full border-separate border-spacing-0 text-left text-sm">
            <caption id="ranking-table-caption" className="visually-hidden">
              Indian states ranked by El Niño rainfall and temperature impact versus each state&apos;s own normal
            </caption>
            <thead className="sticky top-0 z-10 bg-slate-100 text-xs font-semibold uppercase tracking-wider text-slate-700">
              <tr>
                <th scope="col" className="border-b border-slate-200 px-3 py-3" aria-sort={sortKey === 'name' ? sortDir : undefined}>
                  <button
                    type="button"
                    aria-description="Sortable"
                    onClick={() => handleSort('name', 'State')}
                    className="inline-flex min-h-6 items-center gap-1 font-semibold text-slate-900 hover:text-emerald-700"
                  >
                    <span>State / UT</span>
                    <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" className="border-b border-slate-200 px-3 py-3" aria-sort={sortKey === 'rainfallDeparturePct' ? sortDir : undefined}>
                  <button
                    type="button"
                    aria-description="Sortable"
                    onClick={() => handleSort('rainfallDeparturePct', 'Rainfall Departure')}
                    className="inline-flex min-h-6 items-center gap-1 font-semibold text-slate-900 hover:text-emerald-700"
                  >
                    <span>Rain vs Normal</span>
                    <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" className="border-b border-slate-200 px-3 py-3" aria-sort={sortKey === 'tempAnomalyC' ? sortDir : undefined}>
                  <button
                    type="button"
                    aria-description="Sortable"
                    onClick={() => handleSort('tempAnomalyC', 'Temperature Anomaly')}
                    className="inline-flex min-h-6 items-center gap-1 font-semibold text-slate-900 hover:text-emerald-700"
                  >
                    <span>Temp Anomaly</span>
                    <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" className="border-b border-slate-200 px-3 py-3" aria-sort={sortKey === 'combinedRiskScore' ? sortDir : undefined}>
                  <button
                    type="button"
                    aria-description="Sortable"
                    onClick={() => handleSort('combinedRiskScore', 'Combined Risk')}
                    className="inline-flex min-h-6 items-center gap-1 font-semibold text-slate-900 hover:text-emerald-700"
                  >
                    <span>Risk Score</span>
                    <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" className="border-b border-slate-200 px-3 py-3">
                  Probability &amp; Confidence Estimate
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredAndSorted.map((st) => {
                const isSelected = st.id === selectedStateId;
                return (
                  <tr
                    key={st.id}
                    onClick={() => onSelectState(st.id)}
                    className={`cursor-pointer transition hover:bg-emerald-50/70 ${
                      isSelected ? 'bg-emerald-50' : ''
                    }`}
                  >
                    <th scope="row" className="sticky left-0 bg-inherit px-3 py-2.5 font-semibold text-slate-900">
                      <div>{st.name}</div>
                      <div className="text-xs font-normal text-slate-500">Normal: {st.normalRainfallMm} mm</div>
                    </th>
                    <td className="px-3 py-2.5 font-semibold text-sky-700">{st.rainfallDeparturePct}%</td>
                    <td className="px-3 py-2.5 font-semibold text-rose-600">+{st.tempAnomalyC}°C</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          st.combinedRiskScore >= 80
                            ? 'border-rose-200 bg-rose-50 text-rose-800'
                            : st.combinedRiskScore >= 65
                              ? 'border-amber-200 bg-amber-50 text-amber-800'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        }`}
                      >
                        {st.combinedRiskScore}/100 ({st.combinedRiskLevel})
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <ProbabilityBadge text={st.rainfallProbText} confidence={st.confidence} tone="amber" compact />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};

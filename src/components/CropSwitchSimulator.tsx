import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { ArrowLeft, Droplets, IndianRupee, Repeat, Volume2 } from 'lucide-react';
import agriPlanning from '../data/agriPlanning.json';
import type { CropSwitchOption, RegionMetrics, SectionId } from '../types/climate';
import { ProbabilityBadge } from './ProbabilityBadge';

interface CropSwitchSimulatorProps {
  activeRegion: RegionMetrics;
  isHighlighted: boolean;
  onExplainSection: (section: SectionId) => void;
  onBackHome: () => void;
}

type ScenarioMode = 'moderate' | 'strong' | 'neutral';

export const CropSwitchSimulator: React.FC<CropSwitchSimulatorProps> = ({
  activeRegion,
  isHighlighted,
  onExplainSection,
  onBackHome,
}) => {
  const options = agriPlanning.cropSwitchSimulator as CropSwitchOption[];
  const [selectedId, setSelectedId] = useState(options[0].id);
  const [acres, setAcres] = useState(4);
  const [scenario, setScenario] = useState<ScenarioMode>('moderate');

  const selected = useMemo(
    () => options.find((o) => o.id === selectedId) ?? options[0],
    [options, selectedId]
  );

  const simulated = useMemo(() => {
    const modFactor = scenario === 'strong' ? -9 : scenario === 'neutral' ? 12 : 0;
    const currentSurvival = Math.min(95, Math.max(25, selected.currentSurvivalProbElNino + modFactor));
    const switchSurvival = Math.min(96, Math.max(45, selected.survivalProbElNino + Math.round(modFactor * 0.4)));

    const incomeAdj = scenario === 'strong' ? 0.85 : scenario === 'neutral' ? 1.12 : 1;
    const currentMin = Math.round(selected.currentNetIncomeInrPerAcre[0] * acres * incomeAdj);
    const currentMax = Math.round(selected.currentNetIncomeInrPerAcre[1] * acres * incomeAdj);
    const switchMin = Math.round(selected.expectedNetIncomeInrPerAcre[0] * acres * incomeAdj);
    const switchMax = Math.round(selected.expectedNetIncomeInrPerAcre[1] * acres * incomeAdj);

    const baselineWaterMm = 720;
    const recommendedWaterMm = Math.round(baselineWaterMm * (1 - selected.waterSavedPct / 100));

    const chartData = [
      { metric: 'Yield Survival (%)', Current: currentSurvival, Recommended: switchSurvival },
      { metric: 'Water Need (cm)', Current: Math.round(baselineWaterMm / 10), Recommended: Math.round(recommendedWaterMm / 10) },
    ];

    const confidence = scenario === 'strong' ? 'low confidence' : selected.confidence;

    return {
      currentIncomeRange: `₹${currentMin.toLocaleString('en-IN')} – ₹${currentMax.toLocaleString('en-IN')}`,
      switchIncomeRange: `₹${switchMin.toLocaleString('en-IN')} – ₹${switchMax.toLocaleString('en-IN')}`,
      switchProbLabel: `about ${switchSurvival}% chance of stable harvest, ${confidence}`,
      currentProbLabel: `about ${currentSurvival}% chance of avoiding drought yield loss, ${confidence}`,
      waterProbLabel: `about ${selected.waterSavedPct}% water saved (~${recommendedWaterMm}mm vs ${baselineWaterMm}mm), ${selected.confidence}`,
      chartData,
    };
  }, [selected, acres, scenario]);

  return (
    <section
      id="section-simulator"
      data-jarvis-section="simulator"
      aria-labelledby="simulator-heading"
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
          <h2 id="simulator-heading" className="flex items-center gap-2 text-sm font-bold text-[#141e46] sm:text-base">
            <Repeat className="h-4 w-4 text-[#4C5EA8]" aria-hidden="true" />
            <span>Crop Switch Simulator — Cotton vs Pigeon Pea ({activeRegion.name})</span>
          </h2>
        </div>

        <button
          type="button"
          onClick={() => onExplainSection('simulator')}
          className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#141e46] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#22306b]"
        >
          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Explain Simulator Aloud</span>
        </button>
      </div>

      <div className="space-y-5 p-5">
        <div className="grid gap-4 rounded-[12px] border border-slate-200 bg-white/75 p-4 md:grid-cols-3">
          <div>
            <label htmlFor="crop-switch-select" className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
              1. Choose Crop Transition
            </label>
            <select
              id="crop-switch-select"
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="mt-1.5 min-h-10 w-full rounded-[8px] border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900"
            >
              {options.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.currentCrop} → {opt.recommendedCrop}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="farm-acres-range" className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
              2. Plot Area: <span className="text-emerald-700">{acres} acres</span>
            </label>
            <input
              id="farm-acres-range"
              type="range"
              min={1}
              max={25}
              value={acres}
              onChange={(e) => setAcres(Number(e.target.value))}
              className="mt-3 w-full accent-emerald-700"
            />
            <div className="flex justify-between text-[11px] text-slate-500">
              <span>1 acre</span>
              <span>12 acres</span>
              <span>25 acres</span>
            </div>
          </div>

          <fieldset>
            <legend className="text-xs font-semibold uppercase tracking-wide text-slate-700">
              3. ENSO Intensity Scenario
            </legend>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {(
                [
                  { id: 'moderate', label: 'Moderate El Niño' },
                  { id: 'strong', label: 'Strong El Niño' },
                  { id: 'neutral', label: 'Neutral' },
                ] as const
              ).map((sc) => (
                <label
                  key={sc.id}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[8px] border px-2.5 py-1.5 text-xs font-semibold ${
                    scenario === sc.id
                      ? 'border-emerald-700 bg-emerald-700 text-white'
                      : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  <input
                    type="radio"
                    name="enso-scenario"
                    value={sc.id}
                    checked={scenario === sc.id}
                    onChange={() => setScenario(sc.id)}
                    className="visually-hidden"
                  />
                  <span>{sc.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>

        <div className="grid gap-5 lg:grid-cols-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:col-span-3">
            <div className="rounded-[12px] border border-rose-200 bg-rose-50/85 p-4">
              <span className="text-xs font-semibold uppercase tracking-wider text-rose-700">Baseline Crop</span>
              <h3 className="mt-1 text-base font-bold text-slate-900">{selected.currentCrop}</h3>
              <div className="mt-2.5">
                <ProbabilityBadge text={simulated.currentProbLabel} tone="rose" compact />
              </div>
              <p className="mt-3 flex items-center gap-1 text-sm font-semibold text-slate-900">
                <IndianRupee className="h-4 w-4 text-rose-600" aria-hidden="true" />
                Est. Net ({acres} ac): {simulated.currentIncomeRange}
              </p>
              <p className="mt-1 text-xs text-slate-600">Higher sensitivity to 12+ day July/Sept dry breaks.</p>
            </div>

            <div className="rounded-[12px] border border-emerald-300 bg-emerald-50/90 p-4">
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Recommended Switch</span>
              <h3 className="mt-1 text-base font-bold text-emerald-950">{selected.recommendedCrop}</h3>
              <p className="text-xs font-medium text-emerald-800">Variety: {selected.variety}</p>
              <div className="mt-2 space-y-1.5">
                <ProbabilityBadge text={simulated.switchProbLabel} tone="emerald" compact />
                <ProbabilityBadge text={simulated.waterProbLabel} tone="sky" compact />
              </div>
              <p className="mt-3 flex items-center gap-1 text-sm font-bold text-emerald-950">
                <IndianRupee className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                Est. Net ({acres} ac): {simulated.switchIncomeRange}
              </p>
              <p className="mt-1 flex items-start gap-1 text-xs text-slate-700">
                <Droplets className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600" aria-hidden="true" />
                <span>{selected.keyPractice}</span>
              </p>
            </div>
          </div>

          <div className="rounded-[12px] border border-slate-200 bg-white/80 p-4 lg:col-span-2">
            <h3 className="text-sm font-semibold text-slate-900">Yield Survival (%) &amp; Water Need (cm)</h3>
            <div className="mt-2 h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={simulated.chartData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="metric" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="Current" fill="#ea580c" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Recommended" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              <strong>Window:</strong> {selected.sowingWindow}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};

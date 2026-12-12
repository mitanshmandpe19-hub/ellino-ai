import React from 'react';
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
import { ArrowLeft, MapPin, Volume2 } from 'lucide-react';
import { MAHARASHTRA_RESERVOIRS } from '../data/ensoHistorical1950';
import type { MapLayerKey, RegionMetrics, SectionId } from '../types/climate';
import { AgriMapSection } from './AgriMapSection';
import { ProbabilityBadge } from './ProbabilityBadge';

interface MaharashtraDetailPageProps {
  states: RegionMetrics[];
  districts: RegionMetrics[];
  selectedStateId: string;
  selectedDistrictId: string;
  activeRegion: RegionMetrics;
  isHighlighted: boolean;
  controlledLayer?: MapLayerKey;
  onLayerChange?: (layer: MapLayerKey) => void;
  onSelectState: (id: string) => void;
  onSelectDistrict: (id: string) => void;
  onExplainSection: (section: SectionId, customPrompt?: string) => void;
  onBackHome: () => void;
}

const NAGPUR_RAIN_PROB_BINS = [
  { category: 'Severely Deficient (<-25%)', probPct: 24 },
  { category: 'Below Normal (-10% to -25%)', probPct: 46 },
  { category: 'Near Normal (-10% to +10%)', probPct: 22 },
  { category: 'Above Normal (>+10%)', probPct: 8 },
];

export const MaharashtraDetailPage: React.FC<MaharashtraDetailPageProps> = ({
  states,
  districts,
  selectedStateId,
  selectedDistrictId,
  activeRegion,
  isHighlighted,
  controlledLayer,
  onLayerChange,
  onSelectState,
  onSelectDistrict,
  onExplainSection,
  onBackHome,
}) => {
  const nagpur = districts.find((d) => d.id === 'NAGPUR') ?? activeRegion;

  return (
    <div className="space-y-5">
      <section className="glass-panel overflow-hidden">
        <div className="glass-panel-header flex flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1 rounded-[8px] border border-[#C9BFEA] bg-white/80 px-2.5 py-1 text-xs font-semibold text-[#141e46] hover:bg-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Overview
            </button>
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#141e46] sm:text-base">
              <MapPin className="h-4 w-4 text-red-500" aria-hidden="true" />
              <span>Maharashtra &amp; Nagpur Forecast (Rainfall Probability &amp; Reservoirs)</span>
            </h2>
          </div>

          <button
            type="button"
            onClick={() =>
              onExplainSection(
                'map',
                `For Nagpur in Maharashtra, ${nagpur.rainfallProbText}. Totladoh and Kamptee Khairi reservoirs are around 44 to 46 percent live storage, so wait for 75mm rain before sowing.`
              )
            }
            className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#141e46] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1e2d66]"
          >
            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Explain Nagpur Charts Aloud</span>
          </button>
        </div>

        <div className="grid gap-5 p-5 lg:grid-cols-2">
          <div className="rounded-[12px] border border-slate-200/80 bg-white/75 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Nagpur JJAS Rainfall Category Probabilities (%)
              </h3>
              <ProbabilityBadge text={nagpur.rainfallProbText} tone="amber" compact />
            </div>
            <p className="mt-1 mb-3 text-xs text-slate-600">
              Combined below-normal chance: 24% + 46% = <strong>about 70% chance of below-normal rain, medium confidence</strong>.
            </p>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={NAGPUR_RAIN_PROB_BINS} margin={{ top: 10, right: 14, left: -12, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="category" tick={{ fontSize: 10, fill: '#475569' }} interval={0} />
                  <YAxis domain={[0, 60]} tick={{ fontSize: 11, fill: '#475569' }} unit="%" />
                  <Tooltip formatter={(v: number) => [`about ${v}% chance`, 'Probability']} />
                  <Bar dataKey="probPct" name="Probability (%)" fill="#ea580c" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-[12px] border border-slate-200/80 bg-white/75 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Maharashtra Major Reservoir Live Storage vs Normal (%)
              </h3>
              <ProbabilityBadge text={nagpur.reservoirProbText} tone="sky" compact />
            </div>
            <p className="mt-1 mb-3 text-xs text-slate-600">
              Totladoh (Pench) and Kamptee Khairi feed Nagpur orchards &amp; Rabi irrigation.
            </p>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={MAHARASHTRA_RESERVOIRS} margin={{ top: 10, right: 14, left: -12, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#475569' }} interval={0} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} unit="%" />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="storagePct" name="Current Storage (%)" fill="#0284c7" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="normalPct" name="Historical Normal (%)" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </section>

      <AgriMapSection
        states={states}
        districts={districts}
        selectedStateId={selectedStateId}
        selectedDistrictId={selectedDistrictId}
        activeRegion={activeRegion}
        isHighlighted={isHighlighted}
        initialScope="maharashtra"
        controlledLayer={controlledLayer}
        onLayerChange={onLayerChange}
        onSelectState={onSelectState}
        onSelectDistrict={onSelectDistrict}
        onExplainSection={onExplainSection}
        onBackHome={onBackHome}
      />
    </div>
  );
};

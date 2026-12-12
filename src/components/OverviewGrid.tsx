import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
} from 'recharts';
import {
  CalendarDays,
  ChevronRight,
  CloudRain,
  MapPin,
  Repeat,
  Sprout,
  Thermometer,
  Volume2,
  Waves,
} from 'lucide-react';
import ensoData from '../data/ensoNino34.json';
import { MONTHLY_INDIA_ANOMALY_SERIES } from '../data/ensoHistorical1950';
import type { PageId, RegionMetrics, SectionId } from '../types/climate';
import {
  projectIndiaStates,
  projectMaharashtraDistricts,
} from '../utils/indiaGeoMaps';
import { ProbabilityBadge } from './ProbabilityBadge';

interface OverviewGridProps {
  states: RegionMetrics[];
  districts: RegionMetrics[];
  activeRegion: RegionMetrics;
  highlightedSection: SectionId | null;
  onSelectTab: (tab: PageId) => void;
  onExplainSection: (section: SectionId, customPrompt?: string) => void;
}

// One semantic risk accent ramp: green -> amber -> red
function getRiskColor(score: number): string {
  if (score >= 76) return '#ef4444';
  if (score >= 52) return '#f59e0b';
  return '#10b981';
}

export const OverviewGrid: React.FC<OverviewGridProps> = ({
  states,
  districts,
  activeRegion,
  highlightedSection,
  onSelectTab,
  onExplainSection,
}) => {
  const nagpur = districts.find((d) => d.id === 'NAGPUR') ?? activeRegion;

  const stateMap = useMemo(() => new Map(states.map((s) => [s.id, s])), [states]);
  const districtMap = useMemo(() => new Map(districts.map((d) => [d.id, d])), [districts]);

  const indiaPaths = useMemo(() => projectIndiaStates(154, 140, 6), []);
  const mhPaths = useMemo(() => projectMaharashtraDistricts(170, 126, 6), []);
  const nagpurFeature = useMemo(() => mhPaths.find((d) => d.regionId === 'NAGPUR'), [mhPaths]);

  const needleDeg = Math.max(-78, Math.min(78, (ensoData.metadata.currentNino34C / 2.0) * 78));

  return (
    <div className="space-y-4">
      {/* Row 1: Pacific El Niño Gauge + Sparkline | India Rainfall & Temp | India Drought Map */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* 1. Pacific El Niño */}
        <article
          id="section-enso"
          data-jarvis-section="enso"
          className={`glass-panel glass-card-interactive flex flex-col justify-between p-4 ${
            highlightedSection === 'enso' ? 'jarvis-section-active' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onSelectTab('enso')}
              className="flex items-center gap-2 text-sm font-bold text-[#141e46] hover:underline"
            >
              <Waves className="h-4 w-4 text-sky-600" aria-hidden="true" />
              <span>Pacific El Niño Status</span>
            </button>
            <button
              type="button"
              onClick={() => onExplainSection('enso')}
              aria-label="Jarvis explain Pacific El Niño"
              className="rounded-lg border border-[#C9BFEA] bg-[#E6E0F8]/70 p-1.5 text-[#141e46] hover:bg-[#E6E0F8]"
            >
              <Volume2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onSelectTab('enso')}
            className="mt-2 flex items-center justify-between gap-3 text-left"
          >
            <svg viewBox="0 0 180 100" className="h-24 w-36 shrink-0" role="img" aria-label="El Niño gauge">
              <path d="M 18 88 A 72 72 0 0 1 65 20" fill="none" stroke="#10b981" strokeWidth="16" strokeLinecap="round" />
              <path d="M 70 19 A 72 72 0 0 1 110 19" fill="none" stroke="#f59e0b" strokeWidth="16" strokeLinecap="round" />
              <path d="M 115 20 A 72 72 0 0 1 162 88" fill="none" stroke="#ef4444" strokeWidth="16" strokeLinecap="round" />
              <g transform={`translate(90, 88) rotate(${needleDeg})`}>
                <polygon points="-3.5,0 3.5,0 0,-56" fill="#141e46" />
                <circle cx="0" cy="0" r="6" fill="#141e46" />
              </g>
            </svg>

            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-extrabold text-[#141e46]">
                  +{ensoData.metadata.currentNino34C}°C
                </span>
                <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700">
                  El Niño
                </span>
              </div>
              <div className="mt-1.5 h-10 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={ensoData.monthlySeries.slice(0, 8)}>
                    <Area type="monotone" dataKey="oniC" stroke="#f59e0b" strokeWidth={2} fill="#fef3c7" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </button>

          <div className="mt-2 flex items-center justify-between gap-2">
            <ProbabilityBadge text="about 72% chance persisting, medium confidence" tone="amber" compact />
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          </div>
        </article>

        {/* 2. India Rainfall & Temperature */}
        <article
          id="section-ranking"
          data-jarvis-section="ranking"
          className={`glass-panel glass-card-interactive flex flex-col justify-between p-4 ${
            highlightedSection === 'ranking' ? 'jarvis-section-active' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onSelectTab('rainfall-temp')}
              className="flex items-center gap-2 text-sm font-bold text-[#141e46] hover:underline"
            >
              <CloudRain className="h-4 w-4 text-sky-600" aria-hidden="true" />
              <span>India Rainfall &amp; Temperature</span>
            </button>
            <button
              type="button"
              onClick={() => onExplainSection('ranking')}
              aria-label="Jarvis explain India Rainfall and Temperature"
              className="rounded-lg border border-[#C9BFEA] bg-[#E6E0F8]/70 p-1.5 text-[#141e46] hover:bg-[#E6E0F8]"
            >
              <Volume2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onSelectTab('rainfall-temp')}
            className="mt-2 grid grid-cols-2 gap-3 text-left"
          >
            <div className="rounded-[12px] border border-[#C9BFEA] bg-[#DCEBFA]/45 p-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#141e46]">
                <CloudRain className="h-4 w-4 text-sky-600" aria-hidden="true" />
                <span>Rainfall</span>
              </div>
              <p className="mt-1 text-2xl font-extrabold text-[#141e46]">-12%</p>
              <p className="text-[11px] font-medium text-amber-700">Below normal</p>
            </div>

            <div className="rounded-[12px] border border-[#C9BFEA] bg-[#E6E0F8]/45 p-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#141e46]">
                <Thermometer className="h-4 w-4 text-red-500" aria-hidden="true" />
                <span>Temperature</span>
              </div>
              <p className="mt-1 text-2xl font-extrabold text-[#141e46]">+1.2°C</p>
              <p className="text-[11px] font-medium text-red-600">Above normal</p>
            </div>
          </button>

          <div className="mt-2 flex items-center justify-between gap-2">
            <div className="h-8 w-24 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={MONTHLY_INDIA_ANOMALY_SERIES.slice(4, 10)}>
                  <Bar dataKey="rainfallPct" fill="#f59e0b" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <ProbabilityBadge text="about 68% chance dry-warm season, medium confidence" tone="sky" compact />
          </div>
        </article>

        {/* 3. India Drought Map */}
        <article
          id="section-map"
          data-jarvis-section="map"
          className={`glass-panel glass-card-interactive flex flex-col justify-between p-4 ${
            highlightedSection === 'map' ? 'jarvis-section-active' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onSelectTab('india-map')}
              className="flex items-center gap-2 text-sm font-bold text-[#141e46] hover:underline"
            >
              <MapPin className="h-4 w-4 text-red-500" aria-hidden="true" />
              <span>India Drought Map</span>
            </button>
            <button
              type="button"
              onClick={() => onExplainSection('map')}
              aria-label="Jarvis explain India Drought Map"
              className="rounded-lg border border-[#C9BFEA] bg-[#E6E0F8]/70 p-1.5 text-[#141e46] hover:bg-[#E6E0F8]"
            >
              <Volume2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onSelectTab('india-map')}
            className="mt-1 flex items-center justify-between gap-3 text-left"
          >
            <svg viewBox="0 0 154 140" className="h-32 w-36 shrink-0" role="img" aria-label="India drought risk map">
              {indiaPaths.map((feat) => {
                const st = stateMap.get(feat.regionId);
                return (
                  <path
                    key={`${feat.regionId}-${feat.geoName}`}
                    d={feat.d}
                    fill={st ? getRiskColor(st.combinedRiskScore) : '#cbd5e1'}
                    stroke="#ffffff"
                    strokeWidth="0.65"
                  >
                    <title>{st ? `${st.name}: ${st.combinedRiskScore}/100 (${st.combinedRiskLevel})` : feat.geoName}</title>
                  </path>
                );
              })}
            </svg>

            <div className="flex-1 space-y-1.5 text-xs font-medium text-[#141e46]">
              <div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#10b981]" /> Low Risk</div>
              <div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#f59e0b]" /> Moderate / Watch</div>
              <div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#ef4444]" /> High / Severe</div>
              <p className="pt-1 text-[11px] text-slate-600">6 clickable layers →</p>
            </div>
          </button>
        </article>
      </div>

      {/* Row 2: Maharashtra & Nagpur | Lead-Time Planner | Crop Switch Simulator */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* 4. Maharashtra & Nagpur */}
        <article className="glass-panel glass-card-interactive flex flex-col justify-between p-4">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onSelectTab('maharashtra')}
              className="flex items-center gap-2 text-sm font-bold text-[#141e46] hover:underline"
            >
              <MapPin className="h-4 w-4 text-amber-500" aria-hidden="true" />
              <span>Maharashtra &amp; Nagpur</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onExplainSection(
                  'map',
                  `For Nagpur in Maharashtra, ${nagpur.rainfallProbText}. Reservoir storage at Totladoh is ${nagpur.reservoirStoragePct} percent.`
                )
              }
              aria-label="Jarvis explain Maharashtra and Nagpur"
              className="rounded-lg border border-[#C9BFEA] bg-[#E6E0F8]/70 p-1.5 text-[#141e46] hover:bg-[#E6E0F8]"
            >
              <Volume2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onSelectTab('maharashtra')}
            className="mt-2 flex items-center justify-between gap-3 text-left"
          >
            <svg viewBox="0 0 170 126" className="h-28 w-40 shrink-0" role="img" aria-label="Maharashtra district map">
              {mhPaths.map((feat) => {
                const dist = districtMap.get(feat.regionId);
                const isNagpur = feat.regionId === 'NAGPUR';
                return (
                  <path
                    key={`${feat.regionId}-${feat.geoName}`}
                    d={feat.d}
                    fill={dist ? getRiskColor(dist.combinedRiskScore) : '#cbd5e1'}
                    stroke={isNagpur ? '#141e46' : '#ffffff'}
                    strokeWidth={isNagpur ? '1.3' : '0.65'}
                  >
                    <title>{dist ? `${dist.name}: ${dist.rainfallDeparturePct}% rain` : feat.geoName}</title>
                  </path>
                );
              })}
              {nagpurFeature && (
                <circle
                  cx={nagpurFeature.centroid[0]}
                  cy={nagpurFeature.centroid[1]}
                  r="4"
                  fill="#ffffff"
                  stroke="#ef4444"
                  strokeWidth="2"
                />
              )}
            </svg>

            <div className="space-y-1.5">
              <p className="text-sm font-bold text-[#141e46]">{nagpur.name}</p>
              <p className="text-xl font-extrabold text-amber-600">{nagpur.rainfallDeparturePct}% Rain</p>
              <ProbabilityBadge text={nagpur.rainfallProbText} tone="amber" compact />
            </div>
          </button>
        </article>

        {/* 5. Lead-Time Planner */}
        <article
          id="section-planner"
          data-jarvis-section="planner"
          className={`glass-panel glass-card-interactive flex flex-col justify-between p-4 ${
            highlightedSection === 'planner' ? 'jarvis-section-active' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onSelectTab('planner')}
              className="flex items-center gap-2 text-sm font-bold text-[#141e46] hover:underline"
            >
              <CalendarDays className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <span>Lead-Time Planner</span>
            </button>
            <button
              type="button"
              onClick={() => onExplainSection('planner')}
              aria-label="Jarvis explain Lead-Time Planner"
              className="rounded-lg border border-[#C9BFEA] bg-[#E6E0F8]/70 p-1.5 text-[#141e46] hover:bg-[#E6E0F8]"
            >
              <Volume2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onSelectTab('planner')}
            className="mt-2 space-y-1.5 text-left text-xs"
          >
            {[
              { m: 'Jun 2026', txt: 'Wait for 75mm rain before sowing', pill: 'High Risk', cls: 'bg-red-100 text-red-700' },
              { m: 'Jul 2026', txt: 'Open furrows for 10–14d dry break', pill: 'High Risk', cls: 'bg-red-100 text-red-700' },
              { m: 'Aug 2026', txt: 'Harvest runoff into farm pond', pill: 'Moderate', cls: 'bg-amber-100 text-amber-800' },
              { m: 'Oct 2026', txt: 'Sow Chickpea on residual moisture', pill: 'Low Risk', cls: 'bg-emerald-100 text-emerald-800' },
            ].map((r) => (
              <div key={r.m} className="flex items-center justify-between gap-2 rounded-lg bg-white/70 px-2.5 py-1.5">
                <span className="font-semibold text-[#141e46]">{r.m}</span>
                <span className="truncate text-slate-600">{r.txt}</span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${r.cls}`}>{r.pill}</span>
              </div>
            ))}
          </button>
        </article>

        {/* 6. Crop Switch Simulator */}
        <article
          id="section-simulator"
          data-jarvis-section="simulator"
          className={`glass-panel glass-card-interactive flex flex-col justify-between p-4 ${
            highlightedSection === 'simulator' ? 'jarvis-section-active' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onSelectTab('simulator')}
              className="flex items-center gap-2 text-sm font-bold text-[#141e46] hover:underline"
            >
              <Repeat className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <span>Crop Switch Simulator</span>
            </button>
            <button
              type="button"
              onClick={() => onExplainSection('simulator')}
              aria-label="Jarvis explain Crop Switch Simulator"
              className="rounded-lg border border-[#C9BFEA] bg-[#E6E0F8]/70 p-1.5 text-[#141e46] hover:bg-[#E6E0F8]"
            >
              <Volume2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onSelectTab('simulator')}
            className="mt-2 grid grid-cols-2 gap-3 text-left"
          >
            <div className="rounded-[12px] border border-red-200 bg-red-50/75 p-3">
              <p className="text-[11px] font-semibold text-red-700">Baseline</p>
              <p className="text-sm font-bold text-[#141e46]">Cotton</p>
              <p className="mt-1 text-lg font-extrabold text-red-600">~54%</p>
              <p className="text-[10px] text-slate-600">harvest survival</p>
            </div>

            <div className="rounded-[12px] border border-emerald-200 bg-emerald-50/85 p-3">
              <p className="text-[11px] font-semibold text-emerald-700">Recommended</p>
              <p className="text-sm font-bold text-[#141e46]">Pigeon Pea</p>
              <p className="mt-1 text-lg font-extrabold text-emerald-600">~82%</p>
              <p className="text-[10px] text-slate-600">~34% water saved</p>
            </div>
          </button>

          <div className="mt-2 flex items-center justify-between gap-2">
            <ProbabilityBadge text="about 82% survival chance, medium confidence" tone="emerald" compact />
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          </div>
        </article>
      </div>

      {/* Row 3: Combined Farmer Summary Card */}
      <article
        id="section-summary"
        data-jarvis-section="summary"
        className={`glass-panel p-4 ${highlightedSection === 'summary' ? 'jarvis-section-active' : ''}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border border-[#C9BFEA] bg-[#E6E0F8]/70 text-[#141e46]">
              <Sprout className="h-5 w-5 text-emerald-600" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-[#141e46] sm:text-base">
                  Farmer Summary — {nagpur.name}, Maharashtra
                </h2>
                <ProbabilityBadge text={nagpur.rainfallProbText} tone="amber" compact />
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-700 sm:text-sm">
                {nagpur.shortAdvisory}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSelectTab('summary')}
              className="rounded-[10px] border border-[#C9BFEA] bg-white px-3 py-1.5 text-xs font-semibold text-[#141e46] hover:bg-[#E6E0F8]/50"
            >
              Full Summary
            </button>
            <button
              type="button"
              onClick={() => onExplainSection('summary')}
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#141e46] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1e2d66]"
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Read Aloud</span>
            </button>
          </div>
        </div>
      </article>
    </div>
  );
};

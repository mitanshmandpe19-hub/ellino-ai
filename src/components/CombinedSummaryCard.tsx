import React from 'react';
import { ArrowLeft, Volume2, MapPin, Sprout, Droplets, ThermometerSun, CheckCircle2 } from 'lucide-react';
import agriPlanning from '../data/agriPlanning.json';
import ensoData from '../data/ensoNino34.json';
import type { LanguageCode, RegionMetrics, SectionId } from '../types/climate';
import { ProbabilityBadge } from './ProbabilityBadge';

interface CombinedSummaryCardProps {
  activeRegion: RegionMetrics;
  selectedStateName: string;
  language: LanguageCode;
  isHighlighted: boolean;
  onExplainSection: (section: SectionId, customPrompt?: string) => void;
  onBackHome?: () => void;
}

export const CombinedSummaryCard: React.FC<CombinedSummaryCardProps> = ({
  activeRegion,
  selectedStateName,
  language,
  isHighlighted,
  onExplainSection,
  onBackHome,
}) => {
  const isNagpurDemo = activeRegion.id === 'NAGPUR';
  const localizedSummary = agriPlanning.farmerSummaryMultilingual[language];

  const dynamicHeadline = isNagpurDemo
    ? localizedSummary.headline
    : `Combined Farmer Summary for ${activeRegion.name}, ${selectedStateName}`;

  const dynamicBody = isNagpurDemo
    ? localizedSummary.body
    : `El Niño is active (Niño 3.4 at +${ensoData.metadata.currentNino34C}°C). In ${activeRegion.name}, ${activeRegion.rainfallProbText} and ${activeRegion.heatProbText}. Official IMD/ICAR/KVK and expert consensus: ${activeRegion.shortAdvisory}`;

  const audioSpeech = isNagpurDemo ? localizedSummary.audioText : dynamicBody;

  return (
    <section
      id="section-summary"
      data-jarvis-section="summary"
      aria-labelledby="summary-heading"
      className={`glass-panel overflow-hidden ${isHighlighted ? 'jarvis-section-active' : ''}`}
    >
      <div className="glass-panel-header flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-[#141e46]">
        <div className="flex items-center gap-3">
          {onBackHome && (
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1 rounded-[10px] border border-[#C9BFEA] bg-white px-2.5 py-1 text-xs font-semibold text-[#141e46] hover:bg-[#DCEBFA]/50"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Overview
            </button>
          )}
          <div className="flex items-center gap-2 text-sm font-bold text-[#141e46] sm:text-base">
            <MapPin className="h-4 w-4 text-[#4C5EA8]" aria-hidden="true" />
            <span>Combined Farmer Summary (Probability + Advisory + Approved Consensus)</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onExplainSection('summary', audioSpeech)}
          className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#141e46] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#22306b]"
        >
          <Volume2 className="h-4 w-4" aria-hidden="true" />
          <span>Read Summary Aloud</span>
        </button>
      </div>

      <div className="p-5">
        <h2 id="summary-heading" className="text-lg font-bold text-slate-900 sm:text-xl">
          {dynamicHeadline}
        </h2>
        <p className="mt-2 max-w-5xl text-sm leading-relaxed text-slate-700 sm:text-base">
          {dynamicBody}
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-[12px] border border-sky-200 bg-sky-50/85 p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase text-sky-900">
              <Droplets className="h-4 w-4 text-sky-600" aria-hidden="true" />
              <span>Monsoon Rain</span>
            </div>
            <p className="mt-1 text-lg font-bold text-sky-900">
              {activeRegion.rainfallDeparturePct}% vs normal
            </p>
            <div className="mt-1.5">
              <ProbabilityBadge text={activeRegion.rainfallProbText} tone="sky" compact />
            </div>
          </div>

          <div className="rounded-[12px] border border-amber-200 bg-amber-50/85 p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase text-amber-900">
              <ThermometerSun className="h-4 w-4 text-orange-600" aria-hidden="true" />
              <span>Heat &amp; Dry Spells</span>
            </div>
            <p className="mt-1 text-lg font-bold text-orange-800">+{activeRegion.tempAnomalyC}°C anomaly</p>
            <div className="mt-1.5">
              <ProbabilityBadge text={activeRegion.heatProbText} tone="rose" compact />
            </div>
          </div>

          <div className="rounded-[12px] border border-emerald-200 bg-emerald-50/85 p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase text-emerald-900">
              <Sprout className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <span>Soil &amp; Dam Water</span>
            </div>
            <p className="mt-1 text-lg font-bold text-emerald-900">
              {activeRegion.soilMoisturePct}% soil • {activeRegion.reservoirStoragePct}% dam
            </p>
            <div className="mt-1.5">
              <ProbabilityBadge text={activeRegion.reservoirProbText} tone="emerald" compact />
            </div>
          </div>

          <div className="rounded-[12px] border border-slate-200 bg-white/85 p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase text-slate-700">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <span>Combined Risk</span>
            </div>
            <p className="mt-1 text-lg font-bold text-slate-900">
              {activeRegion.combinedRiskLevel} ({activeRegion.combinedRiskScore}/100)
            </p>
            <div className="mt-1.5">
              <ProbabilityBadge text={activeRegion.combinedProbText} tone="amber" compact />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

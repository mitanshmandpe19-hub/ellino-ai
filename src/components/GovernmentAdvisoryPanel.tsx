import React from 'react';
import { ArrowLeft, Building2, CheckSquare, Volume2 } from 'lucide-react';
import agriPlanning from '../data/agriPlanning.json';
import type { AdvisoryItem, SectionId } from '../types/climate';
import { ProbabilityBadge } from './ProbabilityBadge';

interface GovernmentAdvisoryPanelProps {
  isHighlighted: boolean;
  onExplainSection: (section: SectionId) => void;
  onBackHome?: () => void;
}

const ALERT_BADGE: Record<AdvisoryItem['alertLevel'], string> = {
  Alert: 'bg-rose-50 text-rose-800 border-rose-200',
  Advisory: 'bg-amber-50 text-amber-900 border-amber-200',
  Watch: 'bg-sky-50 text-sky-800 border-sky-200',
};

export const GovernmentAdvisoryPanel: React.FC<GovernmentAdvisoryPanelProps> = ({
  isHighlighted,
  onExplainSection,
  onBackHome,
}) => {
  const advisories = agriPlanning.governmentAdvisories as AdvisoryItem[];

  return (
    <section
      id="section-advisory"
      data-jarvis-section="advisory"
      aria-labelledby="advisory-heading"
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
          <h2 id="advisory-heading" className="flex items-center gap-2 text-sm font-bold text-[#141e46] sm:text-base">
            <Building2 className="h-4 w-4 text-[#4C5EA8]" aria-hidden="true" />
            <span>Government Advisory Panel (IMD • ICAR • KVK Nagpur)</span>
          </h2>
        </div>

        <button
          type="button"
          onClick={() => onExplainSection('advisory')}
          className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#141e46] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#22306b]"
        >
          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Explain Advisories</span>
        </button>
      </div>

      <div className="grid gap-4 p-5 lg:grid-cols-3">
        {advisories.map((adv) => (
          <article
            key={adv.id}
            className="flex flex-col justify-between rounded-[12px] border border-slate-200 bg-white/80 p-4"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-[6px] bg-emerald-700 px-2.5 py-0.5 text-xs font-semibold text-white">
                  {adv.agency}
                </span>
                <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${ALERT_BADGE[adv.alertLevel]}`}>
                  {adv.alertLevel}
                </span>
              </div>
              <h3 className="mt-2.5 text-sm font-bold text-slate-900">{adv.title}</h3>
              <p className="text-xs text-slate-500">{adv.issuedDate}</p>

              <div className="mt-3">
                <ProbabilityBadge text={adv.probabilityStatement} confidence={adv.confidence} tone="amber" compact />
              </div>

              <ul className="mt-3 space-y-2 text-xs text-slate-700">
                {adv.actions.map((act, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <CheckSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                    <span>{act}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-3 border-t border-slate-200 pt-2 text-[11px] font-medium text-slate-500">
              Bulletin ID: {adv.id}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
};

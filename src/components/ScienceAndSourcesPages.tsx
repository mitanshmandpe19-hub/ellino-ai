import React, { useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Database,
  MessageCircle,
  ShieldCheck,
  Volume2,
  Workflow,
} from 'lucide-react';
import { DATA_SOURCES_REGISTRY, MODEL_VALIDATION_DATA } from '../data/ensoHistorical1950';
import type { LanguageCode, RegionMetrics, SectionId } from '../types/climate';
import { ProbabilityBadge } from './ProbabilityBadge';

export const PipelinePage: React.FC<{
  onBackHome: () => void;
  onExplainSection: (section: SectionId, customPrompt?: string) => void;
}> = ({ onBackHome, onExplainSection }) => {
  const steps = [
    { step: '1. Pacific Niño 3.4', detail: 'Ingest NOAA ERSSTv5 Niño 3.4 anomalies (1950–2026) and label El Niño / La Niña / Neutral.' },
    { step: '2. IMD Anomalies', detail: 'Compute seasonal & monthly rainfall departure (%) and temperature anomaly (°C) against local normals.' },
    { step: '3. State Ranking', detail: 'Rank all 36 Indian states & UTs relative to each state’s own historical baseline.' },
    { step: '4. Maharashtra & Nagpur', detail: 'Downscale to 36 Maharashtra districts with Totladoh/Pench & soil moisture tracking.' },
    { step: '5. ML Probabilities', detail: 'Calibrated Scikit-learn ensemble outputs probabilistic risk + confidence labels (high/medium/low).' },
    { step: '6. Colour-Coded Map', detail: 'Render clean state & district polygons across 6 agri-water layers (no satellite clutter).' },
    { step: '7. Farmer Summary', detail: 'Merge ML probability + IMD/ICAR/KVK bulletins + human-approved scientist review for Jarvis voice output.' },
  ];

  return (
    <section className="glass-panel overflow-hidden">
      <div className="glass-panel-header flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-[#141e46]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1 rounded-[10px] border border-[#C9BFEA] bg-white px-2.5 py-1 text-xs font-semibold text-[#141e46] hover:bg-[#DCEBFA]/50"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Overview
          </button>
          <h2 className="flex items-center gap-2 text-sm font-bold text-[#141e46] sm:text-base">
            <Workflow className="h-4 w-4 text-[#4C5EA8]" aria-hidden="true" />
            <span>How It Works — 7-Stage Climate-to-Farmer Pipeline</span>
          </h2>
        </div>

        <button
          type="button"
          onClick={() =>
            onExplainSection(
              'summary',
              'El Nino Guard AI tracks Pacific Nino 3.4 temperatures, compares IMD rainfall against each state normal, computes calibrated ML probabilities for Nagpur and Maharashtra, pairs them with ICAR and KVK advisories plus human scientist approval, and speaks the plan aloud.'
            )
          }
          className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#141e46] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#22306b]"
        >
          <Volume2 className="h-3.5 w-3.5" /> Explain Pipeline Aloud
        </button>
      </div>

      <div className="grid gap-3 p-5 md:grid-cols-2 xl:grid-cols-4">
        {steps.map((s, idx) => (
          <article key={s.step} className="rounded-[12px] border border-slate-200 bg-white/80 p-4">
            <div className="flex items-center justify-between">
              <span className="rounded-[6px] bg-emerald-700 px-2.5 py-0.5 text-xs font-semibold text-white">
                Stage {idx + 1}
              </span>
              {idx < steps.length - 1 && <ArrowRight className="h-4 w-4 text-slate-400" aria-hidden="true" />}
            </div>
            <h3 className="mt-2 text-sm font-bold text-slate-900">{s.step}</h3>
            <p className="mt-1 text-xs text-slate-600">{s.detail}</p>
          </article>
        ))}
      </div>
    </section>
  );
};

export const ModelValidationPage: React.FC<{
  onBackHome: () => void;
  onExplainSection: (section: SectionId, customPrompt?: string) => void;
}> = ({ onBackHome, onExplainSection }) => {
  return (
    <section className="glass-panel overflow-hidden">
      <div className="glass-panel-header flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-[#141e46]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1 rounded-[10px] border border-[#C9BFEA] bg-white px-2.5 py-1 text-xs font-semibold text-[#141e46] hover:bg-[#DCEBFA]/50"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Overview
          </button>
          <h2 className="flex items-center gap-2 text-sm font-bold text-[#141e46] sm:text-base">
            <Award className="h-4 w-4 text-[#4C5EA8]" aria-hidden="true" />
            <span>Model Validation (Scikit-learn vs Climatology &amp; Persistence Baselines)</span>
          </h2>
        </div>

        <button
          type="button"
          onClick={() =>
            onExplainSection(
              'summary',
              'Our calibrated Scikit-learn model reaches about 76 percent cross-validated accuracy, outperforming 51 percent climatology and 58 percent persistence baselines, and uses strict lead-time and ensemble rules to label low, medium, or high confidence.'
            )
          }
          className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#141e46] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#22306b]"
        >
          <Volume2 className="h-3.5 w-3.5" /> Explain Validation Aloud
        </button>
      </div>

      <div className="space-y-5 p-5">
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-[12px] border border-slate-200/80 bg-white/80 p-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Accuracy (%) &amp; ROC-AUC × 100 vs Baselines
            </h3>
            <div className="mt-2 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={MODEL_VALIDATION_DATA.baselineComparison.map((d) => ({
                    ...d,
                    rocScaled: Math.round(d.rocAuc * 100),
                  }))}
                  margin={{ top: 10, right: 16, left: -12, bottom: 10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="model" tick={{ fontSize: 10, fill: '#475569' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} unit="%" />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="accuracyPct" name="Accuracy (%)" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="rocScaled" name="ROC-AUC (×100)" fill="#0284c7" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-[12px] border border-slate-200/80 bg-white/80 p-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Probability Calibration Curve (Predicted vs Observed Frequency)
            </h3>
            <div className="mt-2 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={MODEL_VALIDATION_DATA.calibrationCurve} margin={{ top: 10, right: 16, left: -12, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="predictedPct" tick={{ fontSize: 11, fill: '#475569' }} unit="%" />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} unit="%" />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line type="monotone" dataKey="perfectPct" name="Perfect Calibration" stroke="#94a3b8" strokeDasharray="4 4" dot={false} />
                  <Line type="monotone" dataKey="observedPct" name="Scikit-learn Calibrated" stroke="#ea580c" strokeWidth={3} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="rounded-[12px] border border-slate-200/80 bg-white/80 p-4">
          <h3 className="text-sm font-semibold text-slate-900">Confidence-Label Assignment Rules</h3>
          <div className="mt-3 grid gap-3 md:grid-cols-3">
            {MODEL_VALIDATION_DATA.confidenceRules.map((r) => (
              <div key={r.level} className="rounded-[10px] border border-slate-200 bg-white p-3 text-xs">
                <ProbabilityBadge text={r.level.toUpperCase()} confidence={r.level as 'high confidence' | 'medium confidence' | 'low confidence'} tone={r.level === 'high confidence' ? 'emerald' : r.level === 'medium confidence' ? 'amber' : 'sky'} compact />
                <p className="mt-2 text-slate-700">{r.rule}</p>
                <p className="mt-1 text-[11px] font-semibold text-emerald-700">Ex: {r.example}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

export const WhatsAppBotPreview: React.FC<{
  activeRegion: RegionMetrics;
  onBackHome?: () => void;
}> = ({ activeRegion, onBackHome }) => {
  const [botLang, setBotLang] = useState<LanguageCode>('en');

  const messages: Record<LanguageCode, string> = {
    en: `🌾 El Niño Guard Alert (${activeRegion.name}): About 70% chance of below-normal rain (medium confidence). Do NOT dry-sow! Wait for 75mm rain. Switch 30% Cotton → Soybean JS-9305 + Tur. Reply 1 for KVK audio.`,
    hi: `🌾 अल नीनो गार्ड सूचना (${activeRegion.name}): सामान्य से कम बारिश की ~70% संभावना (मध्यम विश्वास)। सूखी बुवाई न करें! 75 मिमी बारिश के बाद ही बुवाई करें। कपास की जगह सोयाबीन JS-9305 + तूर लगाएं।`,
    mr: `🌾 एल निनो गार्ड संदेश (${activeRegion.name}): सरासरीपेक्षा कमी पावसाची ~70% शक्यता (मध्यम विश्वास). कोरडी पेरणी करू नका! 75 मिमी पाऊस झाल्यावर सोयाबीन JS-9305 + तूर पेरा.`,
  };

  return (
    <section className="glass-panel overflow-hidden">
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
          <h2 className="flex items-center gap-2 text-sm font-bold text-[#141e46] sm:text-base">
            <MessageCircle className="h-4 w-4 text-[#4C5EA8]" aria-hidden="true" />
            <span>WhatsApp / SMS Alert Bot Preview (3 Languages)</span>
          </h2>
        </div>

        <div className="flex gap-1">
          {(['en', 'hi', 'mr'] as LanguageCode[]).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setBotLang(code)}
              aria-pressed={botLang === code}
              className={`rounded-[8px] px-2.5 py-1 text-xs font-semibold ${
                botLang === code
                  ? 'bg-[#141e46] text-white'
                  : 'border border-[#C9BFEA] bg-white text-[#141e46] hover:bg-[#DCEBFA]/50'
              }`}
            >
              {code === 'en' ? 'English' : code === 'hi' ? 'हिन्दी' : 'मराठी'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 p-5 md:grid-cols-2">
        <div className="rounded-[12px] border border-emerald-200 bg-emerald-50/90 p-4">
          <p className="text-xs font-semibold uppercase text-emerald-900">WhatsApp Farmer Broadcast</p>
          <div className="mt-2 rounded-[10px] border border-emerald-200 bg-white p-3 text-xs leading-relaxed text-slate-800 shadow-xs">
            {messages[botLang]}
          </div>
        </div>

        <div className="rounded-[12px] border border-sky-200 bg-sky-50/90 p-4">
          <p className="text-xs font-semibold uppercase text-sky-900">Feature-Phone SMS Fallback (160-char Compact)</p>
          <div className="mt-2 rounded-[10px] border border-sky-200 bg-white p-3 font-mono text-xs text-slate-800 shadow-xs">
            {botLang === 'en'
              ? `EL NINO GUARD ${activeRegion.name}: ~70% chance low rain (med conf). Wait 75mm rain. Sow Soybean+Tur. Helpline: KVK 1800-180-1551`
              : messages[botLang]}
          </div>
        </div>
      </div>
    </section>
  );
};

export const DataSourcesPage: React.FC<{
  onBackHome: () => void;
  onExplainSection: (section: SectionId, customPrompt?: string) => void;
}> = ({ onBackHome, onExplainSection }) => {
  return (
    <section className="glass-panel overflow-hidden">
      <div className="glass-panel-header flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-[#141e46]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1 rounded-[10px] border border-[#C9BFEA] bg-white px-2.5 py-1 text-xs font-semibold text-[#141e46] hover:bg-[#DCEBFA]/50"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Overview
          </button>
          <h2 className="flex items-center gap-2 text-sm font-bold text-[#141e46] sm:text-base">
            <Database className="h-4 w-4 text-[#4C5EA8]" aria-hidden="true" />
            <span>Data Sources, Licenses &amp; Access Status</span>
          </h2>
        </div>

        <button
          type="button"
          onClick={() =>
            onExplainSection(
              'summary',
              'El Nino Guard AI combines public climate and water datasets from NOAA CPC, IMD, NASA POWER, India Drought Monitor, CGWB, CWC, and ICAR KVK Nagpur.'
            )
          }
          className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#141e46] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#22306b]"
        >
          <Volume2 className="h-3.5 w-3.5" /> Explain Sources Aloud
        </button>
      </div>

      <div className="grid gap-3 p-5 md:grid-cols-2">
        {DATA_SOURCES_REGISTRY.map((src) => (
          <article key={src.name} className="rounded-[12px] border border-slate-200 bg-white/80 p-4 text-xs">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">{src.name}</h3>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                <ShieldCheck className="h-3 w-3" /> {src.status}
              </span>
            </div>
            <p className="mt-0.5 font-semibold text-emerald-700">{src.agency}</p>
            <p className="mt-2 text-slate-700">{src.role}</p>
            <div className="mt-3 flex flex-wrap justify-between gap-2 border-t border-slate-200 pt-2 text-[11px] font-medium text-slate-600">
              <span>Cadence: {src.cadence}</span>
              <span>License: {src.license}</span>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
};

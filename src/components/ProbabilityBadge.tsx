import React from 'react';
import { ShieldAlert, ShieldCheck, Info } from 'lucide-react';
import type { ConfidenceLevel } from '../types/climate';

interface ProbabilityBadgeProps {
  text: string;
  confidence?: ConfidenceLevel;
  tone?: 'amber' | 'emerald' | 'rose' | 'sky';
  compact?: boolean;
}

const TONE_CLASSES: Record<NonNullable<ProbabilityBadgeProps['tone']>, string> = {
  amber: 'bg-amber-50 text-amber-900 border-amber-200',
  emerald: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  rose: 'bg-red-50 text-red-900 border-red-200',
  sky: 'bg-[#E6E0F8]/70 text-[#141e46] border-[#C9BFEA]',
};

export const ProbabilityBadge: React.FC<ProbabilityBadgeProps> = ({
  text,
  confidence,
  tone = 'amber',
  compact = false,
}) => {
  const inferredConfidence: ConfidenceLevel =
    confidence ??
    (text.includes('high confidence')
      ? 'high confidence'
      : text.includes('low confidence')
        ? 'low confidence'
        : 'medium confidence');

  const Icon =
    inferredConfidence === 'high confidence'
      ? ShieldCheck
      : inferredConfidence === 'low confidence'
        ? Info
        : ShieldAlert;

  return (
    <span
      className={`inline-flex items-start gap-1.5 rounded-[10px] border font-medium leading-snug ${TONE_CLASSES[tone]} ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      }`}
    >
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{text}</span>
    </span>
  );
};

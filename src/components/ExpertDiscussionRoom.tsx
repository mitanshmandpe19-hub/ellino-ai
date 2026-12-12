import React, { useState } from 'react';
import { ArrowLeft, BadgeCheck, Lock, MessageSquareText, Send, Volume2 } from 'lucide-react';
import agriPlanning from '../data/agriPlanning.json';
import type { HumanApprovedSummary, ScientistMessage, SectionId } from '../types/climate';
import { ProbabilityBadge } from './ProbabilityBadge';

interface ExpertDiscussionRoomProps {
  isHighlighted: boolean;
  onExplainSection: (section: SectionId) => void;
  onBackHome?: () => void;
}

export const ExpertDiscussionRoom: React.FC<ExpertDiscussionRoomProps> = ({
  isHighlighted,
  onExplainSection,
  onBackHome,
}) => {
  const initialSummary = agriPlanning.expertRoom.humanApprovedSummary as HumanApprovedSummary;
  const initialMessages = agriPlanning.expertRoom.messages as ScientistMessage[];

  const [scientistMode, setScientistMode] = useState(false);
  const [messages, setMessages] = useState<ScientistMessage[]>(initialMessages);
  const [noteInput, setNoteInput] = useState('');
  const [summaryStatus, setSummaryStatus] = useState<'Human-Approved' | 'Under Review'>(
    initialSummary.status
  );

  const handleAddScientistNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim()) return;
    const newMsg: ScientistMessage = {
      id: `m-${Date.now()}`,
      author: 'Dr. M. Deshpande (Demo Reviewer)',
      role: 'Regional Climate Reviewer',
      institution: 'Mock Scientist Sandbox',
      timestamp: 'Just now',
      tag: 'Calibration Note',
      message: noteInput.trim(),
      confidenceAssess: 'medium confidence',
    };
    setMessages((prev) => [...prev, newMsg]);
    setNoteInput('');
  };

  return (
    <section
      id="section-expert-room"
      data-jarvis-section="expert-room"
      aria-labelledby="expert-room-heading"
      className={`glass-panel overflow-hidden ${isHighlighted ? 'jarvis-section-active' : ''}`}
    >
      <div className="glass-panel-header flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-[#141e46]">
        <div className="flex flex-wrap items-center gap-2">
          {onBackHome && (
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1 rounded-[10px] border border-[#C9BFEA] bg-white px-2.5 py-1 text-xs font-semibold text-[#141e46] hover:bg-[#DCEBFA]/50"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Overview
            </button>
          )}
          <span className="inline-flex items-center gap-1 rounded-[8px] border border-[#C9BFEA] bg-white px-2 py-0.5 text-xs font-semibold text-[#141e46]">
            <Lock className="h-3 w-3 text-[#4C5EA8]" aria-hidden="true" /> Scientist-Only Mock Thread
          </span>
          <h2 id="expert-room-heading" className="text-sm font-bold text-[#141e46] sm:text-base">
            Expert Discussion Room &amp; Human-Approved Summary
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setScientistMode((v) => !v)}
            aria-pressed={scientistMode}
            className="rounded-[10px] border border-[#C9BFEA] bg-white px-3 py-1.5 text-xs font-semibold text-[#141e46] hover:bg-[#DCEBFA]/50"
          >
            {scientistMode ? 'Exit Scientist Sandbox' : 'Demo: Scientist View'}
          </button>
          <button
            type="button"
            onClick={() => onExplainSection('expert-room')}
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#141e46] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#22306b]"
          >
            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Explain Consensus</span>
          </button>
        </div>
      </div>

      <div className="space-y-4 p-5">
        <div className="rounded-[12px] border border-emerald-300 bg-emerald-50/90 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-sm font-bold text-emerald-950">
              <BadgeCheck className="h-5 w-5 text-emerald-700" aria-hidden="true" />
              <span>{summaryStatus} Summary Badge (Farmer-Visible Output)</span>
            </div>
            <span className="text-xs font-medium text-emerald-800">
              {initialSummary.approvedBy} ({initialSummary.approvedAt})
            </span>
          </div>

          <p className="mt-2 text-sm font-semibold text-slate-900">{initialSummary.consensusHeadline}</p>
          <div className="mt-2">
            <ProbabilityBadge text={initialSummary.probabilityStatement} tone="emerald" />
          </div>

          <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-slate-700">
            {initialSummary.keyAdjustments.map((adj, idx) => (
              <li key={idx}>{adj}</li>
            ))}
          </ul>

          {scientistMode && (
            <div className="mt-3 border-t border-emerald-200 pt-3">
              <button
                type="button"
                onClick={() =>
                  setSummaryStatus((s) => (s === 'Human-Approved' ? 'Under Review' : 'Human-Approved'))
                }
                className="rounded-[8px] bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white"
              >
                Toggle Approval Status ({summaryStatus})
              </button>
            </div>
          )}
        </div>

        <div>
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600">
            <MessageSquareText className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            <span>Mock Scientist Thread (Read-Only for Farmers)</span>
          </h3>

          <div className="mt-2.5 grid gap-3 md:grid-cols-3">
            {messages.map((msg) => (
              <article key={msg.id} className="rounded-[12px] border border-slate-200 bg-white/80 p-3.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-slate-900">{msg.author}</p>
                    <p className="text-[11px] font-medium text-emerald-700">
                      {msg.role} • {msg.institution}
                    </p>
                  </div>
                  <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                    {msg.timestamp}
                  </span>
                </div>
                <p className="mt-2 leading-relaxed text-slate-700">{msg.message}</p>
                <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                  <span className="rounded bg-amber-50 px-2 py-0.5 font-semibold text-amber-900">{msg.tag}</span>
                  <span className="font-medium text-slate-600">{msg.confidenceAssess}</span>
                </div>
              </article>
            ))}
          </div>

          {scientistMode && (
            <form onSubmit={handleAddScientistNote} className="mt-3 flex flex-wrap gap-2">
              <label htmlFor="scientist-note-input" className="visually-hidden">
                Add mock scientist calibration note
              </label>
              <input
                id="scientist-note-input"
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Post a scientist calibration note (mock demo)..."
                className="min-h-10 flex-1 rounded-[10px] border border-slate-300 bg-white px-3 text-sm"
              />
              <button
                type="submit"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-[10px] bg-emerald-700 px-4 py-2 text-xs font-semibold text-white"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Post Note</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
};

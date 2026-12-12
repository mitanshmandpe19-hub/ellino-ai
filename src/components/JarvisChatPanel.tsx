import React, { useEffect, useRef, useState } from 'react';
import { Bot, Check, Mic, Send, Volume2, VolumeX, X } from 'lucide-react';
import type { LanguageCode, RegionMetrics } from '../types/climate';
import { LANGUAGE_LABELS, QUICK_QUESTIONS } from '../utils/i18n';

export interface ChatBubbleItem {
  id: string;
  sender: 'user' | 'jarvis';
  text: string;
  timestamp: string;
  confidenceNote?: string;
  provider?: string;
}

interface JarvisChatPanelProps {
  open: boolean;
  onClose: () => void;
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  activeRegion: RegionMetrics;
  messages: ChatBubbleItem[];
  isAsking: boolean;
  voiceEnabled: boolean;
  backendStatus: 'checking' | 'gemini' | 'fallback';
  backendMessage: string;
  onToggleVoice: () => void;
  onWake?: () => void;
  onManualActivityChange?: (active: boolean) => void;
  onAskQuestion: (q: string) => void;
}

export const JarvisChatPanel: React.FC<JarvisChatPanelProps> = ({
  open,
  onClose,
  language,
  onChangeLanguage,
  activeRegion,
  messages,
  isAsking,
  voiceEnabled,
  backendStatus,
  backendMessage,
  onToggleVoice,
  onWake,
  onManualActivityChange,
  onAskQuestion,
}) => {
  const [input, setInput] = useState('');
  const [listening, setListening] = useState(false);
  const [manualMicNotice, setManualMicNotice] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const manualRecRef = useRef<{ stop: () => void; abort: () => void } | null>(null);

  const stopManualRec = () => {
    if (manualRecRef.current) {
      try {
        manualRecRef.current.abort();
      } catch {
        // ignore
      }
      manualRecRef.current = null;
    }
    setListening(false);
  };

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
    } else {
      stopManualRec();
      onManualActivityChange?.(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    return () => {
      stopManualRec();
    };
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isAsking]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = input.trim();
    if (!q || isAsking) return;
    setInput('');
    setManualMicNotice('');
    onManualActivityChange?.(false);
    onAskQuestion(q);
  };

  const handleVoiceMic = () => {
    onWake?.();
    setManualMicNotice('');
    if (listening && manualRecRef.current) {
      stopManualRec();
      onManualActivityChange?.(false);
      return;
    }
    stopManualRec();

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: (ev: {
          results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>;
        }) => void;
        onend: () => void;
        onerror: (ev: { error?: string }) => void;
        start: () => void;
        stop: () => void;
        abort: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: (ev: {
          results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>;
        }) => void;
        onend: () => void;
        onerror: (ev: { error?: string }) => void;
        start: () => void;
        stop: () => void;
        abort: () => void;
      };
    };

    const SpeechRec = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setManualMicNotice(
        language === 'hi'
          ? 'वॉइस टाइपिंग के लिए Chrome या Edge का उपयोग करें, या यहाँ अपना प्रश्न टाइप करें।'
          : language === 'mr'
            ? 'व्हॉइस टाइपिंगसाठी Chrome किंवा Edge वापरा, किंवा येथे प्रश्न टाइप करा.'
            : 'Use Chrome or Edge for mic input, or type your question in the box.'
      );
      inputRef.current?.focus();
      return;
    }

    onManualActivityChange?.(true);
    const recognition = new SpeechRec();
    manualRecRef.current = recognition;
    recognition.lang = LANGUAGE_LABELS[language].speechLang;
    recognition.continuous = false;
    recognition.interimResults = true;
    setListening(true);

    recognition.onresult = (event) => {
      if (manualRecRef.current !== recognition) return;
      let combined = '';
      for (let i = 0; i < event.results.length; i += 1) {
        const piece = event.results[i]?.[0]?.transcript ?? '';
        if (piece) combined += ` ${piece}`;
      }
      const trimmed = combined.trim();
      if (trimmed) {
        // Put transcript into the box so farmer can review/edit and send manually via Send or Enter
        setInput(trimmed);
      }
    };
    recognition.onend = () => {
      if (manualRecRef.current === recognition) {
        manualRecRef.current = null;
      }
      setListening(false);
      inputRef.current?.focus();
    };
    recognition.onerror = (ev) => {
      if (manualRecRef.current === recognition) {
        manualRecRef.current = null;
      }
      setListening(false);
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        setManualMicNotice('Microphone blocked by browser — please type your question and press Send.');
      }
    };
    try {
      recognition.start();
    } catch {
      manualRecRef.current = null;
      setListening(false);
    }
  };

  return (
    <aside
      aria-label="Jarvis Assistant Chat Drawer"
      className="glass-panel fixed right-3 bottom-14 z-50 flex w-[360px] max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden"
    >
      <div className="glass-panel-header flex items-center justify-between px-3.5 py-2.5 text-[#141e46]">
        <div className="flex items-center gap-2">
          <Bot className="h-4 w-4 text-[#4C5EA8]" aria-hidden="true" />
          <div>
            <p className="text-xs font-bold leading-none text-[#141e46]">Jarvis Chat ({activeRegion.name})</p>
            <p className="mt-0.5 text-[10px] font-medium text-[#4A5578]">
              {backendStatus === 'gemini' ? 'Gemini 3.5 Flash Lite' : 'Nagpur Fallback'} • Auto EN/HI/MR
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleVoice}
            aria-pressed={voiceEnabled}
            aria-label={voiceEnabled ? 'Mute Jarvis speech' : 'Unmute Jarvis speech'}
            className="rounded-[8px] border border-[#C9BFEA] bg-white p-1.5 text-[#141e46] hover:bg-[#DCEBFA]/50"
          >
            {voiceEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Jarvis chat"
            className="rounded-[8px] border border-[#C9BFEA] bg-white p-1.5 text-[#141e46] hover:bg-[#DCEBFA]/50"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="space-y-2.5 p-3">
        {backendStatus === 'fallback' && (
          <p role="status" className="rounded-[8px] border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-900">
            {backendMessage || 'GEMINI_API_KEY missing — using pre-written Nagpur answers.'}
          </p>
        )}

        <div className="flex items-center justify-between gap-1">
          <span className="text-[11px] font-medium text-slate-600">Reply Language:</span>
          <div className="flex gap-1" role="group" aria-label="Jarvis language chips">
            {(['hi', 'mr', 'en'] as LanguageCode[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => onChangeLanguage(code)}
                aria-pressed={language === code}
                className={`rounded-[6px] border px-2 py-0.5 text-[11px] font-semibold ${
                  language === code
                    ? 'border-[#141e46] bg-[#141e46] text-white'
                    : 'border-[#C9BFEA] bg-white text-[#141e46]'
                }`}
              >
                {LANGUAGE_LABELS[code].native}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_QUESTIONS[language].map((item, idx) => (
            <button
              key={idx}
              type="button"
              disabled={isAsking}
              onClick={() => onAskQuestion(item.question)}
              className="rounded-full border border-[#C9BFEA] bg-white px-2.5 py-1 text-[11px] font-medium text-[#141e46] hover:bg-[#E6E0F8]/70 disabled:opacity-60"
            >
              {item.label}
            </button>
          ))}
        </div>

        <div ref={scrollRef} className="max-h-56 space-y-2 overflow-y-auto rounded-[12px] border border-[#C9BFEA] bg-[#DCEBFA]/35 p-2.5">
          {messages.map((m) =>
            m.sender === 'user' ? (
              <div key={m.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-[12px] bg-[#141e46] px-3 py-1.5 text-xs font-medium text-white">
                  {m.text}
                </div>
              </div>
            ) : (
              <div key={m.id} className="flex justify-start">
                <div className="max-w-[92%] rounded-[12px] border border-[#C9BFEA] bg-white px-3 py-2 text-xs text-[#141e46]">
                  <p className="leading-relaxed">{m.text}</p>
                  {m.confidenceNote && (
                    <p className="mt-1 flex items-center gap-1 text-[10px] font-medium text-[#4C5EA8]">
                      <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>{m.confidenceNote}</span>
                    </p>
                  )}
                </div>
              </div>
            )
          )}
          {isAsking && (
            <p className="text-xs font-medium text-[#4C5EA8]">
              Jarvis is opening &amp; analyzing...
            </p>
          )}
        </div>

        {manualMicNotice && (
          <p role="status" className="rounded-[8px] border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-900">
            {manualMicNotice}
          </p>
        )}

        <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleVoiceMic}
            title={`Dictate once into box (${LANGUAGE_LABELS[language].speechLang})`}
            aria-label="Record one question into text box"
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border ${
              listening
                ? 'border-rose-400 bg-rose-50 text-rose-700'
                : 'border-[#C9BFEA] bg-white text-[#141e46] hover:bg-[#E6E0F8]/50'
            }`}
          >
            <Mic className="h-4 w-4" aria-hidden="true" />
          </button>

          <label htmlFor="jarvis-drawer-input" className="visually-hidden">
            Ask Jarvis in English, Hindi, Hinglish, or Marathi
          </label>
          <input
            ref={inputRef}
            id="jarvis-drawer-input"
            type="text"
            value={input}
            onChange={(e) => {
              const val = e.target.value;
              setInput(val);
              onManualActivityChange?.(val.trim().length > 0 || listening);
            }}
            placeholder={
              listening
                ? 'Recording question into box...'
                : language === 'hi'
                  ? 'हिंदी / Hinglish में पूछें...'
                  : language === 'mr'
                    ? 'मराठीत प्रश्न विचारा...'
                    : 'Type or tap mic, then press Send...'
            }
            className="h-9 min-w-0 flex-1 rounded-[10px] border border-[#C9BFEA] bg-white px-3 text-xs text-[#141e46]"
          />

          <button
            type="submit"
            disabled={isAsking || !input.trim()}
            aria-label="Send message to Jarvis"
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[10px] bg-[#141e46] px-3 text-xs font-semibold text-white hover:bg-[#22306b] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Send</span>
          </button>
        </form>
      </div>
    </aside>
  );
};

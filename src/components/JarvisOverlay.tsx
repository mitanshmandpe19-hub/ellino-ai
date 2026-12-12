import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { PlayerObject } from 'skinview3d';
import {
  Armchair,
  CloudRain,
  Droplets,
  Hand,
  MessageCircle,
  Mic,
  ShieldAlert,
  Sparkles,
  Sprout,
} from 'lucide-react';
import type { LanguageCode, PageId, SectionId } from '../types/climate';
import type { HandsFreeStatus } from '../utils/handsFreeVoice';
import {
  JarvisStateMachine,
  type IdleMicroAction,
  type JarvisPoseState,
  type TalkGestureMode,
} from '../utils/jarvisAnimations';
import { createJarvisSkinCanvas, setJarvisMouthState } from '../utils/jarvisSkin';
import type { SmallTalkIntent } from '../utils/locationDetect';
import { SECTION_LABELS } from '../utils/i18n';

export interface JarvisKaraokeState {
  playedSentences: string[];
  activeSentence: string;
  wordRatio: number;
  phase?: 'greeting' | 'thinking' | 'explaining' | 'followup';
}

export interface JarvisDirective {
  id: number;
  text: string;
  targetSection: SectionId;
  pose?: JarvisPoseState;
  language?: LanguageCode;
  provider?: string;
  /** When true, streaming audio queue is already playing sentences and syncing karaoke text */
  managedSpeech?: boolean;
  isThinking?: boolean;
  isFullDetail?: boolean;
  smallTalk?: {
    intent: SmallTalkIntent;
    showOptions: boolean;
    wave: boolean;
  };
}

interface JarvisOverlayProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
  activePage: PageId;
  language: LanguageCode;
  directive: JarvisDirective | null;
  voiceEnabled: boolean;
  isExternalSpeaking?: boolean;
  externalSpeechPulse?: number;
  externalAudioLevel?: { amp: number; active: boolean };
  externalNodTrigger?: number;
  externalGestureMode?: TalkGestureMode;
  karaokeState?: JarvisKaraokeState | null;
  externalFollowupPrompt?: { id: number; text: string; language: LanguageCode } | null;
  wakeTrigger?: number;
  interruptTrigger?: number;
  resetExplainTrigger?: number;
  handsFreeStatus?: HandsFreeStatus;
  liveTranscript?: string;
  onSpeakingChange?: (speaking: boolean) => void;
  onInterruptSpeak?: () => void;
  onOpenChat: () => void;
  onAskQuestion: (question: string) => void;
  onHighlightSection: (section: SectionId | null) => void;
  onSpeakText: (
    text: string,
    langOverride?: LanguageCode,
    onDone?: () => void,
    onBoundary?: () => void,
    onWordProgress?: (ratio: number) => void,
    onAmplitude?: (amp: number, active: boolean) => void
  ) => void;
}

interface PromptOption {
  id: string;
  label: Record<LanguageCode, string>;
  question: Record<LanguageCode, string>;
  icon: 'drought' | 'rain' | 'crops' | 'govt';
}

const PROMPT_OPTIONS: PromptOption[] = [
  {
    id: 'drought',
    icon: 'drought',
    label: { en: 'Drought risk', hi: 'सूखा जोखिम', mr: 'दुष्काळ धोका' },
    question: {
      en: 'What is the drought risk and heat outlook for Nagpur and Maharashtra?',
      hi: 'नागपुर और महाराष्ट्र में सूखे और गर्मी का जोखिम कितना है?',
      mr: 'नागपूर आणि महाराष्ट्रात दुष्काळ आणि उष्णतेचा धोका किती आहे?',
    },
  },
  {
    id: 'rain',
    icon: 'rain',
    label: { en: 'Rainfall outlook', hi: 'बारिश अनुमान', mr: 'पावसाचा अंदाज' },
    question: {
      en: 'What is the monsoon rainfall outlook and Pacific El Niño status?',
      hi: 'मानसून बारिश का अनुमान और प्रशांत अल नीनो की स्थिति क्या है?',
      mr: 'मान्सून पावसाचा अंदाज आणि प्रशांत एल निनोची स्थिती काय आहे?',
    },
  },
  {
    id: 'crops',
    icon: 'crops',
    label: { en: 'Best crops', hi: 'सही फसल चुनें', mr: 'योग्य पीक निवडा' },
    question: {
      en: 'Which crops are best for Nagpur right now — Cotton or Pigeon Pea?',
      hi: 'नागपुर के लिए अभी कौन सी फसल बेहतर है — कपास या तूर?',
      mr: 'नागपूरसाठी सध्या कोणते पीक योग्य आहे — कापूस की तूर?',
    },
  },
  {
    id: 'govt',
    icon: 'govt',
    label: { en: 'Government advice', hi: 'सरकारी सलाह', mr: 'सरकारी सल्ला' },
    question: {
      en: 'What is the official IMD, ICAR, and KVK advisory for farmers?',
      hi: 'किसानों के लिए IMD, ICAR और KVK की सरकारी सलाह क्या है?',
      mr: 'शेतकऱ्यांसाठी IMD, ICAR आणि KVK चा सरकारी सल्ला काय आहे?',
    },
  },
];

const GREETING_BY_LANG: Record<LanguageCode, string> = {
  en: 'Namaste! What would you like to know today, or how can I help you?',
  hi: 'नमस्ते! आज आप क्या जानना चाहेंगे, या मैं आपकी क्या मदद कर सकता हूँ?',
  mr: 'नमस्कार! आज तुम्हाला काय जाणून घ्यायचे आहे, किंवा मी तुमची काय मदत करू शकतो?',
};

const FOLLOWUP_BY_LANG: Record<LanguageCode, string> = {
  en: 'Do you want to know anything else?',
  hi: 'क्या आप कुछ और जानना चाहेंगे?',
  mr: 'तुम्हाला आणखी काही जाणून घ्यायचे आहे का?',
};

const CHAR_W = 112;
const CHAR_H = 146;
const CONTAINER_MARGIN = 16;
const BOTTOM_FOOTER_CLEARANCE = 94; // At least 90px clear of Chat button and footer
const WALK_SPEED_PX_PER_SEC = 340;
const SILENT_SIT_TIMEOUT_MS = 22000;
const SILENT_SLEEP_AFTER_SIT_MS = 10000;
const IDLE_MICRO_ACTIONS: IdleMicroAction[] = ['look_around', 'wave', 'stretch'];

const THINKING_FILLER_BY_LANG: Record<LanguageCode, string> = {
  en: 'Checking live data...',
  hi: 'लाइव डेटा देख रहा हूँ...',
  mr: 'थेट माहिती पाहत आहे...',
};

interface VisibleBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  containerW: number;
  containerH: number;
}

interface LocalRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Computes strictly visible bounds inside the dashboard container (with 16px margins),
 * intersected with the visible browser viewport and >= 90px clear of footer/Chat button.
 */
function getVisibleContainerBounds(containerEl: HTMLDivElement | null): VisibleBounds {
  if (!containerEl || typeof window === 'undefined') {
    return { minX: 16, maxX: 800, minY: 16, maxY: 420, containerW: 960, containerH: 600 };
  }
  const cRect = containerEl.getBoundingClientRect();
  const headerBottom = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0;
  const footerTop = document.querySelector('footer')?.getBoundingClientRect().top ?? window.innerHeight;

  const visRight = Math.min(cRect.width, window.innerWidth - cRect.left);
  const visTop = Math.max(0, headerBottom - cRect.top);
  const visBottom = Math.min(
    cRect.height,
    Math.min(window.innerHeight, footerTop) - cRect.top - BOTTOM_FOOTER_CLEARANCE
  );

  const minX = CONTAINER_MARGIN;
  const maxX = Math.max(minX, Math.round(visRight - CHAR_W - CONTAINER_MARGIN));
  const minY = Math.max(CONTAINER_MARGIN, Math.round(visTop + CONTAINER_MARGIN));
  const maxY = Math.max(minY, Math.round(visBottom - CHAR_H));

  return {
    minX,
    maxX,
    minY,
    maxY,
    containerW: Math.round(cRect.width),
    containerH: Math.round(cRect.height),
  };
}

function isOutsideVisibleBounds(x: number, y: number, b: VisibleBounds): boolean {
  return x < b.minX || x > b.maxX || y < b.minY || y > b.maxY;
}

function clampToVisibleBounds(x: number, y: number, b: VisibleBounds): { x: number; y: number } {
  return {
    x: Math.min(b.maxX, Math.max(b.minX, Math.round(x))),
    y: Math.min(b.maxY, Math.max(b.minY, Math.round(y))),
  };
}

function getVisibleCentre(b: VisibleBounds): { x: number; y: number } {
  const cx = Math.round((b.minX + b.maxX) / 2);
  const cy = Math.round((b.minY + b.maxY) / 2);
  return clampToVisibleBounds(cx, cy, b);
}

function getContainerPanelRects(containerEl: HTMLDivElement | null): LocalRect[] {
  if (!containerEl) return [];
  const cRect = containerEl.getBoundingClientRect();
  return Array.from(containerEl.querySelectorAll('.glass-panel')).map((node) => {
    const r = node.getBoundingClientRect();
    return {
      left: r.left - cRect.left,
      top: r.top - cRect.top,
      right: r.right - cRect.left,
      bottom: r.bottom - cRect.top,
    };
  });
}

function overlapAreaWithPanels(lx: number, ly: number, rects: LocalRect[]): number {
  const jL = lx + 8;
  const jR = lx + CHAR_W - 8;
  const jT = ly + 6;
  const jB = ly + CHAR_H - 6;
  let area = 0;
  for (const r of rects) {
    const ox = Math.max(0, Math.min(jR, r.right) - Math.max(jL, r.left));
    const oy = Math.max(0, Math.min(jB, r.bottom) - Math.max(jT, r.top));
    area += ox * oy;
  }
  return area;
}

function findMarginBesideCard(
  targetEl: Element | null,
  containerEl: HTMLDivElement | null,
  b: VisibleBounds
): { x: number; y: number; yaw: number } {
  if (!containerEl) {
    const c = getVisibleCentre(b);
    return { ...c, yaw: 0.25 };
  }
  const cRect = containerEl.getBoundingClientRect();
  const panels = getContainerPanelRects(containerEl);

  const localTarget: LocalRect | null = targetEl
    ? (() => {
        const r = targetEl.getBoundingClientRect();
        return {
          left: r.left - cRect.left,
          top: r.top - cRect.top,
          right: r.right - cRect.left,
          bottom: r.bottom - cRect.top,
        };
      })()
    : null;

  const desiredY = localTarget
    ? localTarget.top + Math.min(90, Math.max(12, (localTarget.bottom - localTarget.top) * 0.2))
    : Math.round((b.minY + b.maxY) / 2);

  const candidates: Array<{ x: number; y: number; yaw: number }> = [];
  if (localTarget) {
    candidates.push(
      { x: localTarget.right + 12, y: desiredY, yaw: -0.45 },
      { x: localTarget.left - CHAR_W - 12, y: desiredY, yaw: 0.45 },
      { x: localTarget.left + 12, y: localTarget.bottom + 12, yaw: 0.25 }
    );
  }

  candidates.push(
    { x: b.minX, y: desiredY, yaw: 0.38 },
    { x: b.maxX, y: desiredY, yaw: -0.38 },
    { x: b.minX, y: b.maxY, yaw: 0.32 },
    { x: b.minX, y: b.minY + 12, yaw: 0.32 },
    { x: Math.round((b.minX + b.maxX) / 2), y: b.maxY, yaw: 0.15 }
  );

  let best = { ...clampToVisibleBounds(candidates[0].x, candidates[0].y, b), yaw: candidates[0].yaw, score: Infinity };
  for (const c of candidates) {
    const spot = clampToVisibleBounds(c.x, c.y, b);
    const overlap = overlapAreaWithPanels(spot.x, spot.y, panels);
    const dist = localTarget
      ? Math.hypot(
          spot.x + CHAR_W / 2 - (localTarget.left + (localTarget.right - localTarget.left) / 2),
          spot.y + CHAR_H / 2 - (localTarget.top + (localTarget.bottom - localTarget.top) / 2)
        )
      : Math.abs(spot.y - desiredY);
    const score = overlap * 1000 + dist;
    if (score < best.score) {
      best = { x: spot.x, y: spot.y, yaw: c.yaw, score };
    }
  }

  return { x: best.x, y: best.y, yaw: best.yaw };
}

function findSafeRestSpot(
  containerEl: HTMLDivElement | null,
  b: VisibleBounds
): { x: number; y: number; yaw: number } {
  const panels = getContainerPanelRects(containerEl);
  // Prefer visible left or upper-right margins away from bottom-right Chat button
  const candidates = [
    { x: b.minX, y: b.maxY, yaw: 0.3 },
    { x: b.minX, y: Math.round((b.minY + b.maxY) / 2), yaw: 0.3 },
    { x: b.maxX, y: b.minY + 16, yaw: -0.3 },
    { x: Math.round((b.minX + b.maxX) / 2), y: b.maxY, yaw: 0.14 },
  ];

  let best = {
    ...clampToVisibleBounds(candidates[0].x, candidates[0].y, b),
    yaw: candidates[0].yaw,
    overlap: Infinity,
  };
  for (const c of candidates) {
    const spot = clampToVisibleBounds(c.x, c.y, b);
    const overlap = overlapAreaWithPanels(spot.x, spot.y, panels);
    if (overlap < best.overlap) {
      best = { x: spot.x, y: spot.y, yaw: c.yaw, overlap };
    }
  }
  return { x: best.x, y: best.y, yaw: best.yaw };
}

function pickRandomIdleSpot(
  containerEl: HTMLDivElement | null,
  b: VisibleBounds,
  currentPos: { x: number; y: number }
): { x: number; y: number; yaw: number } {
  const panels = getContainerPanelRects(containerEl);
  const candidates: Array<{ x: number; y: number; yaw: number }> = [];
  const xSpan = Math.max(40, b.maxX - b.minX);
  const ySpan = Math.max(40, b.maxY - b.minY);

  // Sample edge margins + visible open gaps so Jarvis roams freely without covering cards
  for (let i = 0; i < 10; i++) {
    const pickLeft = i % 3 === 0;
    const pickRight = i % 3 === 1;
    const x = pickLeft
      ? b.minX + Math.round(Math.random() * Math.min(48, xSpan * 0.14))
      : pickRight
        ? b.maxX - Math.round(Math.random() * Math.min(48, xSpan * 0.14))
        : b.minX + Math.round(Math.random() * xSpan);
    const y = b.minY + Math.round(Math.random() * ySpan);
    candidates.push({
      x,
      y,
      yaw: x < b.minX + xSpan * 0.45 ? 0.32 : x > b.minX + xSpan * 0.55 ? -0.32 : 0.1,
    });
  }

  let best = { ...clampToVisibleBounds(candidates[0].x, candidates[0].y, b), yaw: candidates[0].yaw, score: Infinity };
  for (const c of candidates) {
    const spot = clampToVisibleBounds(c.x, c.y, b);
    const overlap = overlapAreaWithPanels(spot.x, spot.y, panels);
    const moveDist = Math.hypot(spot.x - currentPos.x, spot.y - currentPos.y);
    // Prefer low overlap AND actually moving somewhere noticeably new (>= 90px away)
    const staticPenalty = moveDist < 90 ? 180 : 0;
    const score = overlap * 1000 + staticPenalty + Math.random() * 45;
    if (score < best.score) {
      best = { x: spot.x, y: spot.y, yaw: c.yaw, score };
    }
  }
  return { x: best.x, y: best.y, yaw: best.yaw };
}

const KaraokeSpeechText: React.FC<{
  playedSentences: string[];
  activeSentence: string;
  wordRatio: number;
  fallbackText: string;
}> = ({ playedSentences, activeSentence, wordRatio, fallbackText }) => {
  const words = activeSentence.trim() ? activeSentence.trim().split(/\s+/) : [];
  const hasKaraokeData = playedSentences.length > 0 || words.length > 0;
  if (!hasKaraokeData) {
    return <p className="text-xs font-medium leading-relaxed text-[#141e46]">{fallbackText}</p>;
  }
  const clamped = Math.max(0, Math.min(1, wordRatio));
  const revealedCount = words.length > 0 ? Math.max(1, Math.min(words.length, Math.ceil(clamped * words.length))) : 0;
  const visibleWords = words.slice(0, revealedCount);

  return (
    <p className="text-xs leading-relaxed text-[#141e46]">
      {playedSentences.length > 0 && (
        <span className="font-normal text-[#4A5578]">{playedSentences.join(' ')} </span>
      )}
      {visibleWords.map((word, idx) => {
        const isCurrent = idx === visibleWords.length - 1;
        return (
          <span
            key={`${idx}-${word}`}
            className={
              isCurrent
                ? 'rounded bg-[#E6E0F8] px-0.5 font-bold text-[#141e46]'
                : 'font-semibold text-[#141e46]'
            }
          >
            {word}{' '}
          </span>
        );
      })}
    </p>
  );
};

const OptionIcon: React.FC<{ kind: PromptOption['icon'] }> = ({ kind }) => {
  if (kind === 'drought') return <ShieldAlert className="h-3 w-3 text-amber-600" aria-hidden="true" />;
  if (kind === 'rain') return <CloudRain className="h-3 w-3 text-sky-600" aria-hidden="true" />;
  if (kind === 'crops') return <Sprout className="h-3 w-3 text-emerald-600" aria-hidden="true" />;
  return <Droplets className="h-3 w-3 text-[#4C5EA8]" aria-hidden="true" />;
};

export const JarvisOverlay: React.FC<JarvisOverlayProps> = ({
  containerRef,
  activePage,
  language,
  directive,
  voiceEnabled,
  isExternalSpeaking = false,
  externalSpeechPulse = 0,
  externalAudioLevel,
  externalNodTrigger = 0,
  externalGestureMode,
  karaokeState = null,
  externalFollowupPrompt = null,
  wakeTrigger = 0,
  interruptTrigger = 0,
  resetExplainTrigger = 0,
  handsFreeStatus = 'off',
  liveTranscript = '',
  onSpeakingChange,
  onInterruptSpeak,
  onOpenChat,
  onAskQuestion,
  onHighlightSection,
  onSpeakText,
}) => {
  const [pos, setPos] = useState<{ x: number; y: number }>({ x: 300, y: 180 });
  const [visBounds, setVisBounds] = useState<VisibleBounds>({
    minX: 16,
    maxX: 800,
    minY: 16,
    maxY: 420,
    containerW: 960,
    containerH: 600,
  });
  const [pose, setPose] = useState<JarvisPoseState>('walking');
  const [bubbleText, setBubbleText] = useState<string>(GREETING_BY_LANG[language]);
  const [localKaraoke, setLocalKaraoke] = useState<{
    playedSentences: string[];
    activeSentence: string;
    wordRatio: number;
  } | null>(null);
  const [phaseLabel, setPhaseLabel] = useState<
    'greeting' | 'thinking' | 'explaining' | 'followup' | 'smalltalk_options' | 'smalltalk_done'
  >('greeting');
  const [activeSectionBadge, setActiveSectionBadge] = useState<SectionId | null>(null);
  const [bubbleMinimized, setBubbleMinimized] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const skinCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const skinTextureRef = useRef<THREE.CanvasTexture | null>(null);
  const prevMouthOpenRef = useRef<boolean>(false);
  const stateMachineRef = useRef<JarvisStateMachine>(new JarvisStateMachine());
  const poseReactRef = useRef<JarvisPoseState>('walking');
  const isExternalSpeakingRef = useRef<boolean>(isExternalSpeaking);
  isExternalSpeakingRef.current = isExternalSpeaking;

  const boundsRef = useRef<VisibleBounds>(visBounds);
  const containerPosRef = useRef<{ x: number; y: number }>({ x: 300, y: 180 });
  const walkTargetRef = useRef<{
    x: number;
    y: number;
    endYaw: number;
    cardSideSign?: number;
    onArrive?: () => void;
  } | null>(null);

  const languageRef = useRef(language);
  const voiceEnabledRef = useRef(voiceEnabled);
  const onSpeakTextRef = useRef(onSpeakText);
  const onSpeakingChangeRef = useRef(onSpeakingChange);
  const onHighlightRef = useRef(onHighlightSection);

  languageRef.current = language;
  voiceEnabledRef.current = voiceEnabled;
  onSpeakTextRef.current = onSpeakText;
  onSpeakingChangeRef.current = onSpeakingChange;
  onHighlightRef.current = onHighlightSection;

  const lastDirectiveKeyRef = useRef<string>('');
  const lastWalkedSectionRef = useRef<SectionId | null>(null);
  const followupSpokenIdRef = useRef<number>(0);
  const activeRunTokenRef = useRef<number>(0);
  const hasInteractedRef = useRef<boolean>(false);
  const lastActivityMsRef = useRef<number>(Date.now());
  const idleHopTimerRef = useRef<number | null>(null);
  const sleepTimerRef = useRef<number | null>(null);
  const seqTimerRef = useRef<number | null>(null);

  const setMachinePose = (next: JarvisPoseState) => {
    stateMachineRef.current.transitionTo(next);
    if (poseReactRef.current !== next) {
      poseReactRef.current = next;
      setPose(next);
    }
  };

  const clearRestTimers = () => {
    if (idleHopTimerRef.current) window.clearTimeout(idleHopTimerRef.current);
    if (sleepTimerRef.current) window.clearTimeout(sleepTimerRef.current);
    idleHopTimerRef.current = null;
    sleepTimerRef.current = null;
  };

  const scheduleFreeIdleCycle = (resetQuietClock = false) => {
    clearRestTimers();
    if (resetQuietClock) {
      lastActivityMsRef.current = Date.now();
    }
    const quietMs = Date.now() - lastActivityMsRef.current;

    // After sustained ~22s quiet period, walk to a clear rest spot, sit, then sleep ('zzz') with ZERO self-speech
    if (quietMs >= SILENT_SIT_TIMEOUT_MS) {
      const b = getVisibleContainerBounds(containerRef.current);
      boundsRef.current = b;
      const restSpot = findSafeRestSpot(containerRef.current, b);
      setMachinePose('walking');
      walkTargetRef.current = {
        x: restSpot.x,
        y: restSpot.y,
        endYaw: restSpot.yaw,
        onArrive: () => {
          setMachinePose('sitting');
          sleepTimerRef.current = window.setTimeout(() => {
            setMachinePose('sleeping');
          }, SILENT_SLEEP_AFTER_SIT_MS);
        },
      };
      return;
    }

    // Free idle life: random pause (2.2s - 4.6s) -> roam to empty margin -> micro-action (look/wave/stretch) -> repeat
    const delayMs = 2200 + Math.round(Math.random() * 2400);
    idleHopTimerRef.current = window.setTimeout(() => {
      if (poseReactRef.current !== 'idle' || isExternalSpeakingRef.current) return;
      if (Date.now() - lastActivityMsRef.current >= SILENT_SIT_TIMEOUT_MS) {
        scheduleFreeIdleCycle(false);
        return;
      }
      const b = getVisibleContainerBounds(containerRef.current);
      boundsRef.current = b;
      const spot = pickRandomIdleSpot(containerRef.current, b, containerPosRef.current);
      setMachinePose('walking');
      walkTargetRef.current = {
        x: spot.x,
        y: spot.y,
        endYaw: spot.yaw,
        onArrive: () => {
          setMachinePose('idle');
          const action = IDLE_MICRO_ACTIONS[Math.floor(Math.random() * IDLE_MICRO_ACTIONS.length)];
          stateMachineRef.current.setIdleMicroAction(action);
          scheduleFreeIdleCycle(false);
        },
      };
    }, delayMs);
  };

  const wakeJarvis = () => {
    lastActivityMsRef.current = Date.now();
    clearRestTimers();
    const woke = stateMachineRef.current.wake();
    stateMachineRef.current.setFacingYaw(0.08);
    if (woke) {
      poseReactRef.current = 'idle';
      setPose('idle');
      setBubbleMinimized(false);
    }
  };

  const recomputeBoundsAndTeleportIfOutside = () => {
    const b = getVisibleContainerBounds(containerRef.current);
    boundsRef.current = b;
    setVisBounds(b);
    if (isOutsideVisibleBounds(containerPosRef.current.x, containerPosRef.current.y, b)) {
      const centre = getVisibleCentre(b);
      containerPosRef.current = centre;
      walkTargetRef.current = null;
      setPos(centre);
    }
  };

  // Recompute bounds on ResizeObserver, scroll, resize, and activePage changes
  useEffect(() => {
    recomputeBoundsAndTeleportIfOutside();
    const el = containerRef.current;
    let observer: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => recomputeBoundsAndTeleportIfOutside());
      observer.observe(el);
    }
    window.addEventListener('resize', recomputeBoundsAndTeleportIfOutside, { passive: true });
    window.addEventListener('scroll', recomputeBoundsAndTeleportIfOutside, { passive: true });
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', recomputeBoundsAndTeleportIfOutside);
      window.removeEventListener('scroll', recomputeBoundsAndTeleportIfOutside);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePage]);

  // Sync external streaming speech pulse, RMS amplitude, end-of-sentence nod, and gesture mode
  useEffect(() => {
    if (externalSpeechPulse > 0) {
      stateMachineRef.current.pulseSpeech(1.0);
    }
  }, [externalSpeechPulse]);

  useEffect(() => {
    if (!externalAudioLevel) return;
    stateMachineRef.current.setLiveAudioLevel(externalAudioLevel.amp, externalAudioLevel.active);
    if (externalAudioLevel.active) {
      lastActivityMsRef.current = Date.now();
      clearRestTimers();
    }
  }, [externalAudioLevel]);

  useEffect(() => {
    if (externalNodTrigger > 0) {
      stateMachineRef.current.triggerSentenceEndNod(0.48);
    }
  }, [externalNodTrigger]);

  useEffect(() => {
    if (externalGestureMode) {
      stateMachineRef.current.setTalkGesture(externalGestureMode, 1);
    }
  }, [externalGestureMode]);

  useEffect(() => {
    if (isExternalSpeaking) {
      lastActivityMsRef.current = Date.now();
      clearRestTimers();
      if (poseReactRef.current !== 'walking') {
        setMachinePose('talking');
      }
    } else if (poseReactRef.current === 'talking') {
      stateMachineRef.current.setLiveAudioLevel(0, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isExternalSpeaking]);

  // Handle post-stream follow-up prompt once
  useEffect(() => {
    if (!externalFollowupPrompt || externalFollowupPrompt.id === followupSpokenIdRef.current) return;
    followupSpokenIdRef.current = externalFollowupPrompt.id;
    setPhaseLabel('followup');
    setBubbleText(externalFollowupPrompt.text);
    setLocalKaraoke(null);
    stateMachineRef.current.setLiveAudioLevel(0, false);
    stateMachineRef.current.setTalkGesture('open_palm', 1);
    onHighlightRef.current(null);
    setMachinePose('idle');
    scheduleFreeIdleCycle(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalFollowupPrompt]);

  // Build Minecraft PlayerObject ('J' hoodie) inside container-clamped Three.js canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, CHAR_W / CHAR_H, 0.1, 200);
    camera.position.set(0, 3, 56);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.AmbientLight(0xffffff, 1.45));
    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.15);
    keyLight.position.set(18, 28, 30);
    scene.add(keyLight);

    const player = new PlayerObject();
    player.skin.modelType = 'default';
    const skinCanvas = createJarvisSkinCanvas();
    skinCanvasRef.current = skinCanvas;
    let skinTexture: THREE.CanvasTexture | null = null;
    if (skinCanvas) {
      skinTexture = new THREE.CanvasTexture(skinCanvas);
      skinTexture.magFilter = THREE.NearestFilter;
      skinTexture.minFilter = THREE.NearestFilter;
      skinTexture.colorSpace = THREE.SRGBColorSpace;
      skinTexture.needsUpdate = true;
      skinTextureRef.current = skinTexture;
      player.skin.map = skinTexture;
    }
    scene.add(player);

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(CHAR_W, CHAR_H, false);
      renderer.setClearColor(0x000000, 0);
    } catch {
      renderer = null;
    }

    let rafId = 0;
    let prevMs = performance.now();

    const tickFrame = (nowMs: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - prevMs) / 1000));
      prevMs = nowMs;

      const b = getVisibleContainerBounds(containerRef.current);
      boundsRef.current = b;

      if (isOutsideVisibleBounds(containerPosRef.current.x, containerPosRef.current.y, b)) {
        const centre = getVisibleCentre(b);
        containerPosRef.current = centre;
        walkTargetRef.current = null;
        setPos(centre);
      }

      const sm = stateMachineRef.current;
      let walkRatio = 1;

      const target = walkTargetRef.current;
      if (target) {
        const safeTarget = clampToVisibleBounds(target.x, target.y, b);
        const dx = safeTarget.x - containerPosRef.current.x;
        const dy = safeTarget.y - containerPosRef.current.y;
        const dist = Math.hypot(dx, dy);

        if (dist <= 6) {
          containerPosRef.current = safeTarget;
          walkTargetRef.current = null;
          sm.setFacingYaw(target.endYaw);
          if (target.onArrive) {
            target.onArrive();
          } else {
            setMachinePose(isExternalSpeakingRef.current ? 'talking' : 'idle');
          }
          setPos(safeTarget);
        } else {
          if (sm.state !== 'walking') {
            setMachinePose('walking');
          }
          const step = Math.min(dist, WALK_SPEED_PX_PER_SEC * dt);
          const next = clampToVisibleBounds(
            containerPosRef.current.x + (dx / dist) * step,
            containerPosRef.current.y + (dy / dist) * step,
            b
          );
          containerPosRef.current = next;
          walkRatio = Math.min(1.25, Math.max(0.6, dist / 90));
          sm.setFacingYaw(dx >= 0 ? 0.55 : -0.55);
          setPos(next);
        }
      }

      sm.tick(dt, player, walkRatio);
      const wantMouthOpen = sm.isMouthOpen();
      if (
        wantMouthOpen !== prevMouthOpenRef.current &&
        skinCanvasRef.current &&
        skinTextureRef.current
      ) {
        prevMouthOpenRef.current = wantMouthOpen;
        setJarvisMouthState(skinCanvasRef.current, wantMouthOpen);
        skinTextureRef.current.needsUpdate = true;
      }
      renderer?.render(scene, camera);
      rafId = window.requestAnimationFrame(tickFrame);
    };

    rafId = window.requestAnimationFrame(tickFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      skinTextureRef.current = null;
      skinCanvasRef.current = null;
      skinTexture?.dispose();
      renderer?.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (wakeTrigger > 0) {
      wakeJarvis();
      scheduleFreeIdleCycle(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wakeTrigger]);

  // Reset explanation state cleanly at the start of every new user request so repeat questions get full treatment
  useEffect(() => {
    if (resetExplainTrigger === 0) return;
    lastDirectiveKeyRef.current = '';
    lastWalkedSectionRef.current = null;
    followupSpokenIdRef.current = 0;
    walkTargetRef.current = null;
    if (seqTimerRef.current) window.clearTimeout(seqTimerRef.current);
    setActiveSectionBadge(null);
    onHighlightRef.current(null);
    setLocalKaraoke(null);
    stateMachineRef.current.setLiveAudioLevel(0, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetExplainTrigger]);

  useEffect(() => {
    if (interruptTrigger === 0) return;
    activeRunTokenRef.current += 1;
    hasInteractedRef.current = true;
    walkTargetRef.current = null;
    if (seqTimerRef.current) window.clearTimeout(seqTimerRef.current);
    stateMachineRef.current.setLiveAudioLevel(0, false);
    stateMachineRef.current.setTalkGesture('open_palm', 1);
    onSpeakingChangeRef.current?.(false);
    onHighlightRef.current(null);
    setMachinePose('idle');
    setPhaseLabel('followup');
    setLocalKaraoke(null);
    setBubbleText(FOLLOWUP_BY_LANG[languageRef.current]);
    setBubbleMinimized(false);
    scheduleFreeIdleCycle(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interruptTrigger]);

  // Initial load: start near centre of the visible dashboard area & greet farmer
  useEffect(() => {
    const token = ++activeRunTokenRef.current;
    const b = getVisibleContainerBounds(containerRef.current);
    boundsRef.current = b;
    setVisBounds(b);
    const centre = getVisibleCentre(b);
    const startSpot = clampToVisibleBounds(Math.max(b.minX, centre.x - 140), centre.y, b);
    containerPosRef.current = startSpot;
    setPos(startSpot);

    const greetingText = GREETING_BY_LANG[languageRef.current];
    setBubbleText(greetingText);
    setLocalKaraoke(voiceEnabledRef.current ? { playedSentences: [], activeSentence: '', wordRatio: 0 } : null);
    setPhaseLabel('greeting');
    setMachinePose('walking');
    stateMachineRef.current.triggerGreetingWave(2.6);

    walkTargetRef.current = {
      x: centre.x,
      y: centre.y,
      endYaw: 0.08,
      onArrive: () => {
        if (hasInteractedRef.current || activeRunTokenRef.current !== token) return;
        setMachinePose('talking');
        stateMachineRef.current.setTalkGesture('open_palm', 1);
        stateMachineRef.current.triggerGreetingWave(2.0);

        const doneGreeting = () => {
          stateMachineRef.current.setLiveAudioLevel(0, false);
          onSpeakingChangeRef.current?.(false);
          if (hasInteractedRef.current || activeRunTokenRef.current !== token) return;
          setLocalKaraoke(null);
          setMachinePose('idle');
          scheduleFreeIdleCycle(true);
        };

        if (voiceEnabledRef.current) {
          onSpeakingChangeRef.current?.(true);
          onSpeakTextRef.current(
            greetingText,
            languageRef.current,
            doneGreeting,
            () => stateMachineRef.current.pulseSpeech(0.95),
            (ratio) => {
              if (activeRunTokenRef.current !== token) return;
              setLocalKaraoke({ playedSentences: [], activeSentence: greetingText, wordRatio: ratio });
            },
            (amp, active) => {
              if (activeRunTokenRef.current !== token) return;
              stateMachineRef.current.setLiveAudioLevel(amp, active);
            }
          );
        } else {
          seqTimerRef.current = window.setTimeout(doneGreeting, 1600);
        }
      },
    };

    return () => {
      clearRestTimers();
      if (seqTimerRef.current) window.clearTimeout(seqTimerRef.current);
    };
    // Initial mount only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (phaseLabel === 'greeting') {
      setBubbleText(GREETING_BY_LANG[language]);
    } else if (phaseLabel === 'followup') {
      setBubbleText(FOLLOWUP_BY_LANG[language]);
    }
  }, [language, phaseLabel]);

  // Handle directives: supports small-talk greetings, parallel walking during 'Thinking', pointing at card, and karaoke-synced speech!
  useEffect(() => {
    if (!directive) return;
    const key = `${directive.id}|${directive.targetSection}|${directive.text}|${Boolean(directive.isThinking)}`;
    if (key === lastDirectiveKeyRef.current) return;
    lastDirectiveKeyRef.current = key;
    hasInteractedRef.current = true;
    lastActivityMsRef.current = Date.now();
    const token = ++activeRunTokenRef.current;

    setBubbleMinimized(false);
    clearRestTimers();
    if (seqTimerRef.current) window.clearTimeout(seqTimerRef.current);

    stateMachineRef.current.wake();
    stateMachineRef.current.setFacingYaw(0.08);

    // Pure greetings / thanks / bye / how-are-you: respond warmly right where Jarvis is without navigating or explaining data!
    if (directive.smallTalk) {
      walkTargetRef.current = null;
      const smallTalkMeta = directive.smallTalk;
      const effectiveLang = directive.language ?? languageRef.current;
      onHighlightRef.current(null);
      setActiveSectionBadge(null);
      setPhaseLabel(smallTalkMeta.showOptions ? 'smalltalk_options' : 'smalltalk_done');
      setBubbleText(directive.text);
      setMachinePose('talking');
      stateMachineRef.current.setTalkGesture('open_palm', 1);
      if (smallTalkMeta.wave) {
        stateMachineRef.current.triggerGreetingWave(2.2);
      }

      const finishSmallTalk = () => {
        stateMachineRef.current.setLiveAudioLevel(0, false);
        onSpeakingChangeRef.current?.(false);
        if (activeRunTokenRef.current !== token) return;
        setLocalKaraoke(null);
        setMachinePose('idle');
        scheduleFreeIdleCycle(true);
      };

      if (voiceEnabledRef.current) {
        onSpeakingChangeRef.current?.(true);
        setLocalKaraoke({ playedSentences: [], activeSentence: '', wordRatio: 0 });
        onSpeakTextRef.current(
          directive.text,
          effectiveLang,
          finishSmallTalk,
          () => stateMachineRef.current.pulseSpeech(0.95),
          (ratio) => {
            if (activeRunTokenRef.current !== token) return;
            setLocalKaraoke({ playedSentences: [], activeSentence: directive.text, wordRatio: ratio });
          },
          (amp, active) => {
            if (activeRunTokenRef.current !== token) return;
            stateMachineRef.current.setLiveAudioLevel(amp, active);
          }
        );
      } else {
        setLocalKaraoke(null);
        seqTimerRef.current = window.setTimeout(finishSmallTalk, 1600);
      }
      return;
    }

    onHighlightRef.current(directive.targetSection);
    setActiveSectionBadge(directive.targetSection);
    setPhaseLabel(directive.isThinking ? 'thinking' : 'explaining');
    setBubbleText(directive.text);
    setLocalKaraoke(null);

    // If Jarvis is already standing beside this section and playing managed speech, keep talking smoothly without interrupting his pose
    if (directive.managedSpeech && lastWalkedSectionRef.current === directive.targetSection) {
      setMachinePose('talking');
      return;
    }

    lastWalkedSectionRef.current = directive.targetSection;
    setMachinePose('walking');

    window.requestAnimationFrame(() => {
      if (activeRunTokenRef.current !== token) return;
      const targetEl =
        document.getElementById(`section-${directive.targetSection}`) ??
        document.querySelector(`[data-jarvis-section="${directive.targetSection}"]`) ??
        document.querySelector('main section');

      if (targetEl && 'scrollIntoView' in targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }

      window.requestAnimationFrame(() => {
        if (activeRunTokenRef.current !== token) return;
        const b = getVisibleContainerBounds(containerRef.current);
        boundsRef.current = b;
        setVisBounds(b);
        const marginSpot = findMarginBesideCard(targetEl, containerRef.current, b);
        const cardSideSign = marginSpot.yaw >= 0 ? 1 : -1;

        walkTargetRef.current = {
          x: marginSpot.x,
          y: marginSpot.y,
          endYaw: marginSpot.yaw,
          cardSideSign,
          onArrive: () => {
            if (activeRunTokenRef.current !== token) return;
            stateMachineRef.current.setTalkGesture('point_card', cardSideSign);
            if (directive.isThinking || directive.managedSpeech) {
              setMachinePose(directive.isThinking ? 'idle' : 'talking');
              return;
            }

            setMachinePose('talking');
            const effectiveLang = directive.language ?? languageRef.current;

            const finishFollowup = () => {
              stateMachineRef.current.setLiveAudioLevel(0, false);
              onSpeakingChangeRef.current?.(false);
              if (activeRunTokenRef.current !== token) return;
              setLocalKaraoke(null);
              setMachinePose('idle');
              scheduleFreeIdleCycle(true);
            };

            const afterAnswer = () => {
              stateMachineRef.current.triggerSentenceEndNod(0.45);
              if (activeRunTokenRef.current !== token) {
                onSpeakingChangeRef.current?.(false);
                return;
              }
              setPhaseLabel('followup');
              const followupText = FOLLOWUP_BY_LANG[effectiveLang];
              setBubbleText(followupText);
              stateMachineRef.current.setTalkGesture('open_palm', 1);
              onHighlightRef.current(null);

              if (voiceEnabledRef.current && followupSpokenIdRef.current !== directive.id) {
                followupSpokenIdRef.current = directive.id;
                setLocalKaraoke({ playedSentences: [], activeSentence: '', wordRatio: 0 });
                onSpeakTextRef.current(
                  followupText,
                  effectiveLang,
                  finishFollowup,
                  () => stateMachineRef.current.pulseSpeech(0.85),
                  (ratio) => {
                    if (activeRunTokenRef.current !== token) return;
                    setLocalKaraoke({ playedSentences: [], activeSentence: followupText, wordRatio: ratio });
                  },
                  (amp, active) => {
                    if (activeRunTokenRef.current !== token) return;
                    stateMachineRef.current.setLiveAudioLevel(amp, active);
                  }
                );
              } else {
                finishFollowup();
              }
            };

            if (voiceEnabledRef.current) {
              onSpeakingChangeRef.current?.(true);
              setLocalKaraoke({ playedSentences: [], activeSentence: '', wordRatio: 0 });
              onSpeakTextRef.current(
                directive.text,
                effectiveLang,
                afterAnswer,
                () => stateMachineRef.current.pulseSpeech(1.0),
                (ratio) => {
                  if (activeRunTokenRef.current !== token) return;
                  setLocalKaraoke({ playedSentences: [], activeSentence: directive.text, wordRatio: ratio });
                },
                (amp, active) => {
                  if (activeRunTokenRef.current !== token) return;
                  stateMachineRef.current.setLiveAudioLevel(amp, active);
                }
              );
            } else {
              const readMs = Math.min(4800, Math.max(1800, directive.text.length * 24));
              seqTimerRef.current = window.setTimeout(afterAnswer, readMs);
            }
          },
        };
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [directive]);

  // Strict visible-bounds speech bubble geometry (never clipped at left/right/top/bottom)
  const availableW = Math.max(200, visBounds.maxX - visBounds.minX + CHAR_W);
  const bubbleW = Math.min(286, availableW);
  const desiredBubbleLeft = pos.x + Math.round((CHAR_W - bubbleW) / 2);
  const clampedBubbleLeft = Math.min(
    Math.max(visBounds.minX, visBounds.maxX + CHAR_W - bubbleW),
    Math.max(visBounds.minX, desiredBubbleLeft)
  );
  const bubbleOffsetX = clampedBubbleLeft - pos.x;

  // Prefer placing bubble ABOVE character; if near top edge, flip beside (left/right) cleanly
  const roomAbove = pos.y - visBounds.minY;
  const placeBeside = roomAbove < 175;
  const besideLeft =
    pos.x - bubbleW - 10 >= visBounds.minX
      ? -(bubbleW + 10)
      : Math.min(visBounds.maxX + CHAR_W - bubbleW - pos.x, CHAR_W + 10);

  return (
    <div aria-live="polite" className="pointer-events-none absolute inset-0 z-40 overflow-hidden">
      <div
        style={{
          transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
          width: CHAR_W,
          height: CHAR_H,
        }}
        className="pointer-events-none absolute top-0 left-0 will-change-transform"
      >
        {!bubbleMinimized && (
          <div
            style={
              placeBeside
                ? { width: bubbleW, top: 0, left: besideLeft }
                : { width: bubbleW, bottom: CHAR_H + 8, left: bubbleOffsetX }
            }
            className="pointer-events-auto absolute rounded-[16px] border border-[#C9BFEA] bg-white/95 p-3 shadow-[0_14px_34px_rgba(20,30,70,0.18)] backdrop-blur-md"
          >
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="inline-flex h-5 items-center gap-1 rounded-full bg-[#E6E0F8] px-2 text-[10px] font-bold text-[#141e46]">
                  <Sparkles className="h-3 w-3 text-[#4C5EA8]" aria-hidden="true" />
                  Jarvis ({pose})
                </span>
                {activeSectionBadge && (phaseLabel === 'explaining' || phaseLabel === 'thinking') && (
                  <span className="rounded-full bg-[#DCEBFA] px-2 py-0.5 text-[10px] font-semibold text-[#141e46]">
                    {phaseLabel === 'thinking' ? 'Thinking' : SECTION_LABELS[activeSectionBadge][language]}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    wakeJarvis();
                    onOpenChat();
                  }}
                  title="Open Jarvis Chat"
                  className="inline-flex items-center gap-1 rounded-full border border-[#C9BFEA] bg-[#E6E0F8]/55 px-2 py-0.5 text-[10px] font-semibold text-[#141e46] hover:bg-[#E6E0F8]"
                >
                  <MessageCircle className="h-2.5 w-2.5" aria-hidden="true" /> Chat
                </button>
                <button
                  type="button"
                  onClick={() => setBubbleMinimized(true)}
                  aria-label="Minimize Jarvis speech bubble"
                  className="rounded-full px-1.5 py-0.5 text-[11px] font-bold text-[#4A5578] hover:bg-[#DCEBFA]/60"
                >
                  ×
                </button>
              </div>
            </div>

            {phaseLabel === 'thinking' ? (
              <p className="text-xs font-medium italic text-[#4A5578]">
                {THINKING_FILLER_BY_LANG[language]}
              </p>
            ) : karaokeState ? (
              karaokeState.activeSentence || karaokeState.playedSentences.length > 0 ? (
                <KaraokeSpeechText
                  playedSentences={karaokeState.playedSentences}
                  activeSentence={karaokeState.activeSentence}
                  wordRatio={karaokeState.wordRatio}
                  fallbackText=""
                />
              ) : (
                <p className="text-xs font-medium italic text-[#4A5578]">
                  {THINKING_FILLER_BY_LANG[language]}
                </p>
              )
            ) : localKaraoke ? (
              <KaraokeSpeechText
                playedSentences={localKaraoke.playedSentences}
                activeSentence={localKaraoke.activeSentence}
                wordRatio={localKaraoke.wordRatio}
                fallbackText={THINKING_FILLER_BY_LANG[language]}
              />
            ) : (
              <p className="text-xs font-medium leading-relaxed text-[#141e46]">{bubbleText}</p>
            )}

            {handsFreeStatus !== 'off' && handsFreeStatus !== 'blocked' && handsFreeStatus !== 'unsupported' && (
              <div className="mt-2 flex items-center gap-2 rounded-[10px] border border-[#C9BFEA] bg-[#DCEBFA]/55 px-2.5 py-1.5 text-[11px] text-[#141e46]">
                <Mic
                  className={`h-3.5 w-3.5 shrink-0 ${
                    handsFreeStatus === 'listening' ? 'text-emerald-600' : 'text-[#4C5EA8]'
                  }`}
                  aria-hidden="true"
                />
                {handsFreeStatus === 'listening' && (
                  <div className="flex items-end gap-0.5" aria-hidden="true">
                    <span className="h-2 w-0.5 animate-pulse rounded-full bg-emerald-600" />
                    <span className="h-3.5 w-0.5 animate-pulse rounded-full bg-[#141e46]" style={{ animationDelay: '150ms' }} />
                    <span className="h-2.5 w-0.5 animate-pulse rounded-full bg-emerald-600" style={{ animationDelay: '300ms' }} />
                  </div>
                )}
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#141e46]">
                  {handsFreeStatus === 'listening'
                    ? 'Listening'
                    : handsFreeStatus === 'processing'
                      ? 'Thinking'
                      : handsFreeStatus === 'paused_speaking'
                        ? 'Speaking'
                        : 'Paused'}
                </span>
                <span className="truncate font-medium">
                  {liveTranscript ? liveTranscript : handsFreeStatus === 'listening' ? 'Speak your question...' : ''}
                </span>
              </div>
            )}

            {(pose === 'talking' || isExternalSpeaking) && onInterruptSpeak && (
              <button
                type="button"
                onClick={onInterruptSpeak}
                className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
              >
                <Hand className="h-3 w-3" aria-hidden="true" />
                <span>Interrupt &amp; Speak (Space)</span>
              </button>
            )}

            {(phaseLabel === 'greeting' || phaseLabel === 'followup' || phaseLabel === 'smalltalk_options') && (
              <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Quick help options">
                {PROMPT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      wakeJarvis();
                      onAskQuestion(opt.question[language]);
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-[#C9BFEA] bg-[#DCEBFA]/60 px-2.5 py-1 text-[11px] font-semibold text-[#141e46] transition hover:border-[#4C5EA8] hover:bg-[#E6E0F8]"
                  >
                    <OptionIcon kind={opt.icon} />
                    <span>{opt.label[language]}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          data-jarvis-state={pose}
          onClick={() => {
            if ((pose === 'talking' || isExternalSpeaking) && onInterruptSpeak) {
              onInterruptSpeak();
              return;
            }
            wakeJarvis();
            if (bubbleMinimized) {
              setBubbleMinimized(false);
            } else {
              onOpenChat();
            }
          }}
          aria-label={`Minecraft Jarvis (${pose}) — click to wake, interrupt, or open chat`}
          className="pointer-events-auto relative flex h-full w-full cursor-pointer items-center justify-center rounded-2xl focus-visible:outline-2 focus-visible:outline-[#4C5EA8]"
        >
          {pose === 'sleeping' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1 right-1 z-10 flex items-end gap-0.5 font-extrabold text-[#4C5EA8]"
            >
              <span className="animate-bounce text-[11px]" style={{ animationDelay: '0ms' }}>
                z
              </span>
              <span className="animate-bounce text-xs" style={{ animationDelay: '180ms' }}>
                z
              </span>
              <span className="animate-bounce text-sm" style={{ animationDelay: '360ms' }}>
                z
              </span>
            </div>
          )}

          {pose === 'sitting' && (
            <span className="absolute top-1 right-1 z-10 inline-flex items-center gap-0.5 rounded-full border border-[#C9BFEA] bg-white/95 px-2 py-0.5 text-[10px] font-bold text-[#4C5EA8] shadow-xs">
              <Armchair className="h-3 w-3" aria-hidden="true" />
            </span>
          )}

          <canvas
            ref={canvasRef}
            width={CHAR_W}
            height={CHAR_H}
            style={{ width: CHAR_W, height: CHAR_H }}
            className="block"
          />
        </button>
      </div>
    </div>
  );
};

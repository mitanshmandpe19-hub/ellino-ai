import type { LanguageCode } from '../types/climate';
import { LANGUAGE_LABELS } from './i18n';
import { prepareTextForSpeech, splitIntoSentences, stripMarkdownAndSymbols } from './speechNormalize';

export type VoiceProfileChoice = 'primary' | 'alternate';

export const VOICE_PROFILES: Record<
  LanguageCode,
  { primary: string; primaryLabel: string; alternate: string; alternateLabel: string }
> = {
  en: {
    primary: 'en-IN-PrabhatNeural',
    primaryLabel: 'Prabhat Male (en-IN)',
    alternate: 'en-IN-NeerjaExpressiveNeural',
    alternateLabel: 'Neerja Expressive (en-IN)',
  },
  hi: {
    primary: 'hi-IN-MadhurNeural',
    primaryLabel: 'Madhur Male (hi-IN)',
    alternate: 'hi-IN-SwaraNeural',
    alternateLabel: 'Swara Neural (hi-IN)',
  },
  mr: {
    primary: 'mr-IN-ManoharNeural',
    primaryLabel: 'Manohar Male (mr-IN)',
    alternate: 'mr-IN-AarohiNeural',
    alternateLabel: 'Aarohi Neural (mr-IN)',
  },
};

const EDGE_TTS_RATE = '+12%';
const EDGE_TTS_RETRY_DELAYS_MS = [150, 350]; // Retries stay well under 1 second
const MAX_TTS_CONCURRENCY = 3; // Parallel edge-tts synthesis limit (3 to 4 concurrent)
const TARGET_CHUNK_SENTENCES = 3; // After short Sentence 1 (<12w), group 2-3 sentences per TTS call
const MAX_CACHE_ENTRIES = 80;

const audioBlobCache = new Map<string, Promise<Blob | null>>();
const decodedAudioCache = new WeakMap<
  Blob,
  Promise<{ buffer: AudioBuffer | null; envelope: number[] | null }>
>();

/**
 * Global monotonic request ID guaranteeing ONLY ONE audio pipeline owns
 * AudioContext and the ping-pong HTMLAudioElements at any instant.
 */
let activeRequestId = 0;
let activeStopFn: (() => void) | null = null;
let sharedAudioA: HTMLAudioElement | null = null;
let sharedAudioB: HTMLAudioElement | null = null;
let activePingPong = 0;
let decodeCtx: AudioContext | null = null;

function getDualAudioElements(): [HTMLAudioElement | null, HTMLAudioElement | null] {
  if (typeof Audio === 'undefined') return [null, null];
  if (!sharedAudioA) sharedAudioA = new Audio();
  if (!sharedAudioB) sharedAudioB = new Audio();
  return [sharedAudioA, sharedAudioB];
}

function resetAudioElement(el: HTMLAudioElement | null): void {
  if (!el) return;
  try {
    el.onended = null;
    el.onerror = null;
    el.pause();
    el.currentTime = 0;
    el.removeAttribute('src');
    el.load();
  } catch {
    // ignore cleanup errors
  }
}

function clearDualAudioElements(): void {
  resetAudioElement(sharedAudioA);
  resetAudioElement(sharedAudioB);
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!decodeCtx) {
    try {
      decodeCtx = new Ctx();
    } catch {
      decodeCtx = null;
    }
  }
  return decodeCtx;
}

/**
 * Decodes an MP3 blob into an AudioBuffer and extracts normalized ~25fps RMS
 * speech energy buckets for mouth/arm sync and zero-gap Web Audio scheduling.
 */
function decodeBlobWithEnvelope(
  blob: Blob
): Promise<{ buffer: AudioBuffer | null; envelope: number[] | null }> {
  const cached = decodedAudioCache.get(blob);
  if (cached) return cached;

  const p = (async () => {
    const ctx = getAudioContext();
    if (!ctx) return { buffer: null, envelope: null };
    try {
      const ab = await blob.arrayBuffer();
      const buffer = await ctx.decodeAudioData(ab.slice(0));
      const ch = buffer.getChannelData(0);
      const step = Math.max(1, Math.floor(buffer.sampleRate / 25));
      const buckets: number[] = [];
      let peak = 0.01;
      for (let i = 0; i < ch.length; i += step) {
        let sum = 0;
        const end = Math.min(ch.length, i + step);
        for (let j = i; j < end; j += 1) {
          sum += ch[j] * ch[j];
        }
        const rms = Math.sqrt(sum / Math.max(1, end - i));
        if (rms > peak) peak = rms;
        buckets.push(rms);
      }
      const envelope = buckets.map((v) => Math.min(1, v / (peak * 0.72)));
      return { buffer, envelope };
    } catch {
      return { buffer: null, envelope: null };
    }
  })();

  decodedAudioCache.set(blob, p);
  return p;
}

export function stopAllJarvisAudio(): void {
  activeRequestId += 1;
  if (activeStopFn) {
    const fn = activeStopFn;
    activeStopFn = null;
    fn();
  }
  clearDualAudioElements();
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function waitMs(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }
    const timer = globalThis.setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        globalThis.clearTimeout(timer);
        resolve();
      },
      { once: true }
    );
  });
}

async function fetchSingleTtsAttempt(
  text: string,
  language: LanguageCode,
  voiceName: string,
  signal?: AbortSignal
): Promise<Blob | null> {
  const localAbort = new AbortController();
  const timeoutId = globalThis.setTimeout(() => localAbort.abort(), 14000);
  const onParentAbort = () => localAbort.abort();
  signal?.addEventListener('abort', onParentAbort, { once: true });

  try {
    const res = await fetch('/api/jarvis/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        language,
        voice: voiceName,
        rate: EDGE_TTS_RATE,
      }),
      signal: localAbort.signal,
    });
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob || blob.size < 256) return null;
    return blob;
  } catch {
    return null;
  } finally {
    globalThis.clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onParentAbort);
  }
}

function fetchEdgeTtsWithRetry(
  text: string,
  language: LanguageCode,
  voiceName: string,
  signal?: AbortSignal
): Promise<Blob | null> {
  const key = `${voiceName}|${EDGE_TTS_RATE}|${text}`;
  const existing = audioBlobCache.get(key);
  if (existing) return existing;

  const promise = (async () => {
    for (let attempt = 0; attempt <= EDGE_TTS_RETRY_DELAYS_MS.length; attempt += 1) {
      if (signal?.aborted) return null;
      const blob = await fetchSingleTtsAttempt(text, language, voiceName, signal);
      if (blob) {
        void decodeBlobWithEnvelope(blob);
        return blob;
      }
      if (attempt < EDGE_TTS_RETRY_DELAYS_MS.length && !signal?.aborted) {
        await waitMs(EDGE_TTS_RETRY_DELAYS_MS[attempt], signal);
      }
    }
    return null;
  })().then((blob) => {
    if (!blob) audioBlobCache.delete(key);
    return blob;
  });

  if (audioBlobCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = audioBlobCache.keys().next().value;
    if (firstKey) audioBlobCache.delete(firstKey);
  }
  audioBlobCache.set(key, promise);
  return promise;
}

export function prewarmCommonSpeechAudio(
  language: LanguageCode,
  voiceProfile: VoiceProfileChoice = 'primary'
): void {
  if (typeof window === 'undefined') return;
  const voice = VOICE_PROFILES[language][voiceProfile];
  const phrases: Record<LanguageCode, string[]> = {
    en: [
      'Okay.',
      'Hello! How can I help you today?',
      'Namaste! What would you like to know today, or how can I help you?',
      'Opening Drought Map now.',
      'Showing groundwater layer now.',
      'Do you want to know anything else?',
      'Do you want more detail on any part?',
    ],
    hi: [
      'ठीक है।',
      'नमस्ते! आज मैं आपकी क्या मदद कर सकता हूँ?',
      'नमस्ते! आज आप क्या जानना चाहेंगे, या मैं आपकी क्या मदद कर सकता हूँ?',
      'सूखा नक्शा खोल रहा हूँ।',
      'भूजल परत दिखा रहा हूँ।',
      'क्या आप कुछ और जानना चाहेंगे?',
      'क्या आप किसी हिस्से के बारे में और विस्तार से जानना चाहेंगे?',
    ],
    mr: [
      'ठीक आहे.',
      'नमस्कार! मी तुम्हाला कशी मदत करू शकतो?',
      'नमस्कार! आज तुम्हाला काय जाणून घ्यायचे आहे, किंवा मी तुमची काय मदत करू शकतो?',
      'दुष्काळ नकाशा उघडत आहे.',
      'भूजल थर दाखवत आहे.',
      'तुम्हाला आणखी काही जाणून घ्यायचे आहे का?',
      'तुम्हाला कोणत्याही भागाबद्दल अधिक सविस्तर माहिती हवी आहे का?',
    ],
  };

  void fetch('/api/jarvis/warmup', { method: 'POST' }).catch(() => {});

  const allSentences: string[] = [];
  for (const p of phrases[language]) {
    const norm = prepareTextForSpeech(p, language);
    for (const s of splitIntoSentences(norm)) {
      allSentences.push(s);
    }
  }

  void (async () => {
    for (const s of allSentences) {
      await fetchEdgeTtsWithRetry(s, language, voice);
      await waitMs(80);
    }
  })();
}

function resolveConsistentBrowserVoice(language: LanguageCode): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const synth = window.speechSynthesis;
  const targetLang = LANGUAGE_LABELS[language].speechLang.toLowerCase();
  const voices = synth.getVoices();
  if (voices.length === 0) return null;
  return (
    voices.find((v) => v.lang.toLowerCase() === targetLang) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(language)) ??
    voices.find((v) => v.lang.toLowerCase().includes('in')) ??
    voices[0]
  );
}

function speakSentenceWithLockedBrowserVoice(
  sentence: string,
  language: LanguageCode,
  lockedVoice: SpeechSynthesisVoice | null,
  requestId: number,
  signal: AbortSignal,
  onProgress?: (ratio: number) => void,
  onAmplitude?: (amp: number, active: boolean) => void
): Promise<void> {
  return new Promise((resolve) => {
    if (requestId !== activeRequestId || signal.aborted) {
      resolve();
      return;
    }

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onAmplitude?.(0.7, true);
      onProgress?.(0.5);
      const timer = globalThis.setTimeout(() => {
        onProgress?.(1);
        onAmplitude?.(0, false);
        resolve();
      }, Math.min(3500, Math.max(900, sentence.length * 36)));
      signal.addEventListener(
        'abort',
        () => {
          globalThis.clearTimeout(timer);
          onAmplitude?.(0, false);
          resolve();
        },
        { once: true }
      );
      return;
    }

    const synth = window.speechSynthesis;
    synth.cancel();

    const utterance = new SpeechSynthesisUtterance(sentence);
    utterance.lang = LANGUAGE_LABELS[language].speechLang;
    utterance.rate = 1.08;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;
    if (lockedVoice) {
      utterance.voice = lockedVoice;
    }

    let settled = false;
    const estMs = Math.max(1200, sentence.length * 52);
    const startMs = Date.now();
    const tick = window.setInterval(() => {
      if (settled || requestId !== activeRequestId || signal.aborted) return;
      onProgress?.(Math.min(0.95, (Date.now() - startMs) / estMs));
      onAmplitude?.(0.35 + 0.5 * Math.abs(Math.sin(Date.now() / 110)), true);
    }, 90);

    const finish = (cancelled = false) => {
      if (settled) return;
      settled = true;
      window.clearInterval(tick);
      signal.removeEventListener('abort', onAbort);
      if (cancelled) {
        synth.cancel();
      } else {
        onProgress?.(1);
      }
      onAmplitude?.(0, false);
      resolve();
    };

    const onAbort = () => finish(true);
    signal.addEventListener('abort', onAbort, { once: true });

    utterance.onboundary = (ev) => {
      if (settled || requestId !== activeRequestId || signal.aborted) return;
      if (typeof ev.charIndex === 'number' && sentence.length > 0) {
        onProgress?.(Math.min(1, ev.charIndex / sentence.length));
      }
      onAmplitude?.(0.9, true);
    };
    utterance.onend = () => finish(false);
    utterance.onerror = () => finish(true);

    onAmplitude?.(0.75, true);
    synth.speak(utterance);
  });
}

export interface ChunkMetaWithGroup {
  tag?: string;
  isFollowup?: boolean;
  isFiller?: boolean;
  geminiProducedMs?: number;
}

export interface SubSentenceEntry<TMeta = unknown> {
  displaySentence: string;
  spokenSentence: string;
  meta?: TMeta;
  geminiProducedMs?: number;
  startFrac: number;
  endFrac: number;
}

interface SynthesizedChunkResult {
  blob: Blob | null;
  buffer: AudioBuffer | null;
  envelope: number[] | null;
  ttsSynthMs: number;
  readyAtPerfMs: number;
}

interface ChunkEntry<TMeta = unknown> {
  chunkIndex: number;
  tag?: string;
  subSentences: Array<SubSentenceEntry<TMeta>>;
  combinedSpoken: string;
  enqueuedAtPerfMs: number;
  synthPromise?: Promise<SynthesizedChunkResult>;
  preloadedUrl?: string;
  preloadedEl?: HTMLAudioElement;
}

export interface SentenceTimingRow {
  sentence: number;
  chunk: number;
  tag: string;
  geminiReadyMs: number;
  ttsSynthMs: number;
  queueWaitMs: number;
  gapBeforePlayMs: number;
  durationMs: number;
  text: string;
}

export interface StreamingSpeechQueueHandle<TMeta = unknown> {
  requestId: number;
  enqueueSentence: (displayText: string, meta?: TMeta) => void;
  markStreamDone: () => void;
  abort: () => void;
}

type QueueVoiceEngineMode = 'undecided' | 'edge-tts' | 'browser-fallback';

/**
 * Plays a decoded AudioBuffer at `scheduledStartCtxSec` (exact sample-accurate Web Audio timing = 0ms gap)
 * while driving per-sentence karaoke & navigation callbacks continuously without blocking audio.
 */
function playDecodedBufferGapless<TMeta>(
  ctx: AudioContext,
  audioBuf: AudioBuffer,
  envelope: number[] | null,
  chunk: ChunkEntry<TMeta>,
  scheduledStartCtxSec: number,
  requestId: number,
  signal: AbortSignal,
  callbacks: {
    onSentenceStart?: (displaySentence: string, meta?: TMeta) => void;
    onWordProgress?: (ratio: number) => void;
    onAmplitude?: (amp: number, active: boolean) => void;
    onSentenceEnd?: () => void;
  },
  onChunkActualPlay: (actualStartPerfMs: number, actualEndPerfMs: number) => void
): Promise<{ played: boolean; endCtxSec: number }> {
  return new Promise((resolve) => {
    if (requestId !== activeRequestId || signal.aborted) {
      resolve({ played: false, endCtxSec: ctx.currentTime });
      return;
    }

    const startCtxSec = Math.max(ctx.currentTime + 0.005, scheduledStartCtxSec);
    const durSec = audioBuf.duration;
    const endCtxSec = startCtxSec + durSec;

    const source = ctx.createBufferSource();
    source.buffer = audioBuf;
    source.connect(ctx.destination);

    let settled = false;
    let rafId = 0;
    let activeSubIdx = -1;
    let recordedPlayStartPerf = 0;

    const cleanup = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      source.onended = null;
      signal.removeEventListener('abort', onAbort);
    };

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (ok && activeSubIdx >= 0) {
        callbacks.onWordProgress?.(1);
        callbacks.onSentenceEnd?.();
      }
      onChunkActualPlay(recordedPlayStartPerf || performance.now(), performance.now());
      resolve({ played: ok, endCtxSec });
    };

    const onAbort = () => {
      try {
        source.stop();
        source.disconnect();
      } catch {
        // ignore
      }
      finish(false);
    };
    signal.addEventListener('abort', onAbort, { once: true });

    const tickProgress = () => {
      if (settled || signal.aborted || requestId !== activeRequestId) return;
      const nowCtx = ctx.currentTime;
      if (nowCtx >= startCtxSec) {
        if (recordedPlayStartPerf === 0) {
          recordedPlayStartPerf = performance.now();
        }
        const elapsed = Math.max(0, nowCtx - startCtxSec);
        const frac = durSec > 0 ? Math.min(1, elapsed / durSec) : 1;

        // Track active sub-sentence inside grouped 2-3 sentence chunk without any pauses
        for (let i = 0; i < chunk.subSentences.length; i += 1) {
          const sub = chunk.subSentences[i];
          if (frac >= sub.startFrac && (frac <= sub.endFrac || i === chunk.subSentences.length - 1)) {
            if (i !== activeSubIdx) {
              if (activeSubIdx >= 0) {
                callbacks.onWordProgress?.(1);
                callbacks.onSentenceEnd?.();
              }
              activeSubIdx = i;
              callbacks.onSentenceStart?.(sub.displaySentence, sub.meta);
            }
            const span = Math.max(0.01, sub.endFrac - sub.startFrac);
            const localRatio = Math.min(1, Math.max(0, (frac - sub.startFrac) / span));
            callbacks.onWordProgress?.(localRatio);
            break;
          }
        }

        if (envelope && envelope.length > 0) {
          const envIdx = Math.min(envelope.length - 1, Math.max(0, Math.floor(elapsed * 25)));
          callbacks.onAmplitude?.(envelope[envIdx], true);
        } else {
          callbacks.onAmplitude?.(0.45 + 0.4 * Math.abs(Math.sin(elapsed * 12)), true);
        }
      }
      rafId = window.requestAnimationFrame(tickProgress);
    };

    source.onended = () => {
      if (requestId !== activeRequestId || signal.aborted) {
        finish(false);
        return;
      }
      finish(true);
    };

    try {
      // Immediately start sentence 0 indicator cleanly when sample playback starts
      if (chunk.subSentences.length > 0 && activeSubIdx === -1 && startCtxSec - ctx.currentTime <= 0.05) {
        activeSubIdx = 0;
        callbacks.onSentenceStart?.(chunk.subSentences[0].displaySentence, chunk.subSentences[0].meta);
        callbacks.onWordProgress?.(0);
      }
      source.start(startCtxSec);
      rafId = window.requestAnimationFrame(tickProgress);
    } catch {
      finish(false);
    }
  });
}

/**
 * Fallback ping-pong dual HTMLAudioElement playback for environments without decoded AudioBuffer.
 * Supports preloaded element playback + immediate next-clip handover on `'ended'`.
 */
function playBlobWithDualAudio<TMeta>(
  blob: Blob,
  envelope: number[] | null,
  chunk: ChunkEntry<TMeta>,
  audioEl: HTMLAudioElement,
  preloadedUrl: string | undefined,
  requestId: number,
  signal: AbortSignal,
  callbacks: {
    onSentenceStart?: (displaySentence: string, meta?: TMeta) => void;
    onWordProgress?: (ratio: number) => void;
    onAmplitude?: (amp: number, active: boolean) => void;
    onSentenceEnd?: () => void;
  },
  onChunkActualPlay: (actualStartPerfMs: number, actualEndPerfMs: number) => void
): Promise<boolean> {
  return new Promise((resolve) => {
    if (requestId !== activeRequestId || signal.aborted) {
      if (preloadedUrl) URL.revokeObjectURL(preloadedUrl);
      resolve(false);
      return;
    }

    const url = preloadedUrl ?? URL.createObjectURL(blob);
    let settled = false;
    let rafId = 0;
    let activeSubIdx = -1;
    let playStartPerf = 0;

    const syncFrame = () => {
      if (settled || signal.aborted || requestId !== activeRequestId) return;
      const dur = audioEl.duration;
      const cur = audioEl.currentTime;
      const frac = Number.isFinite(dur) && dur > 0 ? Math.min(1, Math.max(0, cur / dur)) : 0;

      for (let i = 0; i < chunk.subSentences.length; i += 1) {
        const sub = chunk.subSentences[i];
        if (frac >= sub.startFrac && (frac <= sub.endFrac || i === chunk.subSentences.length - 1)) {
          if (i !== activeSubIdx) {
            if (activeSubIdx >= 0) {
              callbacks.onWordProgress?.(1);
              callbacks.onSentenceEnd?.();
            }
            activeSubIdx = i;
            callbacks.onSentenceStart?.(sub.displaySentence, sub.meta);
          }
          const span = Math.max(0.01, sub.endFrac - sub.startFrac);
          callbacks.onWordProgress?.(Math.min(1, Math.max(0, (frac - sub.startFrac) / span)));
          break;
        }
      }

      if (envelope && envelope.length > 0) {
        const idx = Math.min(envelope.length - 1, Math.max(0, Math.floor(cur * 25)));
        callbacks.onAmplitude?.(envelope[idx], true);
      } else {
        callbacks.onAmplitude?.(0.45 + 0.4 * Math.abs(Math.sin(cur * 12)), true);
      }
      rafId = window.requestAnimationFrame(syncFrame);
    };

    const cleanup = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      audioEl.onended = null;
      audioEl.onerror = null;
      signal.removeEventListener('abort', onAbort);
      onAmplitudeFallback();
      URL.revokeObjectURL(url);
    };

    const onAmplitudeFallback = () => callbacks.onAmplitude?.(0, false);

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (ok && activeSubIdx >= 0) {
        callbacks.onWordProgress?.(1);
        callbacks.onSentenceEnd?.();
      }
      onChunkActualPlay(playStartPerf || performance.now(), performance.now());
      resolve(ok);
    };

    const onAbort = () => {
      if (requestId === activeRequestId) {
        resetAudioElement(audioEl);
      }
      finish(false);
    };

    signal.addEventListener('abort', onAbort, { once: true });

    audioEl.onended = () => {
      if (requestId !== activeRequestId || signal.aborted) {
        finish(false);
        return;
      }
      finish(true);
    };

    audioEl.onerror = () => finish(false);

    if (!preloadedUrl || audioEl.src !== url) {
      audioEl.src = url;
    }
    audioEl.volume = 1.0;
    audioEl.playbackRate = 1.0;

    if (chunk.subSentences.length > 0) {
      activeSubIdx = 0;
      callbacks.onSentenceStart?.(chunk.subSentences[0].displaySentence, chunk.subSentences[0].meta);
      callbacks.onWordProgress?.(0);
    }

    audioEl
      .play()
      .then(() => {
        if (settled || signal.aborted || requestId !== activeRequestId) {
          if (requestId === activeRequestId) resetAudioElement(audioEl);
          finish(false);
          return;
        }
        playStartPerf = performance.now();
        rafId = window.requestAnimationFrame(syncFrame);
      })
      .catch(() => finish(false));
  });
}

/**
 * Zero-gap FIFO speech queue with 3-4 parallel edge-tts workers, sentence grouping
 * (short <12w Sentence 1 alone, remaining grouped 2-3 sentences per chunk),
 * AudioContext sample-accurate scheduling + dual HTMLAudioElement preload fallback,
 * strict requestId isolation, and console.table timing analytics.
 */
export function createStreamingSpeechQueue<TMeta extends ChunkMetaWithGroup = ChunkMetaWithGroup>(
  language: LanguageCode,
  voiceProfile: VoiceProfileChoice,
  callbacks: {
    onStart?: () => void;
    onFirstAudioReady?: (sentenceText: string) => void;
    onSentenceStart?: (displaySentence: string, meta?: TMeta) => void;
    onWordProgress?: (ratio: number) => void;
    onAmplitude?: (amp: number, active: boolean) => void;
    onSentenceEnd?: () => void;
    onAllDone?: (timings?: SentenceTimingRow[]) => void;
  },
  turnStartPerfMs?: number
): StreamingSpeechQueueHandle<TMeta> {
  stopAllJarvisAudio();

  const requestId = activeRequestId;
  const originPerfMs = turnStartPerfMs ?? performance.now();
  const abortCtrl = new AbortController();
  const chosenVoice = VOICE_PROFILES[language][voiceProfile];
  const lockedBrowserVoice = resolveConsistentBrowserVoice(language);

  const pendingSubBuffer: Array<{
    displaySentence: string;
    spokenSentence: string;
    meta?: TMeta;
    geminiProducedMs: number;
  }> = [];
  const chunks: Array<ChunkEntry<TMeta>> = [];
  const timingRows: SentenceTimingRow[] = [];

  let nextChunkId = 0;
  let hasDispatchedFirstSentence = false;
  let engineMode: QueueVoiceEngineMode = 'undecided';
  let streamEnded = false;
  let stopped = false;
  let drainPromise: Promise<void> | null = null;
  let startedNotified = false;
  let firstAudioReadyNotified = false;
  let doneNotified = false;
  let prevClipEndPerfMs = 0;
  let nextCtxScheduleSec = 0;
  let sentenceCounter = 0;

  // Bounded 4-worker concurrency pool for parallel edge-tts generation
  let activeWorkers = 0;
  const workerWaiters: Array<() => void> = [];

  const acquireSlot = async (): Promise<boolean> => {
    if (!isCurrent()) return false;
    if (activeWorkers < MAX_TTS_CONCURRENCY) {
      activeWorkers += 1;
      return true;
    }
    await new Promise<void>((res) => workerWaiters.push(res));
    if (!isCurrent()) return false;
    activeWorkers += 1;
    return true;
  };

  const releaseSlot = () => {
    activeWorkers = Math.max(0, activeWorkers - 1);
    const next = workerWaiters.shift();
    if (next) next();
  };

  const isCurrent = () => !stopped && !abortCtrl.signal.aborted && requestId === activeRequestId;
  const isBrowserFallback = () => engineMode === 'browser-fallback';

  const synthesizeChunk = (chunk: ChunkEntry<TMeta>): Promise<SynthesizedChunkResult> => {
    if (chunk.synthPromise) return chunk.synthPromise;

    chunk.synthPromise = (async () => {
      if (isBrowserFallback() || !isCurrent()) {
        return {
          blob: null,
          buffer: null,
          envelope: null,
          ttsSynthMs: 0,
          readyAtPerfMs: performance.now(),
        };
      }

      const gotSlot = await acquireSlot();
      if (!gotSlot || !isCurrent() || isBrowserFallback()) {
        if (gotSlot) releaseSlot();
        return {
          blob: null,
          buffer: null,
          envelope: null,
          ttsSynthMs: 0,
          readyAtPerfMs: performance.now(),
        };
      }

      const t0 = performance.now();
      let blob: Blob | null = null;
      try {
        blob = await fetchEdgeTtsWithRetry(
          chunk.combinedSpoken,
          language,
          chosenVoice,
          abortCtrl.signal
        );
      } finally {
        releaseSlot();
      }
      const ttsSynthMs = Math.round(performance.now() - t0);

      let buffer: AudioBuffer | null = null;
      let envelope: number[] | null = null;
      if (blob && isCurrent()) {
        const decoded = await decodeBlobWithEnvelope(blob);
        buffer = decoded.buffer;
        envelope = decoded.envelope;
      }

      return {
        blob,
        buffer,
        envelope,
        ttsSynthMs,
        readyAtPerfMs: performance.now(),
      };
    })();

    return chunk.synthPromise;
  };

  const preloadNextDualAudio = (
    chunk: ChunkEntry<TMeta> | undefined,
    synth: SynthesizedChunkResult,
    standby: HTMLAudioElement | null | undefined
  ) => {
    if (!chunk || !synth.blob || synth.buffer || !standby || chunk.preloadedEl) return;
    const url = URL.createObjectURL(synth.blob);
    chunk.preloadedUrl = url;
    chunk.preloadedEl = standby;
    standby.src = url;
    try {
      standby.load();
    } catch {
      // ignore preload error
    }
  };

  const flushSubBufferToChunk = () => {
    if (pendingSubBuffer.length === 0) return;
    const batch = pendingSubBuffer.splice(0, pendingSubBuffer.length);
    const totalChars = Math.max(
      1,
      batch.reduce((acc, s) => acc + s.spokenSentence.length, 0)
    );
    let cursor = 0;
    const subSentences: Array<SubSentenceEntry<TMeta>> = batch.map((s) => {
      const weight = s.spokenSentence.length / totalChars;
      const startFrac = cursor;
      cursor = Math.min(1, cursor + weight);
      return {
        displaySentence: s.displaySentence,
        spokenSentence: s.spokenSentence,
        meta: s.meta,
        geminiProducedMs: s.geminiProducedMs,
        startFrac,
        endFrac: cursor,
      };
    });
    if (subSentences.length > 0) {
      subSentences[subSentences.length - 1].endFrac = 1;
    }

    const chunk: ChunkEntry<TMeta> = {
      chunkIndex: nextChunkId++,
      tag: batch[0].meta?.tag,
      subSentences,
      combinedSpoken: batch.map((s) => s.spokenSentence).join(' '),
      enqueuedAtPerfMs: performance.now(),
    };
    chunks.push(chunk);
    // Start edge-tts synthesis IMMEDIATELY for all chunks via bounded 4-worker parallel pool
    void synthesizeChunk(chunk);
  };

  const notifyAllDone = () => {
    if (doneNotified || requestId !== activeRequestId) return;
    doneNotified = true;
    callbacks.onAmplitude?.(0, false);
    if (activeStopFn === abortQueue) activeStopFn = null;

    if (timingRows.length > 0) {
      const nonFirstGaps = timingRows.slice(1).map((r) => r.gapBeforePlayMs);
      const avgGapMs =
        nonFirstGaps.length > 0
          ? Math.round(nonFirstGaps.reduce((a, b) => a + b, 0) / nonFirstGaps.length)
          : 0;
      const maxGapMs = nonFirstGaps.length > 0 ? Math.max(...nonFirstGaps) : 0;
      const slowestSynth = Math.max(...timingRows.map((r) => r.ttsSynthMs));
      console.info(
        `[Jarvis Chunked Audio Summary] sentencesSpoken=${timingRows.length} | avgGapMs=${avgGapMs}ms | maxGapMs=${maxGapMs}ms | maxTtsSynthMs=${slowestSynth}ms`
      );
      if (typeof console.table === 'function') {
        console.table(timingRows);
      }
    }

    callbacks.onAllDone?.(timingRows);
  };

  const abortQueue = () => {
    if (stopped) return;
    stopped = true;
    abortCtrl.abort();
    pendingSubBuffer.length = 0;
    for (const c of chunks) {
      if (c.preloadedUrl) {
        URL.revokeObjectURL(c.preloadedUrl);
        c.preloadedUrl = undefined;
      }
    }
    chunks.length = 0;
    while (workerWaiters.length > 0) {
      const w = workerWaiters.shift();
      w?.();
    }
    if (requestId === activeRequestId) {
      clearDualAudioElements();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (activeStopFn === abortQueue) activeStopFn = null;
    }
    callbacks.onAmplitude?.(0, false);
  };

  activeStopFn = abortQueue;

  const startDrainIfIdle = () => {
    if (drainPromise || !isCurrent()) return;

    drainPromise = (async () => {
      const ctx = getAudioContext();
      if (ctx && ctx.state === 'suspended') {
        try {
          await ctx.resume();
        } catch {
          // fallback cleanly if gesture-blocked
        }
      }

      while (isCurrent() && chunks.length > 0) {
        const chunk = chunks.shift()!;
        const synth = await synthesizeChunk(chunk);
        if (!isCurrent()) break;

        if (engineMode === 'undecided') {
          engineMode = synth.blob ? 'edge-tts' : 'browser-fallback';
        }
        if (!firstAudioReadyNotified) {
          firstAudioReadyNotified = true;
          callbacks.onFirstAudioReady?.(chunk.subSentences[0]?.displaySentence ?? '');
        }

        // Preload strictly the immediate next chunk onto the inactive standby Audio element
        const [elA0, elB0] = getDualAudioElements();
        const currentWillUse = chunk.preloadedEl ?? (activePingPong === 0 ? elA0 : elB0);
        const standbyForNext = currentWillUse === elA0 ? elB0 : elA0;
        const immediateNextChunk = chunks[0];
        if (immediateNextChunk?.synthPromise && standbyForNext && standbyForNext !== currentWillUse) {
          void immediateNextChunk.synthPromise.then((nextSynth) => {
            if (isCurrent() && chunks[0] === immediateNextChunk) {
              preloadNextDualAudio(immediateNextChunk, nextSynth, standbyForNext);
            }
          });
        }

        if (engineMode === 'edge-tts') {
          if (!synth.blob) {
            // Skip failed later chunk rather than switching voices mid-answer
            continue;
          }
          if (!startedNotified) {
            startedNotified = true;
            callbacks.onStart?.();
          }

          let actualStartPerf = 0;
          let actualEndPerf = 0;

          if (ctx && ctx.state === 'running' && synth.buffer) {
            const schedSec =
              nextCtxScheduleSec > ctx.currentTime
                ? nextCtxScheduleSec
                : ctx.currentTime + 0.005;
            const res = await playDecodedBufferGapless(
              ctx,
              synth.buffer,
              synth.envelope,
              chunk,
              schedSec,
              requestId,
              abortCtrl.signal,
              callbacks,
              (st, en) => {
                actualStartPerf = st;
                actualEndPerf = en;
              }
            );
            nextCtxScheduleSec = res.endCtxSec;
          } else {
            const [elA, elB] = getDualAudioElements();
            const targetEl = chunk.preloadedEl ?? (activePingPong === 0 ? elA : elB);
            if (targetEl) {
              activePingPong = targetEl === elA ? 1 : 0;
              await playBlobWithDualAudio(
                synth.blob,
                synth.envelope,
                chunk,
                targetEl,
                chunk.preloadedUrl,
                requestId,
                abortCtrl.signal,
                callbacks,
                (st, en) => {
                  actualStartPerf = st;
                  actualEndPerf = en;
                }
              );
            }
          }

          if (!isCurrent()) break;

          const chunkPlayStart = actualStartPerf || performance.now();
          const chunkPlayEnd = actualEndPerf || performance.now();
          const gapMs =
            prevClipEndPerfMs > 0 ? Math.max(0, Math.round(chunkPlayStart - prevClipEndPerfMs)) : 0;
          const queueWaitMs = Math.max(0, Math.round(chunkPlayStart - synth.readyAtPerfMs));
          const totalDurMs = Math.max(0, Math.round(chunkPlayEnd - chunkPlayStart));
          prevClipEndPerfMs = chunkPlayEnd;

          chunk.subSentences.forEach((sub, idx) => {
            sentenceCounter += 1;
            const span = Math.max(0.05, sub.endFrac - sub.startFrac);
            timingRows.push({
              sentence: sentenceCounter,
              chunk: chunk.chunkIndex,
              tag: sub.meta?.tag ?? chunk.tag ?? '-',
              geminiReadyMs: Math.round(sub.geminiProducedMs ?? chunk.enqueuedAtPerfMs - originPerfMs),
              ttsSynthMs: idx === 0 ? synth.ttsSynthMs : 0,
              queueWaitMs: idx === 0 ? queueWaitMs : 0,
              gapBeforePlayMs: idx === 0 ? gapMs : 0,
              durationMs: Math.round(totalDurMs * span),
              text: sub.displaySentence.slice(0, 60),
            });
          });
        } else {
          // Whole-answer locked browser fallback decided before sentence 1 started
          if (!startedNotified) {
            startedNotified = true;
            callbacks.onStart?.();
          }
          for (const sub of chunk.subSentences) {
            if (!isCurrent()) break;
            const subStart = performance.now();
            const gapMs = prevClipEndPerfMs > 0 ? Math.max(0, Math.round(subStart - prevClipEndPerfMs)) : 0;
            callbacks.onSentenceStart?.(sub.displaySentence, sub.meta);
            callbacks.onWordProgress?.(0);
            await speakSentenceWithLockedBrowserVoice(
              sub.spokenSentence,
              language,
              lockedBrowserVoice,
              requestId,
              abortCtrl.signal,
              callbacks.onWordProgress,
              callbacks.onAmplitude
            );
            if (!isCurrent()) break;
            callbacks.onSentenceEnd?.();
            const subEnd = performance.now();
            prevClipEndPerfMs = subEnd;
            sentenceCounter += 1;
            timingRows.push({
              sentence: sentenceCounter,
              chunk: chunk.chunkIndex,
              tag: sub.meta?.tag ?? chunk.tag ?? '-',
              geminiReadyMs: Math.round(sub.geminiProducedMs ?? chunk.enqueuedAtPerfMs - originPerfMs),
              ttsSynthMs: 0,
              queueWaitMs: 0,
              gapBeforePlayMs: gapMs,
              durationMs: Math.round(subEnd - subStart),
              text: sub.displaySentence.slice(0, 60),
            });
          }
        }
      }

      drainPromise = null;
      if (isCurrent()) {
        callbacks.onAmplitude?.(0, false);
        if (chunks.length > 0) {
          startDrainIfIdle();
        } else if (streamEnded) {
          notifyAllDone();
        }
      }
    })();
  };

  return {
    requestId,
    enqueueSentence: (displayText: string, meta?: TMeta) => {
      if (!isCurrent()) return;
      const cleanDisplay = stripMarkdownAndSymbols(displayText);
      const displayParts = splitIntoSentences(cleanDisplay);
      if (displayParts.length === 0) return;

      const geminiMs = meta?.geminiProducedMs ?? Math.round(performance.now() - originPerfMs);

      displayParts.forEach((disp, idx) => {
        const spoken = prepareTextForSpeech(disp, language);
        const itemMeta = idx === 0 ? meta : meta ? { ...meta } : undefined;

        // 1. Short first sentence (<12w) OR filler/followup flushes immediately as its own single clip
        if (!hasDispatchedFirstSentence || meta?.isFollowup || meta?.isFiller) {
          hasDispatchedFirstSentence = true;
          flushSubBufferToChunk();
          pendingSubBuffer.push({
            displaySentence: disp,
            spokenSentence: spoken,
            meta: itemMeta,
            geminiProducedMs: geminiMs,
          });
          flushSubBufferToChunk();
          return;
        }

        // 2. If section tag changed (e.g., PACIFIC -> ANALYSIS), flush previous section group first
        const prevTag = pendingSubBuffer[pendingSubBuffer.length - 1]?.meta?.tag;
        if (pendingSubBuffer.length > 0 && prevTag && itemMeta?.tag && prevTag !== itemMeta.tag) {
          flushSubBufferToChunk();
        }

        pendingSubBuffer.push({
          displaySentence: disp,
          spokenSentence: spoken,
          meta: itemMeta,
          geminiProducedMs: geminiMs,
        });

        // 3. Group remaining sentences into chunks of 2 to 3 sentences per edge-tts call
        if (pendingSubBuffer.length >= TARGET_CHUNK_SENTENCES) {
          flushSubBufferToChunk();
        }
      });

      startDrainIfIdle();
    },
    markStreamDone: () => {
      if (!isCurrent()) return;
      streamEnded = true;
      flushSubBufferToChunk();
      startDrainIfIdle();
      if (!drainPromise && chunks.length === 0) {
        notifyAllDone();
      }
    },
    abort: abortQueue,
  };
}

export function speakWithWebSpeech(
  text: string,
  language: LanguageCode,
  onStart?: () => void,
  onEnd?: () => void,
  onBoundary?: () => void,
  voiceProfile: VoiceProfileChoice = 'primary',
  onWordProgress?: (ratio: number) => void,
  onAmplitude?: (amp: number, active: boolean) => void
): () => void {
  const handle = createStreamingSpeechQueue(language, voiceProfile, {
    onStart,
    onWordProgress,
    onAmplitude: (amp, active) => {
      onAmplitude?.(amp, active);
      if (active && amp > 0.25) onBoundary?.();
    },
    onAllDone: () => onEnd?.(),
  });
  handle.enqueueSentence(text);
  handle.markStreamDone();
  return handle.abort;
}

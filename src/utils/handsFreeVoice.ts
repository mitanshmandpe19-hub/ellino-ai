import type { LanguageCode } from '../types/climate';
import { LANGUAGE_LABELS } from './i18n';
import { isEchoOfJarvisSpeech } from './speechNormalize';

export type HandsFreeStatus =
  | 'off'
  | 'listening'
  | 'paused_speaking'
  | 'paused_manual'
  | 'processing'
  | 'blocked'
  | 'unsupported';

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

export interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

export function getBrowserSpeechRecognition(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export const MIC_FALLBACK_MESSAGES: Record<LanguageCode, { blocked: string; unsupported: string }> = {
  en: {
    blocked:
      'Microphone access was blocked by the browser. Use Google Chrome or Microsoft Edge, allow mic permission in the address bar, or type / use the Chat mic button.',
    unsupported:
      'Continuous Web Speech API is not supported in this browser. Please use Google Chrome or Microsoft Edge for hands-free voice, or type in Chat.',
  },
  hi: {
    blocked:
      'ब्राउज़र ने माइक्रोफ़ोन की अनुमति रोक दी है। हैंड्स-फ़्री बोलने के लिए Chrome या Edge में माइक अनुमति दें, या नीचे चैट बॉक्स में टाइप करें।',
    unsupported:
      'इस ब्राउज़र में वेब स्पीच माइक्रोफ़ोन उपलब्ध नहीं है। कृपया Google Chrome या Microsoft Edge उपयोग करें, या चैट में टाइप करें।',
  },
  mr: {
    blocked:
      'ब्राउझरने मायक्रोफोन परवानगी नाकारली आहे. हँड्स-फ्री बोलण्यासाठी Chrome किंवा Edge मध्ये माइक परवानगी द्या, किंवा चॅटमध्ये टाइप करा.',
    unsupported:
      'या ब्राउझरमध्ये वेब स्पीच मायक्रोफोन उपलब्ध नाही. कृपया Google Chrome किंवा Microsoft Edge वापरा, किंवा चॅटमध्ये टाइप करा.',
  },
};

export interface HandsFreeControllerCallbacks {
  onStatusChange: (status: HandsFreeStatus, errorMessage?: string) => void;
  onTranscriptUpdate: (liveText: string) => void;
  onFinalUtterance: (utterance: string, recognitionMs?: number) => void;
}

const SILENCE_SEND_MS = 700;
const POST_SPEECH_SETTLE_MS = 320;

// Module-level guard ensuring strictly ONE SpeechRecognition controller is active globally
let activeGlobalController: HandsFreeVoiceController | null = null;

/**
 * Hands-free continuous speech recognition controller:
 * - Keeps ONE SpeechRecognition instance alive per session
 * - Requests microphone once via getUserMedia
 * - Rejects echoes matching Jarvis's own last speech
 * - Auto-submits after ~1.2s silence without duplicate triggers
 * - Pauses cleanly during TTS & manual Chat typing/dictation
 */
export class HandsFreeVoiceController {
  private language: LanguageCode;
  private callbacks: HandsFreeControllerCallbacks;
  private recognition: BrowserSpeechRecognition | null = null;
  private active = false;
  private running = false;
  private pausedForSpeech = false;
  private pausedForManual = false;
  private micPermissionGranted = false;
  private blockedOrUnsupported = false;
  private pendingTranscript = '';
  private committedChunk = '';
  private recentJarvisTexts: string[] = [
    'Do you want to know anything else?',
    'क्या आप कुछ और जानना चाहेंगे?',
    'तुम्हाला आणखी काही जाणून घ्यायचे आहे का?',
  ];
  private lastSubmittedUtterance = '';
  private lastSubmittedAt = 0;
  private speechStartedAt = 0;
  private silenceTimer: number | null = null;
  private restartTimer: number | null = null;

  constructor(language: LanguageCode, callbacks: HandsFreeControllerCallbacks) {
    this.language = language;
    this.callbacks = callbacks;
  }

  rememberJarvisSpeech(text: string): void {
    const trimmed = text.trim();
    if (!trimmed) return;
    this.recentJarvisTexts = [trimmed, ...this.recentJarvisTexts.slice(0, 5)];
  }

  setLanguage(language: LanguageCode): void {
    if (this.language === language) return;
    this.language = language;
    if (this.recognition) {
      this.recognition.lang = LANGUAGE_LABELS[language].speechLang;
    }
    if (this.active && !this.isPaused() && !this.blockedOrUnsupported) {
      this.stopSingleInstance();
      this.restartSoon(150);
    }
  }

  private isPaused(): boolean {
    return this.pausedForSpeech || this.pausedForManual;
  }

  async start(): Promise<boolean> {
    if (activeGlobalController && activeGlobalController !== this) {
      activeGlobalController.stop();
    }

    const Ctor = getBrowserSpeechRecognition();
    if (!Ctor) {
      this.active = false;
      this.blockedOrUnsupported = true;
      this.callbacks.onStatusChange('unsupported', MIC_FALLBACK_MESSAGES[this.language].unsupported);
      return false;
    }

    if (!this.micPermissionGranted && typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
        });
        stream.getTracks().forEach((track) => track.stop());
        this.micPermissionGranted = true;
      } catch {
        this.active = false;
        this.blockedOrUnsupported = true;
        this.callbacks.onStatusChange('blocked', MIC_FALLBACK_MESSAGES[this.language].blocked);
        return false;
      }
    }

    activeGlobalController = this;
    this.active = true;
    this.pausedForSpeech = false;
    this.pausedForManual = false;
    this.blockedOrUnsupported = false;
    this.pendingTranscript = '';
    this.committedChunk = '';

    this.ensureSingleRecognitionInstance(Ctor);
    this.callbacks.onStatusChange('listening');
    this.startSingleInstance();
    return true;
  }

  stop(): void {
    if (activeGlobalController === this) {
      activeGlobalController = null;
    }
    this.active = false;
    this.pausedForSpeech = false;
    this.pausedForManual = false;
    this.clearTimers();
    this.stopSingleInstance();
    this.pendingTranscript = '';
    this.committedChunk = '';
    this.callbacks.onTranscriptUpdate('');
    this.callbacks.onStatusChange('off');
  }

  pauseForJarvisSpeaking(): void {
    if (!this.active) return;
    this.pausedForSpeech = true;
    this.clearTimers();
    this.stopSingleInstance();
    this.pendingTranscript = '';
    this.committedChunk = '';
    this.callbacks.onTranscriptUpdate('');
    this.callbacks.onStatusChange('paused_speaking');
  }

  resumeAfterJarvisSpeaking(): void {
    if (!this.active || this.blockedOrUnsupported) return;
    this.pausedForSpeech = false;
    if (this.pausedForManual) {
      this.callbacks.onStatusChange('paused_manual');
      return;
    }
    this.pendingTranscript = '';
    this.committedChunk = '';
    this.callbacks.onTranscriptUpdate('');
    this.callbacks.onStatusChange('listening');
    // Settle buffer prevents catching speaker tail echo
    this.restartSoon(POST_SPEECH_SETTLE_MS);
  }

  pauseForManualInput(): void {
    if (!this.active) return;
    this.pausedForManual = true;
    this.clearTimers();
    this.stopSingleInstance();
    this.pendingTranscript = '';
    this.committedChunk = '';
    this.callbacks.onTranscriptUpdate('');
    this.callbacks.onStatusChange('paused_manual');
  }

  resumeAfterManualInput(): void {
    if (!this.active || this.blockedOrUnsupported) return;
    this.pausedForManual = false;
    if (this.pausedForSpeech) {
      this.callbacks.onStatusChange('paused_speaking');
      return;
    }
    this.pendingTranscript = '';
    this.committedChunk = '';
    this.callbacks.onStatusChange('listening');
    this.restartSoon(220);
  }

  markProcessing(): void {
    if (!this.active) return;
    this.pausedForSpeech = true;
    this.clearTimers();
    this.stopSingleInstance();
    this.callbacks.onStatusChange('processing');
  }

  dispose(): void {
    this.stop();
    this.recognition = null;
  }

  private clearTimers(): void {
    if (this.silenceTimer !== null) {
      window.clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
    if (this.restartTimer !== null) {
      window.clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
  }

  private stopSingleInstance(): void {
    this.running = false;
    if (!this.recognition) return;
    try {
      this.recognition.abort();
    } catch {
      try {
        this.recognition.stop();
      } catch {
        // ignore stop errors when already stopped
      }
    }
  }

  private commitCurrentSpeech(): void {
    this.clearTimers();
    const text = (this.committedChunk || this.pendingTranscript).trim();
    this.committedChunk = '';
    this.pendingTranscript = '';
    if (!text) return;

    // Anti-echo check: ignore recognised phrases matching Jarvis's own last speech
    if (isEchoOfJarvisSpeech(text, this.recentJarvisTexts)) {
      this.callbacks.onTranscriptUpdate('');
      if (this.active && !this.isPaused()) {
        this.restartSoon(200);
      }
      return;
    }

    // Debounce identical rapid recognised sentence arriving twice within ~2 seconds
    const now = Date.now();
    if (text === this.lastSubmittedUtterance && now - this.lastSubmittedAt < 2000) {
      this.callbacks.onTranscriptUpdate('');
      return;
    }
    this.lastSubmittedUtterance = text;
    this.lastSubmittedAt = now;
    const recognitionMs = this.speechStartedAt > 0 ? Math.max(0, Math.round(now - this.speechStartedAt)) : 0;
    this.speechStartedAt = 0;

    console.info(`[Jarvis Timing] recognition=${recognitionMs}ms text="${text}"`);
    this.callbacks.onTranscriptUpdate(text);
    this.markProcessing();
    this.callbacks.onFinalUtterance(text, recognitionMs);
  }

  private restartSoon(delayMs = 220): void {
    if (this.restartTimer !== null) window.clearTimeout(this.restartTimer);
    this.restartTimer = window.setTimeout(() => {
      if (!this.active || this.isPaused() || this.blockedOrUnsupported) return;
      this.startSingleInstance();
    }, delayMs);
  }

  private startSingleInstance(): void {
    if (!this.recognition || this.running || !this.active || this.isPaused() || this.blockedOrUnsupported) {
      return;
    }
    this.recognition.lang = LANGUAGE_LABELS[this.language].speechLang;
    this.recognition.continuous = true;
    this.recognition.interimResults = true;
    try {
      this.running = true;
      this.recognition.start();
    } catch {
      this.running = false;
      this.restartSoon(320);
    }
  }

  private ensureSingleRecognitionInstance(Ctor: SpeechRecognitionCtor): void {
    if (this.recognition) return;
    const rec = new Ctor();
    rec.lang = LANGUAGE_LABELS[this.language].speechLang;
    rec.continuous = true;
    rec.interimResults = true;

    rec.onresult = (event) => {
      if (!this.active || this.isPaused()) return;
      let finalPiece = '';
      let interimPiece = '';

      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        const transcript = res[0]?.transcript ?? '';
        if (res.isFinal) {
          finalPiece += ` ${transcript}`;
        } else {
          interimPiece += ` ${transcript}`;
        }
      }

      if (finalPiece.trim()) {
        this.committedChunk = `${this.committedChunk} ${finalPiece}`.trim();
      }
      const display = `${this.committedChunk} ${interimPiece}`.trim();

      if (display && isEchoOfJarvisSpeech(display, this.recentJarvisTexts)) {
        this.pendingTranscript = '';
        this.committedChunk = '';
        this.callbacks.onTranscriptUpdate('');
        return;
      }

      if (!display) return;
      if (this.speechStartedAt === 0) {
        this.speechStartedAt = Date.now();
      }
      this.pendingTranscript = display;
      this.callbacks.onTranscriptUpdate(display);

      if (this.silenceTimer !== null) window.clearTimeout(this.silenceTimer);

      // Send IMMEDIATELY when the recogniser marks a result final (and no interim speech remains)
      if (finalPiece.trim() && !interimPiece.trim()) {
        this.commitCurrentSpeech();
        return;
      }

      this.silenceTimer = window.setTimeout(() => {
        this.commitCurrentSpeech();
      }, SILENCE_SEND_MS);
    };

    rec.onerror = (event) => {
      this.running = false;
      const code = event.error;
      if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture') {
        this.active = false;
        this.blockedOrUnsupported = true;
        this.clearTimers();
        this.stopSingleInstance();
        this.callbacks.onStatusChange('blocked', MIC_FALLBACK_MESSAGES[this.language].blocked);
        return;
      }
      if (this.active && !this.isPaused() && !this.blockedOrUnsupported) {
        this.restartSoon(350);
      }
    };

    rec.onend = () => {
      this.running = false;
      if (this.pendingTranscript.trim() && this.active && !this.isPaused()) {
        this.commitCurrentSpeech();
        return;
      }
      if (this.active && !this.isPaused() && !this.blockedOrUnsupported) {
        this.restartSoon(220);
      }
    };

    this.recognition = rec;
  }
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  AudioLines,
  Award,
  BarChart3,
  Building2,
  CalendarDays,
  CloudRain,
  Database,
  FileText,
  Globe,
  Hand,
  LayoutDashboard,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  MessageSquare,
  Mic,
  Radio,
  Repeat,
  Sprout,
  Users,
  Volume2,
  Waves,
  Workflow,
} from 'lucide-react';
import indianStatesJson from './data/indianStates.json';
import maharashtraDistrictsJson from './data/maharashtraDistricts.json';
import ensoData from './data/ensoNino34.json';
import agriPlanning from './data/agriPlanning.json';
import type { LanguageCode, MapLayerKey, PageId, RegionMetrics, SectionId } from './types/climate';
import { LANGUAGE_LABELS, PAGE_TITLES } from './utils/i18n';
import { detectMessageLanguage } from './utils/languageDetect';
import {
  detectLocationFromQuestion,
  detectLocalNavigationIntent,
  detectSmallTalkIntent,
  isFullDetailQuestion,
} from './utils/locationDetect';
import {
  askJarvisStream,
  inferClientTargets,
  type StreamSentenceEvent,
} from './utils/jarvisClient';
import {
  createStreamingSpeechQueue,
  prewarmCommonSpeechAudio,
  speakWithWebSpeech,
  stopAllJarvisAudio,
  VOICE_PROFILES,
  type ChunkMetaWithGroup,
  type StreamingSpeechQueueHandle,
  type VoiceProfileChoice,
} from './utils/speech';
import {
  HandsFreeVoiceController,
  type HandsFreeStatus,
} from './utils/handsFreeVoice';
import { OverviewGrid } from './components/OverviewGrid';
import { EnsoDashboard } from './components/EnsoDashboard';
import { StateRankingSection } from './components/StateRankingSection';
import { AgriMapSection } from './components/AgriMapSection';
import { MaharashtraDetailPage } from './components/MaharashtraDetailPage';
import { LeadTimePlanner } from './components/LeadTimePlanner';
import { CropSwitchSimulator } from './components/CropSwitchSimulator';
import { CombinedSummaryCard } from './components/CombinedSummaryCard';
import { GovernmentAdvisoryPanel } from './components/GovernmentAdvisoryPanel';
import { ExpertDiscussionRoom } from './components/ExpertDiscussionRoom';
import {
  DataSourcesPage,
  ModelValidationPage,
  PipelinePage,
  WhatsAppBotPreview,
} from './components/ScienceAndSourcesPages';
import { JarvisChatPanel, type ChatBubbleItem } from './components/JarvisChatPanel';
import {
  JarvisOverlay,
  type JarvisDirective,
  type JarvisKaraokeState,
} from './components/JarvisOverlay';
import type { TalkGestureMode } from './utils/jarvisAnimations';

const ALL_STATES = indianStatesJson as RegionMetrics[];
const MH_DISTRICTS = maharashtraDistrictsJson as RegionMetrics[];

interface NavItem {
  id: PageId;
  shortLabel: string;
  icon: typeof LayoutDashboard;
}

const SIDEBAR_ITEMS: NavItem[] = [
  { id: 'overview', shortLabel: 'Overview', icon: LayoutDashboard },
  { id: 'enso', shortLabel: 'Pacific El Niño', icon: Waves },
  { id: 'rainfall-temp', shortLabel: 'Rain & Temp', icon: CloudRain },
  { id: 'india-map', shortLabel: 'Drought Map', icon: MapIcon },
  { id: 'maharashtra', shortLabel: 'Maharashtra', icon: MapPin },
  { id: 'planner', shortLabel: 'Lead-Time Plan', icon: CalendarDays },
  { id: 'simulator', shortLabel: 'Crop Switch', icon: Repeat },
  { id: 'ranking', shortLabel: 'State Ranking', icon: BarChart3 },
  { id: 'advisory', shortLabel: 'Govt Advisory', icon: Building2 },
  { id: 'expert-room', shortLabel: 'Expert Room', icon: Users },
  { id: 'summary', shortLabel: 'Farmer Summary', icon: FileText },
  { id: 'pipeline', shortLabel: 'How It Works', icon: Workflow },
  { id: 'validation', shortLabel: 'Validation', icon: Award },
  { id: 'whatsapp', shortLabel: 'Alert Bot', icon: MessageSquare },
  { id: 'sources', shortLabel: 'Data Sources', icon: Database },
];

export function App() {
  const [activeTab, setActiveTab] = useState<PageId>('overview');
  const [activeMapLayer, setActiveMapLayer] = useState<MapLayerKey>('combinedRisk');
  const [chatOpen, setChatOpen] = useState(false); // Hidden by default
  const [language, setLanguage] = useState<LanguageCode>('en');
  const [selectedStateId, setSelectedStateId] = useState<string>('MH');
  const [selectedDistrictId, setSelectedDistrictId] = useState<string>('NAGPUR');
  const [highlightedSection, setHighlightedSection] = useState<SectionId | null>(null);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(true);
  const [voiceProfile, setVoiceProfile] = useState<VoiceProfileChoice>('primary');
  const [handsFreeEnabled, setHandsFreeEnabled] = useState<boolean>(false);
  const [handsFreeStatus, setHandsFreeStatus] = useState<HandsFreeStatus>('off');
  const [liveTranscript, setLiveTranscript] = useState<string>('');
  const [micFallbackMessage, setMicFallbackMessage] = useState<string>('');
  const [isJarvisSpeaking, setIsJarvisSpeaking] = useState<boolean>(false);
  const [externalAudioLevel, setExternalAudioLevel] = useState<{ amp: number; active: boolean }>({
    amp: 0,
    active: false,
  });
  const [externalNodTrigger, setExternalNodTrigger] = useState<number>(0);
  const [externalGestureMode, setExternalGestureMode] = useState<TalkGestureMode>('emphasize');
  const [karaokeState, setKaraokeState] = useState<JarvisKaraokeState | null>(null);
  const [externalFollowupPrompt, setExternalFollowupPrompt] = useState<{
    id: number;
    text: string;
    language: LanguageCode;
  } | null>(null);
  const [wakeTrigger, setWakeTrigger] = useState<number>(0);
  const [interruptTrigger, setInterruptTrigger] = useState<number>(0);
  const [resetExplainTrigger, setResetExplainTrigger] = useState<number>(0);
  const [isAsking, setIsAsking] = useState<boolean>(false);
  const [directive, setDirective] = useState<JarvisDirective | null>(null);
  const [backendStatus, setBackendStatus] = useState<'checking' | 'gemini' | 'fallback'>('checking');
  const [backendMessage, setBackendMessage] = useState<string>('');
  const [chatMessages, setChatMessages] = useState<ChatBubbleItem[]>([
    {
      id: 'init-1',
      sender: 'jarvis',
      text: 'Namaste! Ask me anything in English, हिन्दी, Hinglish, or मराठी — I will open the exact chart or map layer and explain it aloud.',
      confidenceNote: 'about 70% chance of below-normal rain in Nagpur, medium confidence',
      provider: 'Jarvis Ready',
      timestamp: 'Now',
    },
  ]);

  const stopSpeechRef = useRef<(() => void) | null>(null);
  const activeStreamAbortRef = useRef<AbortController | null>(null);
  const activeQueueRef = useRef<
    StreamingSpeechQueueHandle<StreamSentenceEvent & ChunkMetaWithGroup> | null
  >(null);
  const activePipelineIdRef = useRef<number>(0);
  const directiveIdRef = useRef<number>(1);
  const followupIdRef = useRef<number>(1);
  const handsFreeCtrlRef = useRef<HandsFreeVoiceController | null>(null);
  const handleAskRef = useRef<(q: string, recognitionMs?: number) => void>(() => { });
  const dashboardContainerRef = useRef<HTMLDivElement | null>(null);
  const inFlightAskRef = useRef<boolean>(false);
  const lastAskRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });

  useEffect(() => {
    document.documentElement.lang = language;
    handsFreeCtrlRef.current?.setLanguage(language);
    prewarmCommonSpeechAudio(language, voiceProfile);
  }, [language, voiceProfile]);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { geminiConfigured?: boolean; message?: string } | null) => {
        if (d?.geminiConfigured) {
          setBackendStatus('gemini');
          setBackendMessage(d.message ?? 'GEMINI_API_KEY loaded.');
        } else {
          setBackendStatus('fallback');
          setBackendMessage(
            d?.message ?? 'GEMINI_API_KEY missing in .env — Jarvis using pre-written Nagpur answers.'
          );
        }
      })
      .catch(() => {
        setBackendStatus('fallback');
        setBackendMessage('Using pre-written Nagpur fallback answers.');
      });
  }, []);

  const selectedState = useMemo(
    () => ALL_STATES.find((s) => s.id === selectedStateId) ?? ALL_STATES[0],
    [selectedStateId]
  );

  const selectedDistrict = useMemo(
    () => MH_DISTRICTS.find((d) => d.id === selectedDistrictId) ?? MH_DISTRICTS[0],
    [selectedDistrictId]
  );

  const activeRegion: RegionMetrics =
    selectedStateId === 'MH' ? selectedDistrict : selectedState;

  const topImpactedStates = useMemo(
    () =>
      [...ALL_STATES]
        .sort((a, b) => b.combinedRiskScore - a.combinedRiskScore)
        .slice(0, 3)
        .map((s) => ({
          name: s.name,
          rainfallDeparturePct: s.rainfallDeparturePct,
          tempAnomalyC: s.tempAnomalyC,
        })),
    []
  );

  const handleSpeakText = useCallback(
    (
      text: string,
      langOverride?: LanguageCode,
      onDone?: () => void,
      onBoundary?: () => void,
      onWordProgress?: (ratio: number) => void,
      onAmplitude?: (amp: number, active: boolean) => void
    ) => {
      stopSpeechRef.current?.();
      const speechLang = langOverride ?? language;
      handsFreeCtrlRef.current?.rememberJarvisSpeech(text);
      if (!voiceEnabled) {
        onDone?.();
        return;
      }
      stopSpeechRef.current = speakWithWebSpeech(
        text,
        speechLang,
        undefined,
        () => {
          setExternalAudioLevel({ amp: 0, active: false });
          onDone?.();
        },
        onBoundary,
        voiceProfile,
        onWordProgress,
        (amp, active) => {
          setExternalAudioLevel({ amp, active });
          onAmplitude?.(amp, active);
        }
      );
    },
    [language, voiceEnabled, voiceProfile]
  );

  const handleSpeakingChange = useCallback(
    (speaking: boolean) => {
      setIsJarvisSpeaking(speaking);
      if (!handsFreeEnabled) return;
      if (speaking) {
        handsFreeCtrlRef.current?.pauseForJarvisSpeaking();
      } else {
        handsFreeCtrlRef.current?.resumeAfterJarvisSpeaking();
      }
    },
    [handsFreeEnabled]
  );

  const handleVoiceTest = useCallback(
    (profileToTest?: VoiceProfileChoice) => {
      const chosen = profileToTest ?? voiceProfile;
      if (profileToTest) setVoiceProfile(profileToTest);
      setVoiceEnabled(true);
      setWakeTrigger((w) => w + 1);
      const sample: Record<LanguageCode, string> = {
        en: 'Namaste! For Nagpur, there is about 70% chance of below-normal rain, medium confidence. Wait for 75mm rain before sowing, as advised by IMD, ICAR, and KVK.',
        hi: 'नमस्ते! नागपुर में सामान्य से कम बारिश की लगभग 70% संभावना है, मध्यम विश्वास के साथ। IMD, ICAR और KVK की सलाह अनुसार 75mm बारिश के बाद ही बुवाई करें।',
        mr: 'नमस्कार! नागपूरमध्ये सरासरीपेक्षा कमी पावसाची सुमारे 70% शक्यता आहे, मध्यम विश्वास. IMD, ICAR आणि KVK सल्ल्यानुसार 75mm पावसानंतरच पेरणी करा.',
      };
      handleSpeakingChange(true);
      stopSpeechRef.current?.();
      setKaraokeState({ playedSentences: [], activeSentence: '', wordRatio: 0, phase: 'explaining' });
      stopSpeechRef.current = speakWithWebSpeech(
        sample[language],
        language,
        undefined,
        () => {
          setExternalAudioLevel({ amp: 0, active: false });
          setKaraokeState(null);
          handleSpeakingChange(false);
        },
        undefined,
        chosen,
        (ratio) => {
          setKaraokeState({
            playedSentences: [],
            activeSentence: sample[language],
            wordRatio: ratio,
            phase: 'explaining',
          });
        },
        (amp, active) => setExternalAudioLevel({ amp, active })
      );
    },
    [handleSpeakingChange, language, voiceProfile]
  );

  const handleToggleVoice = useCallback(() => {
    setWakeTrigger((w) => w + 1);
    setVoiceEnabled((prev) => {
      if (prev) stopSpeechRef.current?.();
      return !prev;
    });
  }, []);

  const handleInterruptSpeak = useCallback(() => {
    activePipelineIdRef.current += 1;
    activeStreamAbortRef.current?.abort();
    activeStreamAbortRef.current = null;
    activeQueueRef.current?.abort();
    activeQueueRef.current = null;
    stopSpeechRef.current?.();
    stopSpeechRef.current = null;
    stopAllJarvisAudio();
    inFlightAskRef.current = false;
    setIsAsking(false);
    setIsJarvisSpeaking(false);
    setKaraokeState(null);
    setExternalAudioLevel({ amp: 0, active: false });
    setInterruptTrigger((t) => t + 1);
    setWakeTrigger((w) => w + 1);
    if (handsFreeEnabled) {
      handsFreeCtrlRef.current?.resumeAfterJarvisSpeaking();
    }
  }, [handsFreeEnabled]);

  const handleToggleTalkToJarvis = useCallback(async () => {
    setWakeTrigger((w) => w + 1);
    if (handsFreeEnabled) {
      handsFreeCtrlRef.current?.stop();
      setHandsFreeEnabled(false);
      setLiveTranscript('');
      return;
    }

    setMicFallbackMessage('');
    setVoiceEnabled(true);
    if (isJarvisSpeaking) {
      stopSpeechRef.current?.();
      stopSpeechRef.current = null;
      setIsJarvisSpeaking(false);
      setInterruptTrigger((t) => t + 1);
    }
    const ok = (await handsFreeCtrlRef.current?.start()) ?? false;
    setHandsFreeEnabled(ok);
  }, [handsFreeEnabled, isJarvisSpeaking]);

  const handleManualActivityChange = useCallback(
    (active: boolean) => {
      if (!handsFreeEnabled) return;
      if (active) {
        handsFreeCtrlRef.current?.pauseForManualInput();
      } else {
        handsFreeCtrlRef.current?.resumeAfterManualInput();
      }
    },
    [handsFreeEnabled]
  );

  const buildDashboardSnapshot = useCallback(
    (includeRanking = false) => ({
      ...(includeRanking ? { ensoPhase: ensoData.metadata.currentPhase, nino34C: ensoData.metadata.currentNino34C, topImpactedStates } : {}),
      activeRegion: {
        id: activeRegion.id,
        name: activeRegion.name,
        rainfallDeparturePct: activeRegion.rainfallDeparturePct,
        rainfallProbText: activeRegion.rainfallProbText,
        tempAnomalyC: activeRegion.tempAnomalyC,
        soilMoisturePct: activeRegion.soilMoisturePct,
        reservoirStoragePct: activeRegion.reservoirStoragePct,
        combinedRiskLevel: activeRegion.combinedRiskLevel,
      },
    }),
    [activeRegion, topImpactedStates]
  );

  const handleExplainSection = useCallback(
    (section: SectionId, customPrompt?: string) => {
      const fallbacks = agriPlanning.jarvisFallbacks[language];
      let text = customPrompt;

      if (!text) {
        if (section === 'enso') {
          text =
            language === 'hi'
              ? `NOAA निनो 3.4 सूचकांक अभी +${ensoData.metadata.currentNino34C}°C पर है। मानसून शुरुआत तक अल नीनो बने रहने की लगभग 72% संभावना है, मध्यम विश्वास के साथ।`
              : language === 'mr'
                ? `NOAA निनो 3.4 निर्देशांक सध्या +${ensoData.metadata.currentNino34C}°C वर आहे. मान्सून सुरू होईपर्यंत एल निनो टिकून राहण्याची सुमारे 72% शक्यता आहे, मध्यम विश्वासासह.`
                : `NOAA Niño 3.4 is at +${ensoData.metadata.currentNino34C}°C, putting us in El Niño—about 72% chance of persisting through monsoon onset, medium confidence.`;
        } else if (section === 'expert-room') {
          text =
            language === 'hi'
              ? 'वैज्ञानिक चर्चा कक्ष में मानव-स्वीकृत सारांश जारी है: नागपुर में कम बारिश की लगभग 70% संभावना, मध्यम विश्वास।'
              : language === 'mr'
                ? 'शास्त्रज्ञ चर्चा कक्षात मंजूर केलेल्या सारांशानुसार नागपूरमध्ये कमी पावसाची सुमारे 70% शक्यता, मध्यम विश्वास आहे.'
                : 'In the scientist-only Expert Room, reviewers approved a calibrated consensus: about 70% chance of below-normal rain in Nagpur, medium confidence.';
        } else {
          text = fallbacks[section as keyof typeof fallbacks] ?? fallbacks.summary;
        }
      }

      directiveIdRef.current += 1;
      setResetExplainTrigger((r) => r + 1);
      setWakeTrigger((w) => w + 1);
      setDirective({
        id: directiveIdRef.current,
        text,
        targetSection: section,
        pose: 'talking',
        language,
      });
    },
    [language]
  );

  const handleAskQuestion = useCallback(
    async (question: string, recognitionMs = 0) => {
      const cleanedQ = question.trim();
      if (!cleanedQ) return;
      const nowMs = Date.now();
      const turnStartMs = performance.now();
      // Debounce ONLY the same recognised sentence arriving twice within ~2 seconds
      if (
        cleanedQ.toLowerCase() === lastAskRef.current.text &&
        nowMs - lastAskRef.current.at < 2000
      ) {
        return;
      }
      lastAskRef.current = { text: cleanedQ.toLowerCase(), at: nowMs };

      // Strictly one answer pipeline at a time: invalidate & abort any previous stream or audio queue first
      const pipelineId = ++activePipelineIdRef.current;
      inFlightAskRef.current = true;
      setWakeTrigger((w) => w + 1);
      setResetExplainTrigger((r) => r + 1);
      activeStreamAbortRef.current?.abort();
      activeStreamAbortRef.current = null;
      activeQueueRef.current?.abort();
      activeQueueRef.current = null;
      stopSpeechRef.current?.();
      stopSpeechRef.current = null;
      stopAllJarvisAudio();
      setIsJarvisSpeaking(false);
      setHighlightedSection(null);
      setExternalFollowupPrompt(null);
      setExternalAudioLevel({ amp: 0, active: false });
      setExternalNodTrigger(0);
      setKaraokeState(null);
      if (handsFreeEnabled) {
        handsFreeCtrlRef.current?.markProcessing();
      }

      const detectedLang = detectMessageLanguage(cleanedQ, language);
      if (detectedLang !== language) {
        setLanguage(detectedLang);
      }

      const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setChatMessages((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, sender: 'user', text: cleanedQ, timestamp: nowTime },
      ]);

      // Intent check BEFORE any dashboard query: pure greetings and short small-talk
      // reply warmly with NO Nagpur data dump and NO automatic page navigation.
      const smallTalk = detectSmallTalkIntent(cleanedQ, detectedLang);
      if (smallTalk) {
        handsFreeCtrlRef.current?.rememberJarvisSpeech(smallTalk.reply);
        setChatMessages((prev) => [
          ...prev,
          {
            id: `j-${Date.now()}`,
            sender: 'jarvis',
            text: smallTalk.reply,
            provider: 'jarvis-smalltalk',
            timestamp: nowTime,
          },
        ]);
        directiveIdRef.current += 1;
        setDirective({
          id: directiveIdRef.current,
          text: smallTalk.reply,
          targetSection: 'summary',
          pose: 'talking',
          language: detectedLang,
          smallTalk: {
            intent: smallTalk.intent,
            showOptions: smallTalk.showOptions,
            wave: smallTalk.wave,
          },
        });
        inFlightAskRef.current = false;
        setIsAsking(false);
        console.info(
          `[Jarvis Timing] smalltalk intent=${smallTalk.intent} recognition=${recognitionMs}ms localReply=${Math.round(performance.now() - turnStartMs)}ms`
        );
        return;
      }

      // Local navigation intents ("open drought map", "show groundwater layer", etc.):
      // navigate & speak pre-cached short audio instantly with ZERO Gemini call.
      const localNav = detectLocalNavigationIntent(cleanedQ, detectedLang);
      if (localNav) {
        setActiveTab(localNav.page);
        if (localNav.layer) setActiveMapLayer(localNav.layer);
        if (localNav.scope === 'maharashtra') setSelectedStateId('MH');
        setHighlightedSection(localNav.section);
        handsFreeCtrlRef.current?.rememberJarvisSpeech(localNav.reply);
        setChatMessages((prev) => [
          ...prev,
          {
            id: `j-${Date.now()}`,
            sender: 'jarvis',
            text: localNav.reply,
            provider: 'jarvis-local-nav',
            timestamp: nowTime,
          },
        ]);
        directiveIdRef.current += 1;
        setDirective({
          id: directiveIdRef.current,
          text: localNav.reply,
          targetSection: localNav.section,
          pose: 'talking',
          language: detectedLang,
          provider: 'jarvis-local-nav',
        });
        inFlightAskRef.current = false;
        setIsAsking(false);
        console.info(
          `[Jarvis Timing] local_nav intent=${localNav.intent} page=${localNav.page} recognition=${recognitionMs}ms dispatch=${Math.round(performance.now() - turnStartMs)}ms`
        );
        return;
      }

      const locMatch = detectLocationFromQuestion(cleanedQ);
      if (locMatch.state) {
        setSelectedStateId(locMatch.state.id);
      }
      if (locMatch.district) {
        setSelectedStateId('MH');
        setSelectedDistrictId(locMatch.district.id);
      }

      const fullDetail = isFullDetailQuestion(cleanedQ);
      const quickTarget = inferClientTargets(cleanedQ);
      setIsAsking(true);

      // Start walking and opening predicted card immediately in parallel;
      // play pre-cached short filler ("Okay.") ONLY if no reply arrives within 1000ms.
      const conditionalFiller: Record<LanguageCode, string> = {
        en: 'Okay.',
        hi: 'ठीक है।',
        mr: 'ठीक आहे.',
      };
      const initialSection = fullDetail ? 'enso' : quickTarget.section;
      const initialPage = fullDetail ? 'enso' : quickTarget.page;
      setActiveTab(initialPage);
      if (quickTarget.layer) setActiveMapLayer(quickTarget.layer);
      setHighlightedSection(initialSection);

      directiveIdRef.current += 1;
      const turnDirectiveId = directiveIdRef.current;
      setDirective({
        id: turnDirectiveId,
        text: conditionalFiller[detectedLang],
        targetSection: initialSection,
        pose: 'walking',
        language: detectedLang,
        isThinking: true,
        isFullDetail: fullDetail,
      });

      const streamAbort = new AbortController();
      activeStreamAbortRef.current = streamAbort;
      let abortedByUser = false;
      let fillerTimer: number | null = null;
      streamAbort.signal.addEventListener('abort', () => {
        abortedByUser = true;
        if (fillerTimer !== null) {
          window.clearTimeout(fillerTimer);
          fillerTimer = null;
        }
      });

      const chatReplyId = `j-${Date.now()}`;
      const chatTimestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const playedSentences: string[] = [];
      let activeSentenceText = '';
      let streamDoneMeta: { confidenceNote?: string; provider?: string } = {};

      let geminiFirstTokenMs: number | null = null;
      let firstSentenceReceivedMs: number | null = null;
      let firstAudioReadyMs: number | null = null;
      let firstSentenceEnqueued = false;

      if (voiceEnabled) {
        setKaraokeState({
          playedSentences: [],
          activeSentence: '',
          wordRatio: 0,
          phase: 'thinking',
        });
      } else {
        setKaraokeState(null);
      }

      const upsertLiveChat = (visibleText: string) => {
        if (!visibleText.trim()) return;
        setChatMessages((prev) => {
          const exists = prev.some((m) => m.id === chatReplyId);
          if (!exists) {
            return [
              ...prev,
              {
                id: chatReplyId,
                sender: 'jarvis',
                text: visibleText,
                confidenceNote: streamDoneMeta.confidenceNote,
                provider: streamDoneMeta.provider,
                timestamp: chatTimestamp,
              },
            ];
          }
          return prev.map((m) =>
            m.id === chatReplyId
              ? {
                ...m,
                text: visibleText,
                confidenceNote: streamDoneMeta.confidenceNote ?? m.confidenceNote,
                provider: streamDoneMeta.provider ?? m.provider,
              }
              : m
          );
        });
      };

      const followupText = fullDetail
        ? detectedLang === 'hi'
          ? 'क्या आप किसी हिस्से के बारे में और विस्तार से जानना चाहेंगे?'
          : detectedLang === 'mr'
            ? 'तुम्हाला कोणत्याही भागाबद्दल अधिक सविस्तर माहिती हवी आहे का?'
            : 'Do you want more detail on any part?'
        : detectedLang === 'hi'
          ? 'क्या आप कुछ और जानना चाहेंगे?'
          : detectedLang === 'mr'
            ? 'तुम्हाला आणखी काही जाणून घ्यायचे आहे का?'
            : 'Do you want to know anything else?';

      const queue = voiceEnabled
        ? createStreamingSpeechQueue<StreamSentenceEvent & ChunkMetaWithGroup>(
            detectedLang,
            voiceProfile,
            {
              onStart: () => {
                if (pipelineId !== activePipelineIdRef.current || abortedByUser) return;
                handleSpeakingChange(true);
              },
              onFirstAudioReady: (sentenceText) => {
                if (pipelineId !== activePipelineIdRef.current || abortedByUser) return;
                if (firstAudioReadyMs === null && sentenceText !== conditionalFiller[detectedLang]) {
                  firstAudioReadyMs = Math.round(performance.now() - turnStartMs);
                  const ttsDeltaMs =
                    firstSentenceReceivedMs !== null ? firstAudioReadyMs - firstSentenceReceivedMs : null;
                  console.info(
                    `[Jarvis Timing] first_audio_ready=${firstAudioReadyMs}ms (tts_delta=${ttsDeltaMs ?? 'n/a'}ms) recognition=${recognitionMs}ms gemini_first_token=${geminiFirstTokenMs ?? 'n/a'}ms gemini_first_sentence=${firstSentenceReceivedMs ?? 'n/a'}ms`
                  );
                }
              },
              onSentenceStart: (sentenceText, stepMeta) => {
                if (pipelineId !== activePipelineIdRef.current || abortedByUser) return;
                if (stepMeta?.isFollowup) {
                  if (activeSentenceText && !playedSentences.includes(activeSentenceText)) {
                    playedSentences.push(activeSentenceText);
                    upsertLiveChat(playedSentences.join(' '));
                  }
                  activeSentenceText = '';
                  setHighlightedSection(null);
                  setExternalGestureMode('open_palm');
                  setKaraokeState({
                    playedSentences: [],
                    activeSentence: sentenceText,
                    wordRatio: 0.05,
                    phase: 'followup',
                  });
                  return;
                }

                if (stepMeta && !stepMeta.isFiller) {
                  setActiveTab(stepMeta.targetPage);
                  if (stepMeta.targetLayer) setActiveMapLayer(stepMeta.targetLayer);
                  if (stepMeta.targetScope === 'maharashtra') setSelectedStateId('MH');
                  setHighlightedSection(stepMeta.targetSection);
                  if (activeSentenceText && !playedSentences.includes(activeSentenceText)) {
                    playedSentences.push(activeSentenceText);
                  }
                  activeSentenceText = sentenceText;
                  setExternalGestureMode(
                    sentenceText.includes('?') || sentenceText.includes('क्या')
                      ? 'open_palm'
                      : stepMeta.targetSection
                        ? 'point_card'
                        : 'emphasize'
                  );
                  setKaraokeState({
                    playedSentences: [...playedSentences],
                    activeSentence: sentenceText,
                    wordRatio: 0.05,
                    phase: 'explaining',
                  });
                  upsertLiveChat([...playedSentences, sentenceText].join(' '));
                } else {
                  setExternalGestureMode('emphasize');
                  setKaraokeState({
                    playedSentences: [],
                    activeSentence: sentenceText,
                    wordRatio: 0.1,
                    phase: 'thinking',
                  });
                }

                directiveIdRef.current += 1;
                setDirective({
                  id: directiveIdRef.current,
                  text: sentenceText,
                  targetSection: stepMeta?.targetSection ?? initialSection,
                  pose: 'talking',
                  language: detectedLang,
                  managedSpeech: true,
                  isFullDetail: fullDetail,
                });
              },
              onWordProgress: (ratio) => {
                if (pipelineId !== activePipelineIdRef.current || abortedByUser) return;
                setKaraokeState((prev) => (prev ? { ...prev, wordRatio: ratio } : prev));
              },
              onAmplitude: (amp, active) => {
                if (pipelineId !== activePipelineIdRef.current || abortedByUser) return;
                setExternalAudioLevel({ amp, active });
              },
              onSentenceEnd: () => {
                if (pipelineId !== activePipelineIdRef.current || abortedByUser) return;
                setExternalAudioLevel({ amp: 0, active: false });
                setExternalNodTrigger((n) => n + 1);
              },
              onAllDone: () => {
                if (pipelineId !== activePipelineIdRef.current || abortedByUser) return;
                if (activeSentenceText && !playedSentences.includes(activeSentenceText)) {
                  playedSentences.push(activeSentenceText);
                }
                upsertLiveChat(playedSentences.join(' '));
                setExternalAudioLevel({ amp: 0, active: false });
                setKaraokeState(null);
                followupIdRef.current += 1;
                setExternalFollowupPrompt({
                  id: followupIdRef.current,
                  text: followupText,
                  language: detectedLang,
                });
                handleSpeakingChange(false);
              },
            },
            turnStartMs
          )
        : null;

      activeQueueRef.current = queue;
      if (queue) {
        // Play short pre-cached filler ("Okay.") ONLY if Gemini's first sentence hasn't arrived within 1000ms
        fillerTimer = window.setTimeout(() => {
          fillerTimer = null;
          if (pipelineId !== activePipelineIdRef.current || abortedByUser || firstSentenceEnqueued) {
            return;
          }
          handsFreeCtrlRef.current?.rememberJarvisSpeech(conditionalFiller[detectedLang]);
          queue.enqueueSentence(conditionalFiller[detectedLang], {
            type: 'sentence',
            text: conditionalFiller[detectedLang],
            targetSection: initialSection,
            targetPage: initialPage,
            isFiller: true,
          });
        }, 1000);
      }

      try {
        const result = await askJarvisStream(
          {
            question: cleanedQ,
            language: detectedLang,
            fullDetail,
            location: {
              state: (locMatch.state ?? selectedState).name,
              district:
                (locMatch.district ?? (selectedStateId === 'MH' ? selectedDistrict : null))?.name,
            },
            dashboardData: buildDashboardSnapshot(fullDetail || quickTarget.section === 'ranking'),
          },
          {
            signal: streamAbort.signal,
            onMeta: (meta) => {
              if (pipelineId !== activePipelineIdRef.current || abortedByUser) return;
              if (meta.detectedStateId) setSelectedStateId(meta.detectedStateId);
              if (meta.detectedDistrictId) setSelectedDistrictId(meta.detectedDistrictId);
              setActiveTab(meta.targetPage);
              if (meta.targetLayer) setActiveMapLayer(meta.targetLayer);
              if (meta.targetScope === 'maharashtra') setSelectedStateId('MH');
              setHighlightedSection(meta.targetSection);
            },
            onFirstToken: (serverFirstTokenMs) => {
              if (pipelineId !== activePipelineIdRef.current || abortedByUser) return;
              geminiFirstTokenMs = Math.round(serverFirstTokenMs);
              const clientFirstTokenMs = Math.round(performance.now() - turnStartMs);
              console.info(
                `[Jarvis Timing] gemini_first_token server=${geminiFirstTokenMs}ms client=${clientFirstTokenMs}ms`
              );
            },
            onSentence: (ev) => {
              if (pipelineId !== activePipelineIdRef.current || abortedByUser) return;
              if (!firstSentenceEnqueued) {
                firstSentenceEnqueued = true;
                firstSentenceReceivedMs = Math.round(performance.now() - turnStartMs);
                if (fillerTimer !== null) {
                  window.clearTimeout(fillerTimer);
                  fillerTimer = null;
                }
              }
              handsFreeCtrlRef.current?.rememberJarvisSpeech(ev.text);
              if (queue) {
                queue.enqueueSentence(ev.text, ev);
              } else {
                setActiveTab(ev.targetPage);
                if (ev.targetLayer) setActiveMapLayer(ev.targetLayer);
                setHighlightedSection(ev.targetSection);
              }
            },
          }
        );

        if (pipelineId !== activePipelineIdRef.current || abortedByUser) return;
        const totalStreamMs = Math.round(performance.now() - turnStartMs);
        const slowestStep =
          firstSentenceReceivedMs !== null && firstAudioReadyMs !== null
            ? firstAudioReadyMs - firstSentenceReceivedMs > firstSentenceReceivedMs
              ? `edge-tts (${firstAudioReadyMs - firstSentenceReceivedMs}ms)`
              : `gemini-first-sentence (${firstSentenceReceivedMs}ms)`
            : `stream (${totalStreamMs}ms)`;
        console.info(
          `[Jarvis Timing Summary] recognition=${recognitionMs}ms | gemini_first_token=${geminiFirstTokenMs ?? 'n/a'}ms | first_sentence=${firstSentenceReceivedMs ?? totalStreamMs}ms | first_audio_ready=${firstAudioReadyMs ?? 'pending'}ms | stream_done=${totalStreamMs}ms | slowest=${slowestStep}`
        );
        streamDoneMeta = { confidenceNote: result.confidenceNote, provider: result.provider };

        if (queue) {
          // Enqueue the one-time follow-up question on the SAME strict FIFO queue so audio never overlaps
          handsFreeCtrlRef.current?.rememberJarvisSpeech(followupText);
          queue.enqueueSentence(followupText, {
            type: 'sentence',
            text: followupText,
            targetSection: 'summary',
            targetPage: 'overview',
            isFollowup: true,
          });
          queue.markStreamDone();
        } else {
          // Voice muted fallback: show full reply in chat & bubble without speech
          setChatMessages((prev) => [
            ...prev,
            {
              id: chatReplyId,
              sender: 'jarvis',
              text: result.reply,
              confidenceNote: result.confidenceNote,
              provider: result.provider,
              timestamp: chatTimestamp,
            },
          ]);
          directiveIdRef.current += 1;
          setDirective({
            id: directiveIdRef.current,
            text: result.reply,
            targetSection: result.targetSection,
            pose: 'talking',
            language: detectedLang,
            provider: result.provider,
            isFullDetail: fullDetail,
          });
        }
      } finally {
        if (pipelineId === activePipelineIdRef.current) {
          inFlightAskRef.current = false;
          setIsAsking(false);
          if (handsFreeEnabled && !voiceEnabled) {
            handsFreeCtrlRef.current?.resumeAfterJarvisSpeaking();
          }
        }
      }
    },
    [
      buildDashboardSnapshot,
      handleSpeakingChange,
      handsFreeEnabled,
      language,
      selectedDistrict,
      selectedState,
      selectedStateId,
      voiceEnabled,
      voiceProfile,
    ]
  );

  useEffect(() => {
    handleAskRef.current = handleAskQuestion;
  }, [handleAskQuestion]);

  useEffect(() => {
    const ctrl = new HandsFreeVoiceController(language, {
      onStatusChange: (status, errMsg) => {
        setHandsFreeStatus(status);
        if (status === 'blocked' || status === 'unsupported') {
          setHandsFreeEnabled(false);
          setMicFallbackMessage(errMsg ?? 'Microphone unavailable — use Chat or quick options.');
        }
      },
      onTranscriptUpdate: (text) => {
        setLiveTranscript(text);
        if (text.trim()) {
          setWakeTrigger((w) => w + 1);
        }
      },
      onFinalUtterance: (utterance, recognitionMs) => {
        setLiveTranscript('');
        handleAskRef.current(utterance, recognitionMs ?? 0);
      },
    });
    handsFreeCtrlRef.current = ctrl;
    return () => {
      ctrl.dispose();
      handsFreeCtrlRef.current = null;
    };
    // Initialize single controller on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Spacebar barge-in shortcut to interrupt Jarvis immediately while he speaks
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || !isJarvisSpeaking) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
      e.preventDefault();
      handleInterruptSpeak();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleInterruptSpeak, isJarvisSpeaking]);

  const selectTab = (tab: PageId) => {
    setActiveTab(tab);
    setHighlightedSection(null);
  };

  return (
    <div className="relative flex min-h-dvh flex-col text-[#141e46]">
      <a href="#main-content" className="visually-hidden">
        Skip to main dashboard content
      </a>

      {/* CLEAN FROSTED TOP BAR */}
      <header className="glass-bar sticky top-0 z-30 border-b">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <button
            type="button"
            onClick={() => selectTab('overview')}
            className="flex items-center gap-3 text-left"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-[12px] border border-[#C9BFEA] bg-gradient-to-br from-[#DCEBFA] to-[#E6E0F8] text-[#141e46] shadow-xs">
              <Globe className="h-5 w-5 text-[#4C5EA8]" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-baseline gap-2">
                <h1 className="text-base font-extrabold tracking-tight text-[#141e46] sm:text-lg">
                  El Niño Guard AI
                </h1>
                <span className="hidden rounded-full border border-[#C9BFEA] bg-[#E6E0F8]/70 px-2 py-0.5 text-[11px] font-semibold text-[#141e46] sm:inline-flex">
                  {selectedState.name}
                  {selectedStateId === 'MH' ? ` • ${selectedDistrict.name}` : ''}
                </span>
              </div>
              <p className="flex items-center gap-1 text-[11px] font-medium text-[#4A5578]">
                <Sprout className="h-3 w-3 text-[#10b981]" aria-hidden="true" />
                <span>Predict · Prepare · Prosper — Climate Intelligence Dashboard</span>
              </p>
            </div>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleTalkToJarvis}
              aria-pressed={handsFreeEnabled}
              className={`inline-flex items-center gap-2 rounded-[14px] border px-4 py-2 text-xs font-bold shadow-xs transition sm:text-sm ${handsFreeEnabled
                  ? 'border-[#10b981] bg-[#10b981] text-white'
                  : 'border-[#141e46] bg-[#141e46] text-white hover:bg-[#22306b]'
                }`}
            >
              <Radio className="h-4 w-4" aria-hidden="true" />
              <span>{handsFreeEnabled ? 'Talk to Jarvis: ON' : 'Talk to Jarvis'}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleVoice}
              aria-pressed={voiceEnabled}
              className={`inline-flex items-center gap-1.5 rounded-[12px] border px-3 py-1.5 text-xs font-semibold transition ${voiceEnabled
                  ? 'border-[#4C5EA8] bg-[#DCEBFA] text-[#141e46]'
                  : 'border-[#C9BFEA] bg-white text-[#4A5578]'
                }`}
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Voice {voiceEnabled ? 'On' : 'Off'}</span>
            </button>

            <div className="inline-flex items-center rounded-[12px] border border-[#C9BFEA] bg-white p-0.5 shadow-2xs">
              <button
                type="button"
                onClick={() => handleVoiceTest()}
                title={`Test neural voice (${VOICE_PROFILES[language][voiceProfile]})`}
                className="inline-flex items-center gap-1 rounded-[10px] px-2.5 py-1 text-xs font-semibold text-[#141e46] hover:bg-[#DCEBFA]/70"
              >
                <AudioLines className="h-3.5 w-3.5 text-[#4C5EA8]" aria-hidden="true" />
                <span>Voice Test</span>
              </button>
              <button
                type="button"
                onClick={() => handleVoiceTest(voiceProfile === 'primary' ? 'alternate' : 'primary')}
                title="Switch & compare male neural voice vs alternate voice"
                className="rounded-[9px] bg-[#E6E0F8]/75 px-2 py-1 text-[10px] font-bold text-[#141e46] hover:bg-[#E6E0F8]"
              >
                {voiceProfile === 'primary'
                  ? VOICE_PROFILES[language].primaryLabel.split(' ')[0]
                  : VOICE_PROFILES[language].alternateLabel.split(' ')[0]}
              </button>
            </div>

            <div
              className="inline-flex rounded-[12px] border border-[#C9BFEA] bg-white p-0.5 shadow-2xs"
              role="group"
              aria-label="Language selector"
            >
              {(['hi', 'mr', 'en'] as LanguageCode[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLanguage(code)}
                  aria-pressed={language === code}
                  className={`rounded-[10px] px-2.5 py-1 text-xs font-semibold transition ${language === code
                      ? 'bg-[#141e46] text-white'
                      : 'text-[#141e46] hover:bg-[#E6E0F8]/60'
                    }`}
                >
                  {LANGUAGE_LABELS[code].native}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Hands-Free Live Listening Wave & Recognised Text Bar */}
        {handsFreeEnabled && (
          <div
            role="status"
            aria-live="polite"
            className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2 border-t border-[#C9BFEA]/60 bg-gradient-to-r from-[#DCEBFA]/90 to-[#E6E0F8]/90 px-4 py-1.5 text-xs sm:px-6"
          >
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <Mic
                className={`h-4 w-4 shrink-0 ${handsFreeStatus === 'listening' ? 'text-emerald-600' : 'text-[#4C5EA8]'
                  }`}
                aria-hidden="true"
              />
              {handsFreeStatus === 'listening' && (
                <div className="flex items-end gap-0.5" aria-hidden="true">
                  <span className="h-2.5 w-1 animate-pulse rounded-full bg-emerald-600" />
                  <span className="h-4 w-1 animate-pulse rounded-full bg-[#141e46]" style={{ animationDelay: '120ms' }} />
                  <span className="h-3 w-1 animate-pulse rounded-full bg-emerald-600" style={{ animationDelay: '240ms' }} />
                  <span className="h-4 w-1 animate-pulse rounded-full bg-[#4C5EA8]" style={{ animationDelay: '360ms' }} />
                </div>
              )}
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${handsFreeStatus === 'listening'
                    ? 'bg-emerald-100 text-emerald-900'
                    : handsFreeStatus === 'paused_speaking'
                      ? 'bg-sky-100 text-sky-900'
                      : handsFreeStatus === 'paused_manual'
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-[#E6E0F8] text-[#141e46]'
                  }`}
              >
                {handsFreeStatus === 'listening'
                  ? `Listening (${LANGUAGE_LABELS[language].speechLang})`
                  : handsFreeStatus === 'paused_speaking'
                    ? 'Speaking'
                    : handsFreeStatus === 'paused_manual'
                      ? 'Paused (Chat input)'
                      : 'Thinking'}
              </span>
              {liveTranscript && (
                <span className="truncate rounded-full border border-[#C9BFEA] bg-white px-2.5 py-0.5 font-medium text-[#141e46]">
                  “{liveTranscript}”
                </span>
              )}
            </div>

            {isJarvisSpeaking && (
              <button
                type="button"
                onClick={handleInterruptSpeak}
                className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-3 py-0.5 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
              >
                <Hand className="h-3 w-3" aria-hidden="true" />
                <span>Interrupt &amp; Speak (Space)</span>
              </button>
            )}
          </div>
        )}

        {/* Fallback Banner if Browser Blocks or Lacks Microphone */}
        {micFallbackMessage && (
          <div
            role="alert"
            className="mx-auto flex max-w-[1600px] items-center justify-between gap-3 border-t border-amber-200 bg-amber-50 px-4 py-1.5 text-xs font-medium text-amber-950 sm:px-6"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <span>{micFallbackMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setMicFallbackMessage('')}
              className="rounded-md px-2 py-0.5 text-xs font-bold hover:bg-amber-200/60"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Mobile Compact Tab Strip */}
        <nav
          aria-label="Mobile dashboard sections"
          className="flex items-center gap-1.5 overflow-x-auto border-t border-[#C9BFEA]/50 px-4 py-1.5 lg:hidden"
        >
          {SIDEBAR_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`shrink-0 rounded-[10px] px-2.5 py-1 text-xs font-semibold transition ${active
                    ? 'bg-[#141e46] text-white'
                    : 'bg-white/80 text-[#141e46] hover:bg-[#E6E0F8]/70'
                  }`}
              >
                {item.shortLabel}
              </button>
            );
          })}
        </nav>
      </header>

      {/* BODY: LEFT ICON SIDEBAR + MAIN WORKSPACE (strict Jarvis container with overflow-hidden) */}
      <div
        ref={dashboardContainerRef}
        className="relative mx-auto flex w-full max-w-[1600px] flex-1 gap-4 overflow-hidden px-3 py-4 pb-8 sm:px-6"
      >
        {/* Left Navigation Sidebar (Desktop) */}
        <aside
          aria-label="Dashboard modules navigation"
          className="hidden w-52 shrink-0 lg:block"
        >
          <nav className="glass-panel sticky top-20 space-y-1 p-2.5">
            {SIDEBAR_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  title={PAGE_TITLES[item.id]}
                  className={`flex w-full items-center gap-2.5 rounded-[11px] px-3 py-2 text-left text-xs font-semibold transition ${active
                      ? 'bg-[#141e46] text-white shadow-xs'
                      : 'text-[#141e46] hover:bg-[#E6E0F8]/70'
                    }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${active ? 'text-[#B8D4F0]' : 'text-[#4C5EA8]'}`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.shortLabel}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Active Content Area */}
        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1">
          {activeTab === 'overview' && (
            <OverviewGrid
              states={ALL_STATES}
              districts={MH_DISTRICTS}
              activeRegion={activeRegion}
              highlightedSection={highlightedSection}
              onSelectTab={selectTab}
              onExplainSection={handleExplainSection}
            />
          )}

          {activeTab === 'enso' && (
            <EnsoDashboard
              isHighlighted={highlightedSection === 'enso'}
              onExplainSection={handleExplainSection}
              onBackHome={() => selectTab('overview')}
            />
          )}

          {activeTab === 'rainfall-temp' && (
            <StateRankingSection
              states={ALL_STATES}
              selectedStateId={selectedStateId}
              isHighlighted={highlightedSection === 'ranking'}
              onSelectState={(id) => setSelectedStateId(id)}
              onExplainSection={handleExplainSection}
              onBackHome={() => selectTab('overview')}
              focusMode="anomalies"
            />
          )}

          {activeTab === 'ranking' && (
            <StateRankingSection
              states={ALL_STATES}
              selectedStateId={selectedStateId}
              isHighlighted={highlightedSection === 'ranking'}
              onSelectState={(id) => setSelectedStateId(id)}
              onExplainSection={handleExplainSection}
              onBackHome={() => selectTab('overview')}
              focusMode="ranking"
            />
          )}

          {activeTab === 'india-map' && (
            <AgriMapSection
              states={ALL_STATES}
              districts={MH_DISTRICTS}
              selectedStateId={selectedStateId}
              selectedDistrictId={selectedDistrictId}
              activeRegion={activeRegion}
              isHighlighted={highlightedSection === 'map'}
              initialScope="india"
              controlledLayer={activeMapLayer}
              onLayerChange={setActiveMapLayer}
              onSelectState={(id) => setSelectedStateId(id)}
              onSelectDistrict={(id) => {
                setSelectedStateId('MH');
                setSelectedDistrictId(id);
              }}
              onExplainSection={handleExplainSection}
              onBackHome={() => selectTab('overview')}
            />
          )}

          {activeTab === 'maharashtra' && (
            <MaharashtraDetailPage
              states={ALL_STATES}
              districts={MH_DISTRICTS}
              selectedStateId={selectedStateId}
              selectedDistrictId={selectedDistrictId}
              activeRegion={activeRegion}
              isHighlighted={highlightedSection === 'map'}
              controlledLayer={activeMapLayer}
              onLayerChange={setActiveMapLayer}
              onSelectState={(id) => setSelectedStateId(id)}
              onSelectDistrict={(id) => {
                setSelectedStateId('MH');
                setSelectedDistrictId(id);
              }}
              onExplainSection={handleExplainSection}
              onBackHome={() => selectTab('overview')}
            />
          )}

          {activeTab === 'planner' && (
            <LeadTimePlanner
              activeRegion={activeRegion}
              isHighlighted={highlightedSection === 'planner'}
              onExplainSection={handleExplainSection}
              onBackHome={() => selectTab('overview')}
            />
          )}

          {activeTab === 'simulator' && (
            <CropSwitchSimulator
              activeRegion={activeRegion}
              isHighlighted={highlightedSection === 'simulator'}
              onExplainSection={handleExplainSection}
              onBackHome={() => selectTab('overview')}
            />
          )}

          {activeTab === 'pipeline' && (
            <PipelinePage
              onBackHome={() => selectTab('overview')}
              onExplainSection={handleExplainSection}
            />
          )}

          {activeTab === 'validation' && (
            <ModelValidationPage
              onBackHome={() => selectTab('overview')}
              onExplainSection={handleExplainSection}
            />
          )}

          {activeTab === 'advisory' && (
            <GovernmentAdvisoryPanel
              isHighlighted={highlightedSection === 'advisory'}
              onExplainSection={handleExplainSection}
              onBackHome={() => selectTab('overview')}
            />
          )}

          {activeTab === 'expert-room' && (
            <ExpertDiscussionRoom
              isHighlighted={highlightedSection === 'expert-room'}
              onExplainSection={handleExplainSection}
              onBackHome={() => selectTab('overview')}
            />
          )}

          {activeTab === 'summary' && (
            <CombinedSummaryCard
              activeRegion={activeRegion}
              selectedStateName={selectedState.name}
              language={language}
              isHighlighted={highlightedSection === 'summary'}
              onExplainSection={handleExplainSection}
              onBackHome={() => selectTab('overview')}
            />
          )}

          {activeTab === 'whatsapp' && (
            <WhatsAppBotPreview
              activeRegion={activeRegion}
              onBackHome={() => selectTab('overview')}
            />
          )}

          {activeTab === 'sources' && (
            <DataSourcesPage
              onBackHome={() => selectTab('overview')}
              onExplainSection={handleExplainSection}
            />
          )}
        </main>

        {/* Minecraft skinview3d PlayerObject Jarvis Overlay strictly inside dashboardContainerRef */}
        <JarvisOverlay
          containerRef={dashboardContainerRef}
          activePage={activeTab}
          language={language}
          directive={directive}
          voiceEnabled={voiceEnabled}
          isExternalSpeaking={isJarvisSpeaking}
          externalAudioLevel={externalAudioLevel}
          externalNodTrigger={externalNodTrigger}
          externalGestureMode={externalGestureMode}
          karaokeState={karaokeState}
          externalFollowupPrompt={externalFollowupPrompt}
          wakeTrigger={wakeTrigger}
          interruptTrigger={interruptTrigger}
          resetExplainTrigger={resetExplainTrigger}
          handsFreeStatus={handsFreeStatus}
          liveTranscript={liveTranscript}
          onSpeakingChange={handleSpeakingChange}
          onInterruptSpeak={handleInterruptSpeak}
          onOpenChat={() => {
            setWakeTrigger((w) => w + 1);
            setChatOpen(true);
          }}
          onAskQuestion={handleAskQuestion}
          onHighlightSection={setHighlightedSection}
          onSpeakText={handleSpeakText}
        />
      </div>

      {/* CLEAN FOOTER WITH DATA SOURCES + HIDDEN-BY-DEFAULT CHAT BUTTON */}
      <footer className="glass-bar sticky bottom-0 z-30 border-t px-4 py-2.5 text-xs text-[#141e46] sm:px-6">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 font-medium">
            <span className="text-[#4A5578]">Trusted Data Sources:</span>
            {['NOAA', 'IMD', 'NASA POWER', 'CGWB', 'CWC', 'ICAR'].map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => selectTab('sources')}
                className="rounded-[8px] border border-[#C9BFEA] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#141e46] hover:bg-[#E6E0F8]"
              >
                {src}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              setWakeTrigger((w) => w + 1);
              setChatOpen((v) => !v);
            }}
            aria-expanded={chatOpen}
            className="inline-flex items-center gap-1.5 rounded-[12px] bg-[#141e46] px-4 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-[#22306b]"
          >
            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Chat (चैट)</span>
          </button>
        </div>
      </footer>

      {/* Hidden-by-default Chat Box */}
      <JarvisChatPanel
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        language={language}
        onChangeLanguage={setLanguage}
        activeRegion={activeRegion}
        messages={chatMessages}
        isAsking={isAsking}
        voiceEnabled={voiceEnabled}
        backendStatus={backendStatus}
        backendMessage={backendMessage}
        onToggleVoice={handleToggleVoice}
        onWake={() => setWakeTrigger((w) => w + 1)}
        onManualActivityChange={handleManualActivityChange}
        onAskQuestion={handleAskQuestion}
      />
    </div>
  );
}

export default App;

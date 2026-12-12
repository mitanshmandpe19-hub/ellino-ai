import agriPlanning from '../data/agriPlanning.json';
import type { LanguageCode, MapLayerKey, PageId, RegionMetrics, SectionId } from '../types/climate';

export interface JarvisAskPayload {
  question: string;
  language: LanguageCode;
  location: {
    state: string;
    district?: string;
  };
  dashboardData?: {
    ensoPhase?: string;
    nino34C?: number;
    activeRegion: Pick<
      RegionMetrics,
      | 'id'
      | 'name'
      | 'rainfallDeparturePct'
      | 'rainfallProbText'
      | 'tempAnomalyC'
      | 'soilMoisturePct'
      | 'reservoirStoragePct'
      | 'combinedRiskLevel'
    >;
    topImpactedStates?: Array<{ name: string; rainfallDeparturePct: number; tempAnomalyC: number }>;
  };
  fullDetail?: boolean;
}

export interface JarvisAskResult {
  reply: string;
  targetSection: SectionId;
  targetPage: PageId;
  targetLayer?: MapLayerKey | null;
  targetScope?: 'india' | 'maharashtra' | null;
  confidenceNote: string;
  usedFallback: boolean;
  provider: string;
  isFullDetail?: boolean;
  detectedStateId?: string | null;
  detectedDistrictId?: string | null;
  hasDistrictData?: boolean;
}

export interface StreamMetaEvent {
  type: 'meta';
  language: LanguageCode;
  isFullDetail: boolean;
  targetSection: SectionId;
  targetPage: PageId;
  targetLayer?: MapLayerKey | null;
  targetScope?: 'india' | 'maharashtra' | null;
  detectedStateId?: string | null;
  detectedDistrictId?: string | null;
  hasDistrictData?: boolean;
}

export interface StreamSentenceEvent {
  type: 'sentence';
  tag?: string;
  text: string;
  targetSection: SectionId;
  targetPage: PageId;
  targetLayer?: MapLayerKey | null;
  targetScope?: 'india' | 'maharashtra' | null;
  geminiProducedMs?: number;
}

const VALID_SECTIONS: SectionId[] = [
  'summary',
  'enso',
  'map',
  'ranking',
  'planner',
  'simulator',
  'advisory',
  'expert-room',
];

const VALID_PAGES: PageId[] = [
  'overview',
  'enso',
  'rainfall-temp',
  'india-map',
  'maharashtra',
  'planner',
  'simulator',
  'ranking',
  'pipeline',
  'validation',
  'advisory',
  'expert-room',
  'summary',
  'whatsapp',
  'sources',
];

export function inferClientTargets(question: string): {
  section: SectionId;
  page: PageId;
  layer: MapLayerKey | null;
  scope: 'india' | 'maharashtra' | null;
} {
  const q = question.toLowerCase();
  const isMh = /nagpur|maharashtra|vidarbha|नागपुर|नागपूर|महाराष्ट्र/.test(q);
  const layer: MapLayerKey | null = /groundwater|borewell|भूजल/.test(q)
    ? 'groundwater'
    : /soil|moisture|मिट्टी|ओलावा/.test(q)
      ? 'soilMoisture'
      : /reservoir|dam|totladoh|बांध|धरण/.test(q)
        ? 'reservoir'
        : /heat|temp|गर्मी|उष्ण/.test(q)
          ? 'heat'
          : /drought|सूखा|दुष्काळ/.test(q)
            ? 'combinedRisk'
            : null;

  if (/drought|map|layer|groundwater|soil|सूखा|नक्श|नकाश|दुष्काळ/.test(q)) {
    return isMh && !/india|भारत/.test(q)
      ? { section: 'map', page: 'maharashtra', layer: layer ?? 'combinedRisk', scope: 'maharashtra' }
      : { section: 'map', page: 'india-map', layer: layer ?? 'combinedRisk', scope: 'india' };
  }
  if (/rain|outlook|weather|monsoon|barish|baarish|paus|बारिश|पाऊस|मौसम/.test(q)) {
    return isMh
      ? { section: 'map', page: 'maharashtra', layer: 'rainfall', scope: 'maharashtra' }
      : { section: 'ranking', page: 'rainfall-temp', layer: 'rainfall', scope: 'india' };
  }
  if (/rank|state|compare|worst|रैंकिंग|राज्य|क्रमवारी/.test(q)) {
    return { section: 'ranking', page: 'ranking', layer: null, scope: null };
  }
  if (/plan|month|sow|irrigat|july|june|योजना|बुवाई|सिंच|पेरणी/.test(q)) {
    return { section: 'planner', page: 'planner', layer: null, scope: null };
  }
  if (/crop|switch|simulat|cotton|soybean|tur|pigeon pea|फसल|कपास|सोयाबीन|पीक|तूर/.test(q)) {
    return { section: 'simulator', page: 'simulator', layer: null, scope: null };
  }
  if (/imd|icar|kvk|advis|govt|government|सलाह|सल्ला|सरकार/.test(q)) {
    return { section: 'advisory', page: 'advisory', layer: null, scope: null };
  }
  if (/enso|nino|niño|la nina|noaa|अल नीनो|एल निनो/.test(q)) {
    return { section: 'enso', page: 'enso', layer: null, scope: null };
  }
  if (/scientist|expert|approved|room|वैज्ञानिक|शास्त्रज्ञ/.test(q)) {
    return { section: 'expert-room', page: 'expert-room', layer: null, scope: null };
  }
  return { section: 'summary', page: 'summary', layer: null, scope: null };
}

function sanitizeSection(val: unknown, fallback: SectionId): SectionId {
  return VALID_SECTIONS.includes(val as SectionId) ? (val as SectionId) : fallback;
}

function sanitizePage(val: unknown, fallback: PageId): PageId {
  return VALID_PAGES.includes(val as PageId) ? (val as PageId) : fallback;
}

export function buildClientFallback(payload: JarvisAskPayload): JarvisAskResult {
  const targets = inferClientTargets(payload.question);
  const lang = payload.language;
  const fallbacks = agriPlanning.jarvisFallbacks[lang];
  const mappedKey =
    targets.section === 'enso' || targets.section === 'expert-room' ? 'summary' : targets.section;
  let reply = fallbacks[mappedKey as keyof typeof fallbacks] ?? fallbacks.summary;

  const region = payload.dashboardData?.activeRegion;
  if (region && region.name !== 'Nagpur' && targets.section === 'map') {
    reply =
      lang === 'en'
        ? `I have opened the map for ${region.name}, showing ${region.rainfallProbText}, soil moisture at ${region.soilMoisturePct}%, and reservoir storage at ${region.reservoirStoragePct}%.`
        : reply;
  }

  return {
    reply,
    targetSection: targets.section,
    targetPage: targets.page,
    targetLayer: targets.layer,
    targetScope: targets.scope,
    confidenceNote: 'Local Nagpur fallback used.',
    usedFallback: true,
    provider: 'client-fallback',
  };
}

export async function askJarvisApi(payload: JarvisAskPayload): Promise<JarvisAskResult> {
  try {
    const res = await fetch('/api/jarvis/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return buildClientFallback(payload);
    const data = (await res.json()) as Partial<JarvisAskResult>;
    const inferred = inferClientTargets(payload.question);
    if (!data.reply) return buildClientFallback(payload);
    return {
      reply: data.reply,
      targetSection: sanitizeSection(data.targetSection, inferred.section),
      targetPage: sanitizePage(data.targetPage, inferred.page),
      targetLayer: data.targetLayer ?? inferred.layer,
      targetScope: data.targetScope ?? inferred.scope,
      confidenceNote: data.confidenceNote ?? 'Verified climate synthesis',
      usedFallback: Boolean(data.usedFallback),
      provider: data.provider ?? 'gemini',
      isFullDetail: Boolean(data.isFullDetail),
      detectedStateId: data.detectedStateId ?? null,
      detectedDistrictId: data.detectedDistrictId ?? null,
      hasDistrictData: data.hasDistrictData ?? true,
    };
  } catch {
    return buildClientFallback(payload);
  }
}

/**
 * Streams Gemini reply sentence-by-sentence via NDJSON so audio synthesis & card
 * navigation start immediately on Sentence 1 while the remaining response streams.
 */
export async function askJarvisStream(
  payload: JarvisAskPayload,
  callbacks: {
    signal?: AbortSignal;
    onMeta?: (meta: StreamMetaEvent) => void;
    onFirstToken?: (geminiFirstTokenMs: number) => void;
    onSentence?: (ev: StreamSentenceEvent) => void;
  }
): Promise<JarvisAskResult> {
  const inferred = inferClientTargets(payload.question);
  try {
    const res = await fetch('/api/jarvis/ask-stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: callbacks.signal,
    });
    if (!res.ok || !res.body) {
      return await askJarvisApi(payload);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let metaReceived: StreamMetaEvent | null = null;
    const collectedSentences: string[] = [];
    let lastPage = inferred.page;
    let lastSection = inferred.section;
    let lastLayer = inferred.layer;
    let lastScope = inferred.scope;
    let donePayload: {
      fullReply?: string;
      confidenceNote?: string;
      usedFallback?: boolean;
      provider?: string;
    } | null = null;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let nlIdx = buffer.indexOf('\n');
      while (nlIdx !== -1) {
        const rawLine = buffer.slice(0, nlIdx).trim();
        buffer = buffer.slice(nlIdx + 1);
        if (rawLine) {
          const parsed = JSON.parse(rawLine) as Record<string, unknown>;
          if (parsed.type === 'meta') {
            const m: StreamMetaEvent = {
              type: 'meta',
              language: (parsed.language as LanguageCode) ?? payload.language,
              isFullDetail: Boolean(parsed.isFullDetail),
              targetSection: sanitizeSection(parsed.targetSection, inferred.section),
              targetPage: sanitizePage(parsed.targetPage, inferred.page),
              targetLayer: (parsed.targetLayer as MapLayerKey | null) ?? inferred.layer,
              targetScope: (parsed.targetScope as 'india' | 'maharashtra' | null) ?? inferred.scope,
              detectedStateId: (parsed.detectedStateId as string | null) ?? null,
              detectedDistrictId: (parsed.detectedDistrictId as string | null) ?? null,
              hasDistrictData: parsed.hasDistrictData !== false,
            };
            metaReceived = m;
            lastPage = m.targetPage;
            lastSection = m.targetSection;
            lastLayer = m.targetLayer ?? null;
            lastScope = m.targetScope ?? null;
            callbacks.onMeta?.(m);
          } else if (parsed.type === 'firstToken' && typeof parsed.geminiFirstTokenMs === 'number') {
            callbacks.onFirstToken?.(parsed.geminiFirstTokenMs);
          } else if (parsed.type === 'sentence' && typeof parsed.text === 'string') {
            const ev: StreamSentenceEvent = {
              type: 'sentence',
              tag: typeof parsed.tag === 'string' ? parsed.tag : undefined,
              text: parsed.text,
              targetSection: sanitizeSection(parsed.targetSection, lastSection),
              targetPage: sanitizePage(parsed.targetPage, lastPage),
              targetLayer: (parsed.targetLayer as MapLayerKey | null) ?? lastLayer,
              targetScope: (parsed.targetScope as 'india' | 'maharashtra' | null) ?? lastScope,
              geminiProducedMs:
                typeof parsed.geminiProducedMs === 'number' ? parsed.geminiProducedMs : undefined,
            };
            collectedSentences.push(ev.text);
            callbacks.onSentence?.(ev);
          } else if (parsed.type === 'done') {
            donePayload = parsed as {
              fullReply?: string;
              confidenceNote?: string;
              usedFallback?: boolean;
              provider?: string;
            };
          }
        }
        nlIdx = buffer.indexOf('\n');
      }
    }

    const fullReply = (donePayload?.fullReply || collectedSentences.join(' ')).trim();
    if (!fullReply) {
      const fb = buildClientFallback(payload);
      callbacks.onSentence?.({
        type: 'sentence',
        text: fb.reply,
        targetSection: fb.targetSection,
        targetPage: fb.targetPage,
        targetLayer: fb.targetLayer,
        targetScope: fb.targetScope,
      });
      return fb;
    }

    return {
      reply: fullReply,
      targetSection: metaReceived?.targetSection ?? lastSection,
      targetPage: metaReceived?.targetPage ?? lastPage,
      targetLayer: metaReceived?.targetLayer ?? lastLayer,
      targetScope: metaReceived?.targetScope ?? lastScope,
      confidenceNote: donePayload?.confidenceNote ?? 'about 70% chance of below-normal rain, medium confidence',
      usedFallback: Boolean(donePayload?.usedFallback),
      provider: donePayload?.provider ?? 'gemini:gemini-3.5-flash-lite',
      isFullDetail: metaReceived?.isFullDetail ?? false,
      detectedStateId: metaReceived?.detectedStateId ?? null,
      detectedDistrictId: metaReceived?.detectedDistrictId ?? null,
      hasDistrictData: metaReceived?.hasDistrictData ?? true,
    };
  } catch {
    const fb = buildClientFallback(payload);
    callbacks.onSentence?.({
      type: 'sentence',
      text: fb.reply,
      targetSection: fb.targetSection,
      targetPage: fb.targetPage,
      targetLayer: fb.targetLayer,
      targetScope: fb.targetScope,
    });
    return fb;
  }
}

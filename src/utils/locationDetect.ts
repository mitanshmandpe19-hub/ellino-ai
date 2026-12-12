import indianStatesJson from '../data/indianStates.json';
import maharashtraDistrictsJson from '../data/maharashtraDistricts.json';
import type { LanguageCode, MapLayerKey, PageId, RegionMetrics, SectionId } from '../types/climate';

const ALL_STATES = indianStatesJson as RegionMetrics[];
const MH_DISTRICTS = maharashtraDistrictsJson as RegionMetrics[];

export interface DetectedLocationResult {
  state: RegionMetrics | null;
  district: RegionMetrics | null;
  requestedDistrictName: string | null;
  hasDistrictData: boolean;
}

const DISTRICT_ALIASES: Record<string, string> = {
  नागपुर: 'NAGPUR',
  नागपूर: 'NAGPUR',
  पुणे: 'PUNE',
  नाशिक: 'NASHIK',
  अकोला: 'AKOLA',
  अमरावती: 'AMRAVATI',
  वर्धा: 'WARDHA',
  यवतमाळ: 'YAVATMAL',
  यवतमाल: 'YAVATMAL',
  चंद्रपूर: 'CHANDRAPUR',
  चंद्रपुर: 'CHANDRAPUR',
  भंडारा: 'BHANDARA',
  गोंदिया: 'GONDIA',
  गडचिरोली: 'GADCHIROLI',
  बुलढाणा: 'BULDHANA',
  वाशिम: 'WASHIM',
  सातारा: 'SATARA',
  सांगली: 'SANGLI',
  कोल्हापूर: 'KOLHAPUR',
  सोलापूर: 'SOLAPUR',
  सोलापुर: 'SOLAPUR',
  लातूर: 'LATUR',
  बीड: 'BEED',
  जालना: 'JALNA',
  नांदेड: 'NANDED',
  परभणी: 'PARBHANI',
  हिंगोली: 'HINGOLI',
  ठाणे: 'THANE',
  पालघर: 'PALGHAR',
  रायगड: 'RAIGAD',
  रत्नागिरी: 'RATNAGIRI',
  सिंधुदुर्ग: 'SINDHUDURG',
  धुळे: 'DHULE',
  जळगाव: 'JALGAON',
  नंदुरबार: 'NANDURBAR',
  ahmednagar: 'AHILYANAGAR',
  ahilyanagar: 'AHILYANAGAR',
  aurangabad: 'CHHATRAPATI_SAMBHAJINAGAR',
  sambhajinagar: 'CHHATRAPATI_SAMBHAJINAGAR',
  osmanabad: 'DHARASHIV',
  dharashiv: 'DHARASHIV',
  mumbai: 'MUMBAI_SUBURBAN',
  मुंबई: 'MUMBAI_SUBURBAN',
};

const STATE_ALIASES: Record<string, string> = {
  महाराष्ट्र: 'MH',
  कर्नाटक: 'KA',
  तेलंगाना: 'TS',
  राजस्थान: 'RJ',
  गुजरात: 'GJ',
  बिहार: 'BR',
  पंजाब: 'PB',
  हरियाणा: 'HR',
  केरल: 'KL',
  तमिलनाडु: 'TN',
  ओडिशा: 'OD',
  असम: 'AS',
  'मध्य प्रदेश': 'MP',
  'उत्तर प्रदेश': 'UP',
  'आंध्र प्रदेश': 'AP',
  'पश्चिम बंगाल': 'WB',
  delhi: 'DL',
  दिल्ली: 'DL',
  kashmir: 'JK',
};

export type SmallTalkIntent = 'greeting' | 'thanks' | 'bye' | 'how_are_you';

export interface SmallTalkMatch {
  intent: SmallTalkIntent;
  reply: string;
  showOptions: boolean;
  wave: boolean;
}

const SMALL_TALK_REPLIES: Record<SmallTalkIntent, Record<LanguageCode, string>> = {
  greeting: {
    en: 'Hello! How can I help you today?',
    hi: 'नमस्ते! आज मैं आपकी क्या मदद कर सकता हूँ?',
    mr: 'नमस्कार! मी तुम्हाला कशी मदत करू शकतो?',
  },
  thanks: {
    en: 'You are welcome! Ask me anytime if you need rainfall or crop advice.',
    hi: 'आपका स्वागत है! बारिश या फसल से जुड़ा कोई भी सवाल कभी भी पूछें।',
    mr: 'तुमचे स्वागत आहे! पाऊस किंवा पिकाबद्दल कधीही विचारा.',
  },
  bye: {
    en: 'Goodbye! Wishing you a safe and healthy harvest.',
    hi: 'नमस्ते, फिर मिलेंगे! आपकी अच्छी फसल की शुभकामनाएँ।',
    mr: 'पुन्हा भेटूया! तुमच्या चांगल्या पिकासाठी शुभेच्छा.',
  },
  how_are_you: {
    en: 'I am doing well and ready to help! What would you like to know today?',
    hi: 'मैं बिल्कुल ठीक हूँ और मदद के लिए तैयार हूँ! आज आप क्या जानना चाहते हैं?',
    mr: 'मी अगदी ठीक आहे आणि मदतीसाठी तयार आहे! आज तुम्हाला काय जाणून घ्यायचे आहे?',
  },
};

/**
 * Matches pure greetings and short small-talk BEFORE any dashboard query runs,
 * returning null whenever the farmer also included an actual climate/crop question.
 */
export function detectSmallTalkIntent(
  question: string,
  lang: LanguageCode
): SmallTalkMatch | null {
  const normalized = question
    .toLowerCase()
    .replace(/[!?.।,;:]+/g, ' ')
    .replace(/\b(jarvis|sir|ji|mitra|भाई|जी|सर|जार्विस)\b/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) return null;

  if (
    /^(hello|hi|hey|hii|helo|good morning|good afternoon|good evening|namaste|namaskar|namaskaram|suprabhat|shubh sakal|नमस्ते|नमस्कार|हाय|हेलो|हैलो|हॅलो|सुप्रभात|शुभ प्रभात|शुभ सकाळ)$/.test(
      normalized
    )
  ) {
    return {
      intent: 'greeting',
      reply: SMALL_TALK_REPLIES.greeting[lang],
      showOptions: true,
      wave: true,
    };
  }

  if (
    /^(how are you|how r u|how are you doing|kaise ho|kaise hain|aap kaise ho|aap kaise hain|kasa ahes|kase ahat|tumhi kase ahat|कैसे हो|आप कैसे हैं|आप कैसे हो|तुम्ही कसे आहात|कसे आहात|कसा आहेस)$/.test(
      normalized
    )
  ) {
    return {
      intent: 'how_are_you',
      reply: SMALL_TALK_REPLIES.how_are_you[lang],
      showOptions: true,
      wave: false,
    };
  }

  if (
    /^(thanks|thank you|thank u|thx|ty|dhanyawad|dhanyavaad|shukriya|aabhar|aabhari ahe|धन्यवाद|शुक्रिया|आभार|आभारी आहे|खूप आभारी आहे)$/.test(
      normalized
    )
  ) {
    return {
      intent: 'thanks',
      reply: SMALL_TALK_REPLIES.thanks[lang],
      showOptions: false,
      wave: true,
    };
  }

  if (
    /^(bye|goodbye|bye bye|good night|see you|alvida|fir milenge|punha bhetu|निरोप|अलविदा|बाय|फिर मिलेंगे|पुन्हा भेटू|पुन्हा भेटूया)$/.test(
      normalized
    )
  ) {
    return {
      intent: 'bye',
      reply: SMALL_TALK_REPLIES.bye[lang],
      showOptions: false,
      wave: true,
    };
  }

  return null;
}

export interface LocalNavMatch {
  intent: 'open_page' | 'show_layer';
  page: PageId;
  section: SectionId;
  layer: MapLayerKey | null;
  scope: 'india' | 'maharashtra' | null;
  reply: string;
}

const LAYER_SPOKEN_NAMES: Record<MapLayerKey, Record<LanguageCode, string>> = {
  rainfall: { en: 'rainfall', hi: 'बारिश', mr: 'पाऊस' },
  soilMoisture: { en: 'soil moisture', hi: 'मिट्टी नमी', mr: 'जमिनीचा ओलावा' },
  groundwater: { en: 'groundwater', hi: 'भूजल', mr: 'भूजल' },
  reservoir: { en: 'reservoir', hi: 'बांध', mr: 'धरण साठा' },
  heat: { en: 'heat', hi: 'गर्मी', mr: 'उष्णता' },
  combinedRisk: { en: 'combined risk', hi: 'संयुक्त जोखिम', mr: 'एकत्रित धोका' },
};

const PAGE_SPOKEN_NAMES: Record<PageId, Record<LanguageCode, string>> = {
  overview: { en: 'Dashboard overview', hi: 'डैशबोर्ड', mr: 'डॅशबोर्ड' },
  enso: { en: 'Pacific El Niño chart', hi: 'प्रशांत अल नीनो ग्राफ', mr: 'प्रशांत एल निनो आलेख' },
  'rainfall-temp': { en: 'Rainfall and Temperature chart', hi: 'बारिश और तापमान ग्राफ', mr: 'पाऊस आणि तापमान आलेख' },
  'india-map': { en: 'India Drought Map', hi: 'भारत सूखा नक्शा', mr: 'भारत दुष्काळ नकाशा' },
  maharashtra: { en: 'Maharashtra and Nagpur view', hi: 'महाराष्ट्र नक्शा', mr: 'महाराष्ट्र नकाशा' },
  planner: { en: 'Lead-Time Planner', hi: 'माह-वार योजना', mr: 'महिनावार नियोजन' },
  simulator: { en: 'Crop Switch Simulator', hi: 'फसल बदलाव सिम्युलेटर', mr: 'पीक बदल सिम्युलेटर' },
  ranking: { en: 'State Ranking', hi: 'राज्य रैंकिंग', mr: 'राज्य क्रमवारी' },
  advisory: { en: 'Government Advisory', hi: 'सरकारी सलाह', mr: 'सरकारी सल्ला' },
  'expert-room': { en: 'Expert Discussion Room', hi: 'वैज्ञानिक कक्ष', mr: 'शास्त्रज्ञ कक्ष' },
  summary: { en: 'Farmer Summary', hi: 'किसान सारांश', mr: 'शेतकरी सारांश' },
  pipeline: { en: 'How It Works pipeline', hi: 'कार्यप्रणाली', mr: 'कार्यप्रणाली' },
  validation: { en: 'Model Validation', hi: 'मॉडल जांच', mr: 'मॉडेल पडताळणी' },
  whatsapp: { en: 'Alert Bot preview', hi: 'अलर्ट बॉट', mr: 'अलर्ट बॉट' },
  sources: { en: 'Data Sources', hi: 'डेटा स्रोत', mr: 'डेटा स्रोत' },
};

/**
 * Matches direct UI commands ("open drought map", "show groundwater layer",
 * "नक्शा दिखाओ", "भूजल परत दाखवा") for instant local response with pre-cached audio
 * and zero Gemini latency. Returns null for analytical or full-detail questions.
 */
export function detectLocalNavigationIntent(
  question: string,
  lang: LanguageCode
): LocalNavMatch | null {
  const q = question.toLowerCase().replace(/[!?.,।]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!q || isFullDetailQuestion(q)) return null;

  // Reject analytical questions ("what is", "why", "how", "compare", "probability", "क्या है", "कैसे")
  if (
    /\b(what|why|how|when|which|compare|explain|effect|chance|probability|predict|forecast|should i|kya|kaise|kyon|kitna|batao|काय|का|कसे|किती)\b/i.test(
      q
    )
  ) {
    return null;
  }

  const isCommandVerb =
    /\b(open|show|view|go to|switch to|display|khole|kholo|dikhao|dikhaiye|खोलो|खोलें|दिखाओ|दिखाइए|उघडा|दाखवा)\b/i.test(
      q
    );
  const wordCount = q.split(' ').length;
  if (!isCommandVerb && wordCount > 4) return null;

  const isMh = /\b(maharashtra|nagpur)\b|महाराष्ट्र|नागपुर|नागपूर/i.test(q);
  const layer: MapLayerKey | null = /groundwater|borewell|भूजल/i.test(q)
    ? 'groundwater'
    : /soil|moisture|मिट्टी|ओलावा/i.test(q)
      ? 'soilMoisture'
      : /reservoir|dam|बांध|धरण/i.test(q)
        ? 'reservoir'
        : /heat|temp|गर्मी|उष्ण/i.test(q)
          ? 'heat'
          : /rain|बारिश|पाऊस/i.test(q)
            ? 'rainfall'
            : /combined|drought|सूखा|दुष्काळ/i.test(q) && /layer|परत|थर/i.test(q)
              ? 'combinedRisk'
              : null;

  if (layer && (/layer|map|परत|थर|नक्शा|नकाशा|show|dikhao|दाखवा|दिखाओ/i.test(q) || wordCount <= 3)) {
    const page: PageId = isMh ? 'maharashtra' : 'india-map';
    const layerLabel = LAYER_SPOKEN_NAMES[layer][lang];
    const reply =
      lang === 'hi'
        ? `${layerLabel} परत दिखा रहा हूँ।`
        : lang === 'mr'
          ? `${layerLabel} थर दाखवत आहे.`
          : `Showing ${layerLabel} layer now.`;
    return {
      intent: 'show_layer',
      page,
      section: 'map',
      layer,
      scope: isMh ? 'maharashtra' : 'india',
      reply,
    };
  }

  let matched: { page: PageId; section: SectionId; scope: 'india' | 'maharashtra' | null } | null =
    null;
  if (/drought map|india map|सूखा नक्शा|भारत नक्शा|दुष्काळ नकाशा|नक्शा|नकाशा/i.test(q)) {
    matched = isMh
      ? { page: 'maharashtra', section: 'map', scope: 'maharashtra' }
      : { page: 'india-map', section: 'map', scope: 'india' };
  } else if (/maharashtra|nagpur|महाराष्ट्र|नागपुर|नागपूर/i.test(q)) {
    matched = { page: 'maharashtra', section: 'map', scope: 'maharashtra' };
  } else if (/planner|योजना|नियोजन/i.test(q)) {
    matched = { page: 'planner', section: 'planner', scope: null };
  } else if (/simulator|crop switch|फसल|पीक/i.test(q)) {
    matched = { page: 'simulator', section: 'simulator', scope: null };
  } else if (/ranking|रैंकिंग|क्रमवारी/i.test(q)) {
    matched = { page: 'ranking', section: 'ranking', scope: null };
  } else if (/advisory|imd|icar|kvk|सलाह|सल्ला/i.test(q)) {
    matched = { page: 'advisory', section: 'advisory', scope: null };
  } else if (/expert|scientist|वैज्ञानिक|शास्त्रज्ञ/i.test(q)) {
    matched = { page: 'expert-room', section: 'expert-room', scope: null };
  } else if (/summary|सारांश/i.test(q)) {
    matched = { page: 'summary', section: 'summary', scope: null };
  } else if (/enso|pacific|el nino|प्रशांत|अल नीनो|एल निनो/i.test(q)) {
    matched = { page: 'enso', section: 'enso', scope: null };
  } else if (/overview|home|dashboard|डैशबोर्ड|मुख्य/i.test(q)) {
    matched = { page: 'overview', section: 'summary', scope: null };
  }

  if (!matched || (!isCommandVerb && wordCount > 3)) return null;

  const pageLabel = PAGE_SPOKEN_NAMES[matched.page][lang];
  const reply =
    lang === 'hi'
      ? `${pageLabel} खोल रहा हूँ।`
      : lang === 'mr'
        ? `${pageLabel} उघडत आहे.`
        : `Opening ${pageLabel} now.`;

  return {
    intent: 'open_page',
    page: matched.page,
    section: matched.section,
    layer: matched.section === 'map' ? 'combinedRisk' : null,
    scope: matched.scope,
    reply,
  };
}

export function isFullDetailQuestion(question: string): boolean {
  const q = question.toLowerCase();
  return /tell me everything|full detail|full details|complete briefing|what is the effect|what are the effects|everything about|all details|explain everything|explain fully|in detail|el nino|el niño|pacific|nino 3\.4|my region|i am from|i'm from|सब कुछ|पूरी जानकारी|पूरा विवरण|क्या असर|विस्तार से|पूरा समझाओ|अल नीनो|एल निनो|प्रशांत|मेरा क्षेत्र|सविस्तर|संपूर्ण माहिती|काय परिणाम|पूर्ण माहिती|माझा भाग/.test(
    q
  );
}

export function detectLocationFromQuestion(question: string): DetectedLocationResult {
  const qLower = question.toLowerCase();

  let district: RegionMetrics | null = null;
  for (const d of MH_DISTRICTS) {
    const cleanName = d.name.split('(')[0].trim().toLowerCase();
    if (cleanName && qLower.includes(cleanName)) {
      district = d;
      break;
    }
  }
  if (!district) {
    for (const [alias, id] of Object.entries(DISTRICT_ALIASES)) {
      if (qLower.includes(alias)) {
        district = MH_DISTRICTS.find((d) => d.id === id) ?? null;
        if (district) break;
      }
    }
  }

  let state: RegionMetrics | null = district
    ? ALL_STATES.find((s) => s.id === 'MH') ?? null
    : null;

  if (!state) {
    for (const s of ALL_STATES) {
      const cleanName = s.name.split('(')[0].trim().toLowerCase();
      if (cleanName && qLower.includes(cleanName)) {
        state = s;
        break;
      }
    }
  }
  if (!state) {
    for (const [alias, id] of Object.entries(STATE_ALIASES)) {
      if (qLower.includes(alias)) {
        state = ALL_STATES.find((s) => s.id === id) ?? null;
        if (state) break;
      }
    }
  }

  // Extract explicit "from X" / "in X" / "X में" unknown district when not in MH_DISTRICTS
  let requestedDistrictName: string | null = district ? district.name : null;
  let hasDistrictData = Boolean(district);

  if (!district) {
    const enMatch = question.match(/(?:from|in|about)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)/);
    if (enMatch) {
      const candidate = enMatch[1].trim();
      const stateNameClean = state?.name.split('(')[0].trim().toLowerCase();
      if (
        candidate.toLowerCase() !== stateNameClean &&
        !/^(india|el\s*nino|monsoon|drought|crop|cotton|nagpur)$/i.test(candidate)
      ) {
        requestedDistrictName = candidate;
        hasDistrictData = false;
      }
    }
  }

  return {
    state,
    district,
    requestedDistrictName,
    hasDistrictData,
  };
}

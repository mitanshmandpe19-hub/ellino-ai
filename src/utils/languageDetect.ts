import type { LanguageCode } from '../types/climate';

const MARATHI_DEVANAGARI_RE =
  /(ळ|आहे|आहेत|नाही|कसे|कधी|करावे|करावी|पाऊस|पावसा|शेतकरी|नागपूर|पीक|पिके|शेती|तुम्ही|सांगा|कोणते|धरण|ओलावा|हवामान|पेरणी|पाणीसाठा|आहात|आभारी|पुन्हा भेटू|निरोप|शुभ सकाळ|कसा आहेस|नियोजन|उघडा|दाखवा|नकाशा|थर|सल्ला|क्रमवारी|दुष्काळ)/;

const HINDI_EXPLICIT_DEVANAGARI_RE = /(कैसे|हैं|हूँ|क्या|नमस्ते|शुक्रिया|धन्यवाद|अलविदा)/;

const DEVANAGARI_RE = /[\u0900-\u097F]/;

const ROMAN_MARATHI_RE =
  /\b(aahe|ahe|aahet|kasa|kase|kadhi|paus|pavsa|sheti|shetkari|pik|pike|karave|karavi|sanga|kuthla|kuthle|konta|konte|nagpurche|nagpurmadhe|perni|olava|dharan|tur|harbhara|namaskar|aabhari|punha bhetu)\b/i;

const ROMAN_HINDI_RE =
  /\b(kya|kaise|kaisa|kab|barish|baarish|fasal|fasle|kheti|kisan|kisaan|batao|bataiye|chahiye|paani|kapas|gehu|chana|mausam|nahi|nahin|hai|hain|hum|mera|meri|mein|kaun|konsi|kaunsi|kitna|kitni|sukha|sookha|samjhao|dekho|bata|boye|bowai|sinchai|namaste|dhanyawad|dhanyavaad|shukriya|alvida)\b/i;

const ENGLISH_HINT_RE =
  /\b(hello|hi|hey|good morning|good afternoon|good evening|thanks|thank you|bye|goodbye|how are you|what|when|where|how|which|why|should|show|explain|tell|rain|rainfall|crop|crops|drought|map|weather|forecast|planner|simulator|advisory|validation|pipeline|sources|water|soil|reservoir|status)\b/i;

export function detectMessageLanguage(
  text: string,
  selectedChip: LanguageCode
): LanguageCode {
  const trimmed = text.trim();
  if (!trimmed) return selectedChip;

  if (DEVANAGARI_RE.test(trimmed)) {
    if (MARATHI_DEVANAGARI_RE.test(trimmed)) return 'mr';
    if (HINDI_EXPLICIT_DEVANAGARI_RE.test(trimmed)) return 'hi';
    if (/नमस्कार/.test(trimmed)) return 'mr';
    return 'hi';
  }

  if (ROMAN_MARATHI_RE.test(trimmed)) {
    return 'mr';
  }

  if (ROMAN_HINDI_RE.test(trimmed)) {
    return 'hi';
  }

  if (ENGLISH_HINT_RE.test(trimmed)) {
    return 'en';
  }

  return selectedChip;
}

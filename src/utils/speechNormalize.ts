import type { LanguageCode } from '../types/climate';

const ONES_EN = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen',
  'seventeen', 'eighteen', 'nineteen',
];
const TENS_EN = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

export function numberToEnglishWords(raw: string): string {
  const num = Number(raw);
  if (!Number.isFinite(num)) return raw;
  if (raw.includes('.')) {
    const [whole, frac] = raw.split('.');
    const wholeWords = numberToEnglishWords(whole);
    const fracWords = frac
      .split('')
      .map((d) => ONES_EN[Number(d)] ?? d)
      .join(' ');
    return `${wholeWords} point ${fracWords}`;
  }
  const n = Math.trunc(Math.abs(num));
  const prefix = num < 0 ? 'minus ' : '';
  if (n < 20) return `${prefix}${ONES_EN[n]}`;
  if (n < 100) {
    const t = TENS_EN[Math.floor(n / 10)];
    const o = n % 10;
    return `${prefix}${o === 0 ? t : `${t}-${ONES_EN[o]}`}`;
  }
  if (n < 1000) {
    const h = ONES_EN[Math.floor(n / 100)];
    const rem = n % 100;
    return `${prefix}${rem === 0 ? `${h} hundred` : `${h} hundred ${numberToEnglishWords(String(rem))}`}`;
  }
  return raw;
}

/**
 * Strips emojis, markdown formatting, bullets, and stray symbols so speech
 * flows naturally without awkward punctuation or symbol readouts.
 */
export function stripMarkdownAndSymbols(text: string): string {
  return text
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/[*_`~#>•|]/g, ' ')
    .replace(/^\s*[-–—]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const LATIN_DIGRAPH_DEVANAGARI: Array<[RegExp, string]> = [
  [/sh/gi, 'श'],
  [/ch/gi, 'च'],
  [/th/gi, 'थ'],
  [/dh/gi, 'ध'],
  [/ph/gi, 'फ'],
  [/bh/gi, 'भ'],
  [/kh/gi, 'ख'],
  [/gh/gi, 'घ'],
  [/jh/gi, 'झ'],
  [/oo/gi, 'उ'],
  [/ee/gi, 'ई'],
  [/ai/gi, 'ऐ'],
  [/au/gi, 'औ'],
  [/aa/gi, 'आ'],
];

const LATIN_CHAR_DEVANAGARI: Record<string, string> = {
  a: 'अ', b: 'ब', c: 'क', d: 'ड', e: 'ए', f: 'फ', g: 'ग', h: 'ह',
  i: 'इ', j: 'ज', k: 'क', l: 'ल', m: 'म', n: 'न', o: 'ओ', p: 'प',
  q: 'क', r: 'र', s: 'स', t: 'त', u: 'उ', v: 'व', w: 'व', x: 'क्स',
  y: 'य', z: 'ज',
};

const LATIN_LETTER_SPOKEN_DEVANAGARI: Record<string, string> = {
  a: 'ए', b: 'बी', c: 'सी', d: 'डी', e: 'ई', f: 'एफ', g: 'जी', h: 'एच',
  i: 'आई', j: 'जे', k: 'के', l: 'एल', m: 'एम', n: 'एन', o: 'ओ', p: 'पी',
  q: 'क्यू', r: 'आर', s: 'एस', t: 'टी', u: 'यू', v: 'वी', w: 'डब्ल्यू',
  x: 'एक्स', y: 'वाय', z: 'जेड',
};

/**
 * Converts any remaining Roman/Latin tokens inside Hindi or Marathi sentences into
 * pure Devanagari so neural voices never switch phoneme engines mid-sentence.
 */
export function convertMixedLatinToDevanagari(text: string): string {
  return text.replace(/[A-Za-z]+/g, (token) => {
    if (token.length <= 3 && token === token.toUpperCase()) {
      return token
        .toLowerCase()
        .split('')
        .map((c) => LATIN_LETTER_SPOKEN_DEVANAGARI[c] ?? c)
        .join(' ');
    }
    let out = token.toLowerCase();
    for (const [re, rep] of LATIN_DIGRAPH_DEVANAGARI) {
      out = out.replace(re, rep);
    }
    return out
      .split('')
      .map((ch) => LATIN_CHAR_DEVANAGARI[ch] ?? ch)
      .join('');
  });
}

function replaceCommonTermsDevanagari(text: string, lang: 'hi' | 'mr'): string {
  const isHi = lang === 'hi';
  return text
    .replace(/El\s*Ni[ñn]o/gi, isHi ? 'अल नीनो' : 'एल निनो')
    .replace(/La\s*Ni[ñn]a/gi, isHi ? 'ला नीना' : 'ला निना')
    .replace(/Ni[ñn]o\s*3\.4/gi, isHi ? 'नीनो तीन दशमलव चार' : 'निनो तीन पूर्णांक चार')
    .replace(/\bIMD\b/gi, isHi ? 'आई एम डी मौसम विभाग' : 'आय एम डी हवामान विभाग')
    .replace(/\bICAR\b/gi, isHi ? 'आई सी ए आर' : 'आय सी ए आर')
    .replace(/\bKVK\b/gi, isHi ? 'कृषि विज्ञान केंद्र' : 'कृषी विज्ञान केंद्र')
    .replace(/\bNOAA\b/gi, 'नोआ')
    .replace(/\bNASA\s*POWER\b/gi, 'नासा पावर')
    .replace(/\bCGWB\b/gi, isHi ? 'केंद्रीय भूजल बोर्ड' : 'केंद्रीय भूजल मंडळ')
    .replace(/\bCWC\b/gi, 'केंद्रीय जल आयोग')
    .replace(/\bBBF\b/gi, isHi ? 'बी बी एफ मेड़ नाली' : 'बी बी एफ सरी वरंबा')
    .replace(/\bJS-?9305\b/gi, isHi ? 'जे एस तियानवे शून्य पांच' : 'जे एस त्र्याण्णव शून्य पाच')
    .replace(/\bScikit-?learn\b/gi, isHi ? 'मशीन लर्निंग मॉडल' : 'मशीन लर्निंग मॉडेल')
    .replace(/\bENSO\b/gi, 'एन्सो')
    .replace(/\bNagpur\b/gi, isHi ? 'नागपुर' : 'नागपूर')
    .replace(/\bMaharashtra\b/gi, 'महाराष्ट्र')
    .replace(/\bKarnataka\b/gi, 'कर्नाटक')
    .replace(/\bTelangana\b/gi, 'तेलंगाना')
    .replace(/\bKerala\b/gi, 'केरल')
    .replace(/\bAssam\b/gi, 'असम')
    .replace(/\bCotton\b/gi, isHi ? 'कपास' : 'कापूस')
    .replace(/\bSoybean\b/gi, 'सोयाबीन')
    .replace(/\bPigeon\s*Pea\b/gi, 'तूर')
    .replace(/\bChickpea\b/gi, isHi ? 'चना' : 'हरभरा')
    .replace(/\bMonsoon\b/gi, isHi ? 'मानसून' : 'मान्सून')
    .replace(/\bRabi\b/gi, 'रबी')
    .replace(/\bKharif\b/gi, 'खरीफ')
    .replace(/([+-]?\d+(?:\.\d+)?)\s*°\s*C\b/gi, (_m, n) =>
      isHi ? `${n.replace('+', '')} डिग्री सेल्सियस` : `${n.replace('+', '')} अंश सेल्सिअस`
    )
    .replace(/([+-]?\d+(?:\.\d+)?)\s*%/g, (_m, n) =>
      isHi ? `${n.replace('+', '')} प्रतिशत` : `${n.replace('+', '')} टक्के`
    )
    .replace(/(\d+(?:\.\d+)?)\s*(?:mm|मिमी)\b/gi, (_m, n) => `${n} मिलीमीटर`);
}

export function prepareTextForSpeech(text: string, language: LanguageCode): string {
  let out = stripMarkdownAndSymbols(text);

  if (language === 'en') {
    out = out
      .replace(/El\s*Niño/gi, 'El Neenyo')
      .replace(/La\s*Niña/gi, 'La Neenya')
      .replace(/Niño\s*3\.4/gi, 'Neenyo three point four')
      .replace(/\bIMD\b/g, 'I M D, India Meteorological Department')
      .replace(/\bICAR\b/g, 'I C A R, Indian Council of Agricultural Research')
      .replace(/\bKVK\b/g, 'K V K, Krishi Vigyan Kendra')
      .replace(/\bNOAA\b/g, 'No-uh, N O A A')
      .replace(/\bCGWB\b/g, 'Central Ground Water Board')
      .replace(/\bCWC\b/g, 'Central Water Commission')
      .replace(/\bNASA POWER\b/gi, 'Nasa Power')
      .replace(/\bBBF\b/g, 'broad-bed furrow')
      .replace(/\bJS-9305\b/g, 'J S 93 05')
      .replace(/([+-]?\d+(?:\.\d+)?)\s*°\s*C\b/gi, (_m, n) => {
        const s = n.startsWith('+') ? 'plus ' : n.startsWith('-') ? 'minus ' : '';
        return `${s}${numberToEnglishWords(n.replace(/^[+-]/, ''))} degrees Celsius`;
      })
      .replace(/([+-]?\d+(?:\.\d+)?)\s*%/g, (_m, n) => {
        const s = n.startsWith('+') ? 'plus ' : n.startsWith('-') ? 'minus ' : '';
        return `${s}${numberToEnglishWords(n.replace(/^[+-]/, ''))} percent`;
      })
      .replace(/(\d+(?:\.\d+)?)\s*mm\b/gi, (_m, n) => `${numberToEnglishWords(n)} millimetres`)
      .replace(/\b(\d{1,3}(?:\.\d+)?)\b/g, (n) => numberToEnglishWords(n));
  } else {
    out = convertMixedLatinToDevanagari(replaceCommonTermsDevanagari(out, language));
  }

  return out.replace(/\s+/g, ' ').trim();
}

/**
 * Splits spoken text cleanly into individual sentences without breaking on decimals.
 */
export function splitIntoSentences(text: string): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const rawParts = cleaned.split(/(?<=[।!?]|\.(?!\d))\s+/);
  return rawParts.map((s) => s.trim()).filter((s) => s.length > 0);
}

function normalizeForEchoComparison(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Returns true if the recognized speech matches or closely overlaps Jarvis's own
 * recent utterances (including "Do you want to know anything else?") so he never answers himself.
 */
export function isEchoOfJarvisSpeech(recognized: string, recentSpoken: string[]): boolean {
  const recNorm = normalizeForEchoComparison(recognized);
  if (!recNorm || recNorm.length < 2) return true;

  const recWords = recNorm.split(' ').filter(Boolean);
  for (const prev of recentSpoken) {
    const prevNorm = normalizeForEchoComparison(prev);
    if (!prevNorm) continue;
    if (recNorm === prevNorm) return true;
    // Only reject substring/overlap echoes when BOTH strings substantially match in length/words,
    // so short repeat farmer questions sharing topic keywords ("Pacific Ocean El Nino") are NEVER blocked!
    if (recNorm.length >= 18 && prevNorm.includes(recNorm)) return true;

    const prevWords = prevNorm.split(' ').filter(Boolean);
    const prevWordSet = new Set(prevWords);
    const hits = recWords.filter((w) => prevWordSet.has(w)).length;
    if (
      recWords.length >= 4 &&
      prevWords.length >= 4 &&
      hits / recWords.length >= 0.8 &&
      hits / prevWords.length >= 0.55
    ) {
      return true;
    }
  }
  return false;
}

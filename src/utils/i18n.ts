import type { LanguageCode, MapLayerKey, PageId, SectionId } from '../types/climate';

export const LANGUAGE_LABELS: Record<LanguageCode, { label: string; native: string; speechLang: string }> = {
  en: { label: 'English', native: 'English', speechLang: 'en-IN' },
  hi: { label: 'Hindi', native: 'हिन्दी', speechLang: 'hi-IN' },
  mr: { label: 'Marathi', native: 'मराठी', speechLang: 'mr-IN' },
};

export const PAGE_TITLES: Record<PageId, string> = {
  overview: 'Overview',
  enso: 'Pacific El Niño',
  'rainfall-temp': 'India Rainfall & Temp',
  'india-map': 'Drought Map',
  maharashtra: 'Maharashtra & Nagpur',
  planner: 'Lead-Time Planner',
  simulator: 'Crop Switch Simulator',
  ranking: 'State Ranking',
  pipeline: 'How It Works',
  validation: 'Model Validation',
  advisory: 'Govt Advisory',
  'expert-room': 'Expert Room',
  summary: 'Farmer Summary',
  whatsapp: 'WhatsApp / SMS Bot',
  sources: 'Data Sources',
};

export const SECTION_LABELS: Record<SectionId, Record<LanguageCode, string>> = {
  summary: { en: 'Farmer Summary', hi: 'किसान सारांश', mr: 'शेतकरी सारांश' },
  enso: { en: 'Pacific El Niño', hi: 'अल नीनो', mr: 'एल निनो' },
  map: { en: 'Drought Map', hi: 'सूखा मानचित्र', mr: 'दुष्काळ नकाशा' },
  ranking: { en: 'India Weather & Ranking', hi: 'मौसम रैंकिंग', mr: 'हवामान क्रमवारी' },
  planner: { en: 'Lead-Time Planner', hi: 'माह-वार योजना', mr: 'महिनावार नियोजन' },
  simulator: { en: 'Crop Switch', hi: 'फसल बदलाव', mr: 'पीक बदल' },
  advisory: { en: 'Govt Advisory', hi: 'सरकारी सलाह', mr: 'सरकारी सल्ला' },
  'expert-room': { en: 'Expert Room', hi: 'वैज्ञानिक कक्ष', mr: 'शास्त्रज्ञ कक्ष' },
};

export const MAP_LAYER_META: Record<
  MapLayerKey,
  { label: string; unit: string; description: string; lowGood: boolean }
> = {
  rainfall: {
    label: 'Rainfall',
    unit: '% vs normal',
    description: 'Seasonal monsoon departure relative to each region’s own 30-year normal.',
    lowGood: false,
  },
  soilMoisture: {
    label: 'Soil Moisture',
    unit: '% available',
    description: 'Root-zone available soil moisture index for Kharif germination.',
    lowGood: false,
  },
  groundwater: {
    label: 'Groundwater',
    unit: '/100 stress',
    description: 'Aquifer recharge lag & open-well/borewell drawdown pressure.',
    lowGood: true,
  },
  reservoir: {
    label: 'Reservoir',
    unit: '% storage',
    description: 'Current basin dam storage vs historical seasonal average.',
    lowGood: false,
  },
  heat: {
    label: 'Heat',
    unit: '/100 stress',
    description: 'Pre-monsoon & dry-break maximum temperature stress index.',
    lowGood: true,
  },
  combinedRisk: {
    label: 'Combined Risk',
    unit: '/100 score',
    description: 'Composite El Niño agricultural hazard combining rain, heat & water.',
    lowGood: true,
  },
};

export const QUICK_QUESTIONS: Record<LanguageCode, Array<{ label: string; question: string }>> = {
  en: [
    { label: 'Explain Nagpur forecast', question: 'What is the rainfall and crop forecast for Nagpur?' },
    { label: 'Cotton vs Pigeon Pea?', question: 'Should I switch from Cotton to Pigeon Pea in Nagpur?' },
    { label: 'Show drought map', question: 'Explain the India Drought Map layers for Maharashtra.' },
    { label: 'When should I sow?', question: 'Explain the Lead-Time Planner sowing schedule.' },
  ],
  hi: [
    { label: 'नागपुर का अनुमान', question: 'नागपुर में बारिश और फसल का अनुमान क्या है?' },
    { label: 'कपास से तूर बदलाव?', question: 'क्या कपास की जगह तूर या सोयाबीन लगाना बेहतर है?' },
    { label: 'सूखा नक्शा समझाएं', question: 'भारत सूखा नक्शे में महाराष्ट्र और नागपुर की स्थिति क्या है?' },
    { label: 'बुवाई कब करें?', question: 'नागपुर के लिए बुवाई और सिंचाई योजना बताएं।' },
  ],
  mr: [
    { label: 'नागपूर अंदाज सांगा', question: 'नागपूरमध्ये पाऊस आणि पिकांचा अंदाज काय आहे?' },
    { label: 'कापूस ते तूर बदल?', question: 'नागपूरमध्ये कापसाऐवजी तूर किंवा सोयाबीन लावावे का?' },
    { label: 'दुष्काळ नकाशा', question: 'भारताच्या दुष्काळ नकाशात महाराष्ट्राची स्थिती काय आहे?' },
    { label: 'पेरणी कधी करावी?', question: 'नागपूरसाठी महिनावार पेरणी आणि पाणी नियोजन सांगा.' },
  ],
};

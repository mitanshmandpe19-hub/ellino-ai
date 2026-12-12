export type LanguageCode = 'en' | 'hi' | 'mr';

export type ConfidenceLevel = 'low confidence' | 'medium confidence' | 'high confidence';

export type EnsoPhase = 'El Niño' | 'La Niña' | 'Neutral';

export type MapLayerKey =
  | 'rainfall'
  | 'soilMoisture'
  | 'groundwater'
  | 'reservoir'
  | 'heat'
  | 'combinedRisk';

export type SectionId =
  | 'summary'
  | 'enso'
  | 'map'
  | 'ranking'
  | 'planner'
  | 'simulator'
  | 'advisory'
  | 'expert-room';

export type PageId =
  | 'overview'
  | 'enso'
  | 'rainfall-temp'
  | 'india-map'
  | 'maharashtra'
  | 'planner'
  | 'simulator'
  | 'ranking'
  | 'pipeline'
  | 'validation'
  | 'advisory'
  | 'expert-room'
  | 'summary'
  | 'whatsapp'
  | 'sources';

export interface EnsoYearRecord {
  year: number;
  season: string;
  nino34AnomalyC: number;
  phase: EnsoPhase;
  strength: 'Strong' | 'Moderate' | 'Weak' | 'Neutral';
  indiaMonsoonDeparturePct: number;
  probabilityText: string;
  confidence: ConfidenceLevel;
}

export interface EnsoMonthlyPoint {
  period: string;
  oniC: number;
  thresholdElNino: number;
  thresholdLaNina: number;
  phase: EnsoPhase;
  isForecast?: boolean;
  probabilityText: string;
}

export interface RegionMetrics {
  id: string;
  name: string;
  subLabel: string;
  lat: number;
  lng: number;
  normalRainfallMm: number;
  rainfallDeparturePct: number;
  rainfallProbText: string;
  tempAnomalyC: number;
  heatStressIdx: number;
  heatProbText: string;
  soilMoisturePct: number;
  soilProbText: string;
  groundwaterStressIdx: number;
  groundwaterProbText: string;
  reservoirStoragePct: number;
  reservoirProbText: string;
  combinedRiskScore: number;
  combinedRiskLevel: 'Low' | 'Moderate' | 'High' | 'Severe';
  combinedProbText: string;
  confidence: ConfidenceLevel;
  primaryCrops: string[];
  reservoirNote?: string;
  shortAdvisory: string;
}

export interface LeadTimeMonthPlan {
  month: string;
  seasonStage: string;
  rainOutlookProb: string;
  tempOutlookProb: string;
  cropFocus: string;
  sowingAction: string;
  irrigationAction: string;
  riskTag: 'Low' | 'Moderate' | 'High';
  waterNeedMm: number;
  expectedRainMm: number;
}

export interface CropSwitchOption {
  id: string;
  currentCrop: string;
  recommendedCrop: string;
  variety: string;
  waterSavedPct: number;
  survivalProbElNino: number;
  survivalProbText: string;
  currentSurvivalProbElNino: number;
  currentSurvivalText: string;
  expectedNetIncomeInrPerAcre: [number, number];
  currentNetIncomeInrPerAcre: [number, number];
  sowingWindow: string;
  keyPractice: string;
  confidence: ConfidenceLevel;
}

export interface AdvisoryItem {
  id: string;
  agency: 'IMD' | 'ICAR' | 'KVK Nagpur';
  title: string;
  issuedDate: string;
  alertLevel: 'Watch' | 'Advisory' | 'Alert';
  probabilityStatement: string;
  confidence: ConfidenceLevel;
  actions: string[];
}

export interface ScientistMessage {
  id: string;
  author: string;
  role: string;
  institution: string;
  timestamp: string;
  tag: string;
  message: string;
  confidenceAssess: string;
}

export interface HumanApprovedSummary {
  approvedBy: string;
  designation: string;
  approvedAt: string;
  status: 'Human-Approved' | 'Under Review';
  consensusHeadline: string;
  probabilityStatement: string;
  keyAdjustments: string[];
}

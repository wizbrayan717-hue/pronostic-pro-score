export type RiskCategory = 'SAFE' | 'MOYEN' | 'RISQUE';
export type AviatorTourColor = 'VERT' | 'ROSE' | 'VIOLET' | 'BLEU';

export interface ObservationRecord {
  id: string;
  timeHM: string;
  multiplier: number;
  createdAt: number;
  source: 'calcul' | 'manuel' | 'import';
}

export interface CategoryStats {
  key: RiskCategory;
  label: string;
  rangeLabel: string;
  description: string;
  count: number;
  percentage: number;
}

export type TourPaceMode = 'NORMAL_2' | 'NORMAL_3' | 'RAFALE_4';
export type TargetRiskLevel = 'ASSURE' | 'MODERE' | 'RISQUE_REDUIT';
export type TargetTierStatus = 'PRIORITAIRE' | 'PRUDENT' | 'REDUIT' | 'EXTREME';
export type SafeTargetMode = 'HIGH_X10' | 'CLASSIQUE';
export type PreEntryZone = 'NONE' | 'BLEU_LT_2' | 'NORMAL_2_4' | 'PRUDENT_4_8' | 'STOP_GT_8';

export interface PreEntryGuidance {
  zone: PreEntryZone;
  status: 'INFO' | 'SKIP_RAFALE' | 'NORMAL' | 'PRUDENT' | 'SKIP_BIG_HIT';
  badgeLabel: string;
  actionTitle: string;
  detailText: string;
  skipBleuCount?: number;
}

export interface TargetMultiplierTier {
  label: string; // e.g. "x10+", "Rose +40x", "Vert +50x"
  title: string; // e.g. "Gros Rose / Vert"
  targetMultiplier: number; // 10, 40, 50, 100, 1000
  observedCount: number;
  observedPct: number | null; // null if no observations recorded
  theoreticalPct: number; // Honest RNG baseline (approx 97 / target)
  dynamicSignalPct?: number; // Varies per offset, tour color, and nearby obs
  status?: TargetTierStatus;
  riskNote: string;
}

export interface DynamicTargetRecommendation {
  level: TargetRiskLevel;
  badgeLabel: string;
  primaryTargetMultiplier: number;
  backupTargetMultiplier: number;
  grosCoteLabel: string;
  reasonText: string;
  stakeAdvice: string;
  isScaledFromObservations: boolean;
  nearbyMaxMultiplier: number | null;
}

export interface MinuteTourSlot {
  tourNumber: 1 | 2 | 3 | 4;
  approxSecondStart: number;
  approxSecondEnd: number;
  timeWindowHMS: string;
  isTargetSlot: boolean;
  role: 'GROS_COTE' | 'PREPARATION' | 'SECURITE' | 'EVITER_RAFALE';
  roleLabel: string;
  signalPct: number;
}

export interface MinuteTourAnalysis {
  paceMode: TourPaceMode;
  toursInMinute: 2 | 3 | 4;
  targetTourNumber: 1 | 2 | 3 | 4;
  paceLabel: string;
  summaryText: string;
  slots: MinuteTourSlot[];
}

export interface OffsetPredictionBox {
  offsetMinutes: number;
  label: string; // e.g. "+3mn"
  predictedTimeHM: string; // e.g. "12:04"
  predictedTimeHMS: string; // e.g. "12:04:38"
  predictedSecond: number; // e.g. 38
  tourColor: AviatorTourColor; // VERT | ROSE | VIOLET | BLEU
  tourPct: number; // >=95 VERT, 80-94.9 ROSE, 50-79.9 VIOLET, <=49.9 BLEU
  bleuSkipCount?: number; // Number of BLEU rounds to skip during a rafale (BLEU only)
  minimumSafeMultiplier: number; // e.g. 2.40 or 2.50
  minimumSafePct: number;
  moyenSafeMultiplier: number;
  moyenSafePct: number;
  risqueMultiplier: number;
  risquePct: number;
  confidenceIndex: number; // up to 99.8
  isBestOffset: boolean;
  entryWindowStartHMS?: string;
  entryWindowEndHMS?: string;
  timeCorrectionSec?: number;
  antiLossTip?: string;
  targetTiers?: TargetMultiplierTier[];
  dynamicTarget?: DynamicTargetRecommendation;
  minuteTourAnalysis?: MinuteTourAnalysis;
  safeTargetMode?: SafeTargetMode;
  isNoEntryRafale?: boolean;
  recommendedSkipBleuCount?: number;
  minTheoreticalPct?: number;
  moyenTheoreticalPct?: number;
  risqueTheoreticalPct?: number;
  nextGoodEntryOffsetMinutes?: number;
  nextGoodEntryTimeHMS?: string;
  nextGoodEntryColor?: AviatorTourColor;
  nextGoodEntryPct?: number;
  isRecoveryEntry?: boolean;
  entryTightStartHMS?: string;
  entryTightEndHMS?: string;
  rafaleStatus?: 'CLEAR' | 'CAUTION' | 'BLOCKED';
  entryCheckTitle?: string;
  entryCheckDetail?: string;
  honest90RefMultiplier?: number;
  multiBaseSynthesis?: MultiBaseSynthesis;
}

export interface MultiBaseFactor {
  label: string;
  aligned: boolean;
  valueLabel: string;
}

export interface MultiBaseSynthesis {
  alignedCount: number;
  totalBases: number;
  combinedScore: number; // 0..99.8 (cycle/base alignment score, NOT guaranteed payout probability)
  verdict: 'FORT' | 'MOYEN' | 'EVITER';
  verdictLabel: string;
  summaryText: string;
  factors: MultiBaseFactor[];
}

export interface AnalysisSnapshot {
  id: string;
  createdAt: number;
  timeHM: string;
  referenceMultiplier: number;
  totalObservations: number;
  timeWindowObservations: number;
  timeWindowExceedCount: number;
  referenceExceedCount: number;
  referenceExceedPct: number | null;
  referenceCategory: RiskCategory;
  categories: {
    safe: CategoryStats;
    moyen: CategoryStats;
    risque: CategoryStats;
  };
  meanMultiplier: number | null;
  medianMultiplier: number | null;
  minMultiplier: number | null;
  maxMultiplier: number | null;
  offsetBoxes: OffsetPredictionBox[];
  bestOffsetMinutes: number;
  timeCorrectionSec?: number;
  safeTargetMode?: SafeTargetMode;
}

export interface BigOddsSlotPrediction {
  slotNumber: 1 | 2 | 3;
  offsetMinutes: number;
  targetTimeHM: string;
  targetTimeHMS: string;
  projectedMin: number;
  projectedMax: number;
  tierLabel: string;
  tourHint: string;
  cadence: 'NORMAL' | 'RAFALE';
  confidencePct: number;
  riskNote: string;
  entryStatus?: 'GO_PRUDENT' | 'AVOID_RISK';
  entryStatusLabel?: string;
  rngBaselineNote?: string;
  windowStartHM?: string;
  windowEndHM?: string;
  windowEndOffsetMinutes?: number;
  windowSpanMinutes?: number;
}

export interface BigOddsWatchResult {
  id: string;
  referenceTimeHM: string;
  referenceMultiplier: number;
  categoryLabel: string;
  summaryText: string;
  slots: BigOddsSlotPrediction[];
  createdAt: number;
}

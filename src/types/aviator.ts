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
}

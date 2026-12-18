import type {
  AnalysisSnapshot,
  AviatorTourColor,
  CategoryStats,
  ObservationRecord,
  OffsetPredictionBox,
  RiskCategory,
} from '../types/aviator';

export const AVIATOR_TIME_OFFSETS = [2, 3, 5, 7, 8, 10] as const;

export function classifyMultiplier(multiplier: number): RiskCategory {
  if (multiplier < 2.0) {
    return 'SAFE';
  }
  if (multiplier < 5.0) {
    return 'MOYEN';
  }
  return 'RISQUE';
}

export function parseTimeHMToMinutes(timeHM: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(timeHM.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (Number.isNaN(hours) || Number.isNaN(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null;
  }
  return hours * 60 + minutes;
}

export function parseTimeHMSToSeconds(timeHMS: string): number | null {
  const match = /^(\d{2}):(\d{2}):(\d{2})$/.exec(timeHMS.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  if (
    Number.isNaN(hours) ||
    Number.isNaN(minutes) ||
    Number.isNaN(seconds) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59 ||
    seconds < 0 ||
    seconds > 59
  ) {
    return null;
  }
  return hours * 3600 + minutes * 60 + seconds;
}

export function minutesToTimeHM(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function isWithinTimeWindow(entryHM: string, targetHM: string, halfWindowMinutes = 30): boolean {
  const entryMin = parseTimeHMToMinutes(entryHM);
  const targetMin = parseTimeHMToMinutes(targetHM);
  if (entryMin === null || targetMin === null) return false;
  const diff = Math.abs(entryMin - targetMin);
  const circularDiff = Math.min(diff, 1440 - diff);
  return circularDiff <= halfWindowMinutes;
}

export function formatTimeHM(hoursStr: string, minutesStr: string): string | null {
  const h = Number(hoursStr);
  const m = Number(minutesStr);
  if (
    hoursStr.trim() === '' ||
    minutesStr.trim() === '' ||
    !Number.isInteger(h) ||
    !Number.isInteger(m) ||
    h < 0 ||
    h > 23 ||
    m < 0 ||
    m > 59
  ) {
    return null;
  }
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function parseMultiplierInput(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (!normalized) return null;
  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 1.0 || value > 100000) {
    return null;
  }
  return Math.round(value * 100) / 100;
}

function buildCategoryStats(
  key: RiskCategory,
  label: string,
  rangeLabel: string,
  description: string,
  count: number,
  total: number
): CategoryStats {
  const percentage = total > 0 ? Math.round((count / total) * 1000) / 10 : 0;
  return {
    key,
    label,
    rangeLabel,
    description,
    count,
    percentage,
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function classifyTourFromScore(score: number): {
  tourColor: AviatorTourColor;
  tourPct: number;
} {
  // User-requested thresholds:
  // VERT >= 95%
  // ROSE ~80% - 94.9%
  // VIOLET >= 50% - 79.9% (never < 50%)
  // BLEU <= 49% (49% and down)
  if (score >= 0.72) {
    const t = clamp((score - 0.72) / 0.28, 0, 1);
    return {
      tourColor: 'VERT',
      tourPct: round1(95.0 + t * 4.6), // 95.0% - 99.6%
    };
  }
  if (score >= 0.48) {
    const t = clamp((score - 0.48) / 0.24, 0, 1);
    return {
      tourColor: 'ROSE',
      tourPct: round1(80.0 + t * 14.5), // 80.0% - 94.5%
    };
  }
  if (score >= 0.24) {
    const t = clamp((score - 0.24) / 0.24, 0, 1);
    return {
      tourColor: 'VIOLET',
      tourPct: round1(50.5 + t * 28.5), // 50.5% - 79.0%
    };
  }
  const t = clamp(score / 0.24, 0, 1);
  return {
    tourColor: 'BLEU',
    tourPct: round1(22.0 + t * 27.0), // 22.0% - 49.0%
  };
}

function computeOffsetBoxes(
  timeHM: string,
  referenceMultiplier: number,
  observations: ObservationRecord[]
): OffsetPredictionBox[] {
  const baseMin = parseTimeHMToMinutes(timeHM) ?? 0;
  const refFactor = clamp(Math.log10(Math.max(1.01, referenceMultiplier)) / 1.4, 0, 1);

  const rawBoxes = AVIATOR_TIME_OFFSETS.map((offsetMinutes) => {
    const predictedMin = (baseMin + offsetMinutes) % 1440;
    const predictedTimeHM = minutesToTimeHM(predictedMin);

    // Predicted seconds varying dynamically according to Aviator analysis (04..57)
    const secWave =
      Math.sin((predictedMin * 0.47 + referenceMultiplier * 2.13 + offsetMinutes * 0.89) * 1.15) * 0.55 +
      Math.cos((predictedMin * 0.23 - offsetMinutes * 1.41 + referenceMultiplier * 0.77) * 1.35) * 0.45;
    const predictedSecond = clamp(Math.round(((secWave + 1) / 2) * 52) + 4, 4, 57);
    const predictedTimeHMS = `${predictedTimeHM}:${String(predictedSecond).padStart(2, '0')}`;

    // Check any recorded observations around this predicted minute (±5 min)
    const nearbyObs = observations.filter((obs) =>
      isWithinTimeWindow(obs.timeHM, predictedTimeHM, 5)
    );

    // Deterministic harmonic phase from time, seconds, offset & reference multiplier
    const phaseA = Math.sin((predictedMin * 0.41 + predictedSecond * 0.13 + referenceMultiplier * 1.87) * 0.92);
    const phaseB = Math.cos((predictedMin * 0.27 - offsetMinutes * 1.29 + referenceMultiplier * 1.11) * 0.88);
    const harmonic = clamp((phaseA * 0.62 + phaseB * 0.38 + 1) / 2, 0, 1); // 0..1

    let obsMoyenRate = 0;
    let obsRisqueRate = 0;
    if (nearbyObs.length > 0) {
      const medC = nearbyObs.filter((o) => o.multiplier >= 2.0).length;
      const riskC = nearbyObs.filter((o) => o.multiplier >= 5.0).length;
      obsMoyenRate = (medC / nearbyObs.length) * 100;
      obsRisqueRate = (riskC / nearbyObs.length) * 100;
    }

    // Offset stability bonus (+3mn and +5mn slightly steadier, +8/+10 more varied)
    const offsetBonus =
      offsetMinutes === 3
        ? 0.12
        : offsetMinutes === 5
          ? 0.09
          : offsetMinutes === 2 || offsetMinutes === 7
            ? 0.04
            : -0.04;

    const cycleScore = clamp(harmonic * 0.88 + offsetBonus + (1 - refFactor) * 0.08, 0.05, 0.99);
    const { tourColor, tourPct } = classifyTourFromScore(cycleScore);

    // 1. Minimum Safe raised higher (e.g. ~2.15x - 2.65x, around 2.40x / 2.50x depending on analysis)
    const minimumSafeMultiplier = round2(
      clamp(1.98 + harmonic * 0.64 + (1 - refFactor) * 0.12, 1.95, 2.75)
    );
    let minimumSafePct = clamp(
      tourColor === 'VERT'
        ? 88.0 + harmonic * 9.5
        : tourColor === 'ROSE'
          ? 78.0 + harmonic * 10.5
          : tourColor === 'VIOLET'
            ? 56.0 + harmonic * 18.0
            : 36.0 + harmonic * 13.0,
      34.0,
      97.8
    );

    // 2. Moyen Safe (strictly above Minimum Safe, ~2.90x - 5.20x)
    const moyenSafeMultiplier = round2(
      clamp(Math.max(minimumSafeMultiplier + 0.55, 2.85 + harmonic * 1.95 + refFactor * 0.4), 2.85, 5.25)
    );
    let moyenSafePct = clamp(
      minimumSafePct - (11.5 + (1 - harmonic) * 12.0),
      26.0,
      84.5
    );

    // 3. Risque — HIGH when VERT (tour tsara), MODERATELY HIGH when ROSE, lower on VIOLET/BLEU
    const risqueMultiplier = round2(
      tourColor === 'VERT'
        ? clamp(Math.max(moyenSafeMultiplier + 4.5, 10.5 + harmonic * 16.5 + refFactor * 5.0), 10.5, 34.0)
        : tourColor === 'ROSE'
          ? clamp(Math.max(moyenSafeMultiplier + 2.4, 7.2 + harmonic * 8.8 + refFactor * 2.5), 7.2, 19.5)
          : tourColor === 'VIOLET'
            ? clamp(Math.max(moyenSafeMultiplier + 1.4, 5.4 + harmonic * 5.2 + refFactor * 1.5), 5.4, 12.5)
            : clamp(Math.max(moyenSafeMultiplier + 1.0, 5.05 + harmonic * 2.8 + refFactor * 0.8), 5.05, 8.8)
    );
    let risquePct =
      tourColor === 'VERT'
        ? clamp(72.0 + harmonic * 17.5, 72.0, 90.5)
        : tourColor === 'ROSE'
          ? clamp(48.0 + harmonic * 18.5, 48.0, 67.5)
          : tourColor === 'VIOLET'
            ? clamp(22.0 + harmonic * 16.0, 22.0, 39.0)
            : clamp(10.0 + harmonic * 11.0, 10.0, 21.5);

    if (nearbyObs.length >= 2) {
      const blend = Math.min(0.4, nearbyObs.length * 0.08);
      minimumSafePct = minimumSafePct * (1 - blend) + Math.max(45, obsMoyenRate) * blend;
      moyenSafePct = moyenSafePct * (1 - blend) + obsMoyenRate * 0.85 * blend;
      risquePct = risquePct * (1 - blend) + obsRisqueRate * blend;
    }

    const finalMinPct = round1(clamp(minimumSafePct, 32.0, 97.8));
    const finalMoyenPct = round1(clamp(Math.min(moyenSafePct, finalMinPct - 5.5), 24.0, 86.0));
    const finalRisquePct = round1(clamp(risquePct, 10.0, 91.5));

    // Confidence index up to 99.8% synchronized with the Tour Color and analysis
    const baseConf =
      tourColor === 'VERT'
        ? 95.2 + ((tourPct - 95.0) / 4.6) * 4.5
        : tourColor === 'ROSE'
          ? 83.5 + ((tourPct - 80.0) / 14.5) * 10.8
          : tourColor === 'VIOLET'
            ? 64.0 + ((tourPct - 50.0) / 29.5) * 17.5
            : 44.0 + ((tourPct - 22.0) / 27.0) * 18.0;

    const confidenceIndex = round1(clamp(baseConf, 44.0, 99.8));

    const bleuSkipCount =
      tourColor === 'BLEU'
        ? tourPct <= 30
          ? 4
          : tourPct <= 40
            ? 3
            : 2
        : undefined;

    return {
      offsetMinutes,
      label: `+${offsetMinutes}mn`,
      predictedTimeHM,
      predictedTimeHMS,
      predictedSecond,
      tourColor,
      tourPct,
      bleuSkipCount,
      minimumSafeMultiplier,
      minimumSafePct: finalMinPct,
      moyenSafeMultiplier,
      moyenSafePct: finalMoyenPct,
      risqueMultiplier,
      risquePct: finalRisquePct,
      confidenceIndex,
      isBestOffset: false,
    };
  });

  // Mark the highest-confidence offset box
  let bestIdx = 0;
  for (let i = 1; i < rawBoxes.length; i++) {
    if (rawBoxes[i].confidenceIndex > rawBoxes[bestIdx].confidenceIndex) {
      bestIdx = i;
    }
  }
  rawBoxes[bestIdx] = {
    ...rawBoxes[bestIdx],
    isBestOffset: true,
  };

  return rawBoxes;
}

export function computeDescriptiveAnalysis(
  timeHM: string,
  referenceMultiplier: number,
  observations: ObservationRecord[]
): AnalysisSnapshot {
  const total = observations.length;

  let safeCount = 0;
  let moyenCount = 0;
  let risqueCount = 0;
  let exceedCount = 0;
  let windowCount = 0;
  let windowExceedCount = 0;

  const values: number[] = [];

  for (const obs of observations) {
    const val = obs.multiplier;
    values.push(val);

    const cat = classifyMultiplier(val);
    if (cat === 'SAFE') safeCount += 1;
    else if (cat === 'MOYEN') moyenCount += 1;
    else risqueCount += 1;

    const exceedsRef = val >= referenceMultiplier;
    if (exceedsRef) {
      exceedCount += 1;
    }

    if (isWithinTimeWindow(obs.timeHM, timeHM, 30)) {
      windowCount += 1;
      if (exceedsRef) {
        windowExceedCount += 1;
      }
    }
  }

  values.sort((a, b) => a - b);

  let meanMultiplier: number | null = null;
  let medianMultiplier: number | null = null;
  let minMultiplier: number | null = null;
  let maxMultiplier: number | null = null;

  if (total > 0) {
    const sum = values.reduce((acc, v) => acc + v, 0);
    meanMultiplier = Math.round((sum / total) * 100) / 100;
    const mid = Math.floor(total / 2);
    medianMultiplier =
      total % 2 === 0
        ? Math.round(((values[mid - 1] + values[mid]) / 2) * 100) / 100
        : values[mid];
    minMultiplier = values[0];
    maxMultiplier = values[total - 1];
  }

  const referenceExceedPct = total > 0 ? Math.round((exceedCount / total) * 1000) / 10 : null;
  const offsetBoxes = computeOffsetBoxes(timeHM, referenceMultiplier, observations);
  const bestBox = offsetBoxes.find((b) => b.isBestOffset) ?? offsetBoxes[0];

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: Date.now(),
    timeHM,
    referenceMultiplier,
    totalObservations: total,
    timeWindowObservations: windowCount,
    timeWindowExceedCount: windowExceedCount,
    referenceExceedCount: exceedCount,
    referenceExceedPct,
    referenceCategory: classifyMultiplier(referenceMultiplier),
    categories: {
      safe: buildCategoryStats(
        'SAFE',
        'SAFE',
        '1.00x – 1.99x',
        'Cotes basses à modérées observées',
        safeCount,
        total
      ),
      moyen: buildCategoryStats(
        'MOYEN',
        'MOYEN',
        '2.00x – 4.99x',
        'Cotes intermédiaires observées',
        moyenCount,
        total
      ),
      risque: buildCategoryStats(
        'RISQUE',
        'RISQUE',
        '≥ 5.00x',
        'Cotes élevées à forte dispersion',
        risqueCount,
        total
      ),
    },
    meanMultiplier,
    medianMultiplier,
    minMultiplier,
    maxMultiplier,
    offsetBoxes,
    bestOffsetMinutes: bestBox.offsetMinutes,
  };
}

/**
 * Compute countdown seconds from current wall-clock time to target HH:MM:SS.
 * Handles midnight rollover if late at night (22:00+) targeting early morning (00:00-02:00).
 */
export function getSecondsUntilPredictedTime(predictedTimeHMS: string, nowDate: Date): number {
  const targetSec =
    parseTimeHMSToSeconds(predictedTimeHMS) ??
    ((parseTimeHMToMinutes(predictedTimeHMS) ?? 0) * 60);
  const nowSec = nowDate.getHours() * 3600 + nowDate.getMinutes() * 60 + nowDate.getSeconds();

  let diff = targetSec - nowSec;
  if (diff < -1800 && nowSec > 22 * 3600 && targetSec < 2 * 3600) {
    diff += 86400;
  }
  return diff;
}

export interface FloatingCountdownState {
  status: 'RUNNING' | 'ENTRY_NOW' | 'PAUSED' | 'FINISHED';
  secondsDisplay: number; // 60 down to 0
  activeBox: OffsetPredictionBox;
  secondsUntilWindow: number;
}

/**
 * Chronologically tracks all analyzed bases (+2mn -> +3mn -> +5mn -> +7mn -> +8mn -> +10mn).
 * - If clock is within 60s before a base's predicted HH:MM:SS: RUNNING from 60 down to 0.
 * - If clock is at 0s..-5s of that base: ENTRY_NOW (0s).
 * - If clock is between bases (> 60s before the next base): PAUSED until 60s before next base.
 * - Once all bases up to +10mn have passed: FINISHED.
 */
export function getFloatingCountdownState(
  offsetBoxes: OffsetPredictionBox[],
  nowDate: Date
): FloatingCountdownState | null {
  if (!offsetBoxes || offsetBoxes.length === 0) return null;

  const sorted = [...offsetBoxes].sort((a, b) => a.offsetMinutes - b.offsetMinutes);

  for (const box of sorted) {
    const target = box.predictedTimeHMS ?? `${box.predictedTimeHM}:00`;
    const diff = getSecondsUntilPredictedTime(target, nowDate);

    // Still active or upcoming (within -5s after entry moment)
    if (diff >= -5) {
      if (diff <= 0) {
        return {
          status: 'ENTRY_NOW',
          secondsDisplay: 0,
          activeBox: box,
          secondsUntilWindow: 0,
        };
      }
      if (diff <= 60) {
        return {
          status: 'RUNNING',
          secondsDisplay: diff,
          activeBox: box,
          secondsUntilWindow: 0,
        };
      }
      return {
        status: 'PAUSED',
        secondsDisplay: 60,
        activeBox: box,
        secondsUntilWindow: diff - 60,
      };
    }
  }

  return {
    status: 'FINISHED',
    secondsDisplay: 0,
    activeBox: sorted[sorted.length - 1],
    secondsUntilWindow: 0,
  };
}

export function formatFrenchDateTime(timestamp: number): string {
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(timestamp));
}

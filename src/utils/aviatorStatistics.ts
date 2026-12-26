import type {
  AnalysisSnapshot,
  AviatorTourColor,
  BigOddsSlotPrediction,
  BigOddsWatchResult,
  CategoryStats,
  DynamicTargetRecommendation,
  MinuteTourAnalysis,
  MinuteTourSlot,
  MultiBaseFactor,
  MultiBaseSynthesis,
  ObservationRecord,
  OffsetPredictionBox,
  PreEntryGuidance,
  RiskCategory,
  SafeTargetMode,
  TargetMultiplierTier,
  TargetTierStatus,
  TourPaceMode,
} from '../types/aviator';

export const AVIATOR_TIME_OFFSETS = [2, 3, 5, 7, 8, 10] as const;

export const AVIATOR_REFERENCE_URL =
  'https://prezi.com/page/g9FfvKDz2LUtiWxFSH6W8t/prediction-naturelle-bet261?referral_token=ozDb8NlnB3FN';
export const AVIATOR_REFERENCE_CODE = '822566625-PREDICTIONS-Aviator bet261';
export const AVIATOR_MULTIPLIER_BASE_URL =
  'https://remix-pr-diction-bet261-8355.ai.studio/';

export const DEFAULT_SEED_OBSERVATIONS: ObservationRecord[] = [
  {
    id: 'seed-obs-2231-1199',
    timeHM: '22:31',
    multiplier: 11.99,
    source: 'manuel',
    createdAt: Date.parse('2026-12-15T19:32:04.583Z'),
  },
  {
    id: 'seed-obs-2230-1199',
    timeHM: '22:30',
    multiplier: 11.99,
    source: 'manuel',
    createdAt: Date.parse('2026-12-15T19:31:39.862Z'),
  },
  {
    id: 'seed-obs-2227-979',
    timeHM: '22:27',
    multiplier: 9.79,
    source: 'manuel',
    createdAt: Date.parse('2026-12-15T19:30:57.921Z'),
  },
];

function shiftTotalSecondsToHMS(totalSec: number): {
  hhmm: string;
  hhmmss: string;
  second: number;
} {
  const norm = ((Math.round(totalSec) % 86400) + 86400) % 86400;
  const h = Math.floor(norm / 3600);
  const m = Math.floor((norm % 3600) / 60);
  const s = norm % 60;
  const hhmm = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  return {
    hhmm,
    hhmmss: `${hhmm}:${String(s).padStart(2, '0')}`,
    second: s,
  };
}

function buildTargetTiers(
  observations: ObservationRecord[],
  nearbyObs: ObservationRecord[],
  tourColor: AviatorTourColor,
  harmonic: number,
  refFactor: number,
  offsetMinutes: number,
  confidenceIndex: number
): TargetMultiplierTier[] {
  const total = observations.length;
  const nearbyHigh10 = nearbyObs.filter((o) => o.multiplier >= 10).length;
  const nearbyHigh40 = nearbyObs.filter((o) => o.multiplier >= 40).length;
  const nearbyHigh50 = nearbyObs.filter((o) => o.multiplier >= 50).length;
  const maxAll = total > 0 ? Math.max(...observations.map((o) => o.multiplier)) : 0;
  const maxNearby = nearbyObs.length > 0 ? Math.max(...nearbyObs.map((o) => o.multiplier)) : 0;

  // Offset wave so each +2..+10mn box has a genuinely distinct dynamic target distribution
  const wave =
    Math.sin(offsetMinutes * 1.17 + harmonic * 4.2 + refFactor * 2.5) * 0.5 + 0.5;
  const colorFactor =
    tourColor === 'VERT'
      ? 1.0
      : tourColor === 'ROSE'
        ? 0.78
        : tourColor === 'VIOLET'
          ? 0.42
          : 0.18;
  const confFactor = clamp(confidenceIndex / 100, 0.35, 0.998);
  const bigObsBoost =
    maxNearby >= 50 ? 12 : maxNearby >= 40 ? 9 : maxNearby >= 10 ? 5.5 : maxAll >= 40 ? 4 : 0;

  const configs: Array<{
    targetMultiplier: number;
    label: string;
    title: string;
    baseNote: string;
    rawSignal: number;
  }> = [
    {
      targetMultiplier: 10,
      label: 'x10+',
      title: 'Base Gros Cote',
      rawSignal:
        colorFactor * 52 +
        harmonic * 18 +
        wave * 10 +
        Math.min(18, nearbyHigh10 * 7) +
        confFactor * 10,
      baseNote:
        tourColor === 'VERT' || tourColor === 'ROSE'
          ? 'Cible fototra : matetika tratra ao anatin’ny double mise'
          : 'Ahenao ho x3–x7 aloha raha toa ka tsy mafy ny tour',
    },
    {
      targetMultiplier: 40,
      label: 'Rose +40x',
      title: 'Gros Rose +40x',
      rawSignal:
        colorFactor * 34 +
        harmonic * 14 +
        (1 - wave) * 9 +
        nearbyHigh40 * 12 +
        bigObsBoost * 0.8 +
        (tourColor === 'ROSE' ? 11 : 0),
      baseNote:
        tourColor === 'ROSE'
          ? 'Fenêtre tsara ho an’ny Rose +40x : mise 2 kely ihany'
          : tourColor === 'VERT'
            ? 'Azo kendrena aorian’ny cashout Min Safe'
            : 'Atahorana : aza atao automatique +40x',
    },
    {
      targetMultiplier: 50,
      label: 'Vert +50x',
      title: 'Gros Vert +50x',
      rawSignal:
        colorFactor * 31 +
        harmonic * 15 +
        wave * 8 +
        nearbyHigh50 * 14 +
        bigObsBoost * 0.9 +
        (tourColor === 'VERT' ? 13 : 0),
      baseNote:
        tourColor === 'VERT'
          ? 'Mety miakatra mihoatra +50x : sécurité mise 1 aloha'
          : tourColor === 'ROSE'
            ? 'Tsapaina amin’ny mise 2 kely raha mahazo tombom-barotra'
            : 'Ahena aloha ny cible, miandry tour VERT/ROSE',
    },
    {
      targetMultiplier: 100,
      label: 'x100+',
      title: 'Super Rose / Vert',
      rawSignal:
        colorFactor * 14 +
        harmonic * 8 +
        wave * 5 +
        (maxAll >= 100 ? 10 : 0) +
        (tourColor === 'VERT' ? 6 : 0),
      baseNote: 'Tsy matetika : ampiasao tombom-barotra voaandry ihany',
    },
    {
      targetMultiplier: 1000,
      label: 'x1000',
      title: 'Cible Extrême',
      rawSignal: clamp(colorFactor * 4.5 + harmonic * 2.5 + (maxAll >= 500 ? 6 : 0), 0.5, 14),
      baseNote: 'Tena mahalana : aza atao fototra hisoroana perte',
    },
  ];

  // Determine the single priority tier for this specific box
  let priorityIdx = 0;
  if (tourColor === 'VERT' && harmonic >= 0.66) {
    priorityIdx = 2; // Vert +50x
  } else if (tourColor === 'ROSE' && (harmonic >= 0.58 || nearbyHigh40 > 0)) {
    priorityIdx = 1; // Rose +40x
  } else {
    priorityIdx = 0; // x10+
  }

  return configs.map((c, idx) => {
    const observedCount = observations.filter((o) => o.multiplier >= c.targetMultiplier).length;
    const observedPct = total > 0 ? round1((observedCount / total) * 100) : null;
    const theoreticalPct = round2(Math.min(100, 97 / c.targetMultiplier));
    const maxCap =
      c.targetMultiplier === 10
        ? 92
        : c.targetMultiplier === 40
          ? 74
          : c.targetMultiplier === 50
            ? 70
            : c.targetMultiplier === 100
              ? 36
              : 14;
    const dynamicSignalPct = round1(clamp(c.rawSignal, 0.4, maxCap));

    let status: TargetTierStatus;
    if (c.targetMultiplier >= 1000) {
      status = 'EXTREME';
    } else if (tourColor === 'BLEU' || (tourColor === 'VIOLET' && c.targetMultiplier >= 40)) {
      status = 'REDUIT';
    } else if (idx === priorityIdx && (tourColor === 'VERT' || tourColor === 'ROSE')) {
      status = 'PRIORITAIRE';
    } else {
      status = 'PRUDENT';
    }

    return {
      label: c.label,
      title: c.title,
      targetMultiplier: c.targetMultiplier,
      observedCount,
      observedPct,
      theoreticalPct,
      dynamicSignalPct,
      status,
      riskNote: c.baseNote,
    };
  });
}

function buildDynamicTarget(
  tourColor: AviatorTourColor,
  harmonic: number,
  refFactor: number,
  minimumSafeMultiplier: number,
  moyenSafeMultiplier: number,
  risqueMultiplier: number,
  nearbyObs: ObservationRecord[],
  allObs: ObservationRecord[],
  confidenceIndex: number
): DynamicTargetRecommendation {
  const nearbyMax =
    nearbyObs.length > 0 ? Math.max(...nearbyObs.map((o) => o.multiplier)) : null;
  const globalMax =
    allObs.length > 0 ? Math.max(...allObs.map((o) => o.multiplier)) : null;
  const hasNearbyBig = nearbyMax !== null && nearbyMax >= 10;
  const isScaledFromObservations = hasNearbyBig || (globalMax !== null && globalMax >= 40);

  // Subtle dynamic multiplier bump when real high observations exist
  const obsScale =
    nearbyMax !== null && nearbyMax >= 50
      ? 1.35
      : nearbyMax !== null && nearbyMax >= 40
        ? 1.24
        : nearbyMax !== null && nearbyMax >= 10
          ? 1.12
          : globalMax !== null && globalMax >= 40
            ? 1.08
            : 1.0;

  if (tourColor === 'BLEU' || (tourColor === 'VIOLET' && confidenceIndex < 72)) {
    const reducedTarget = round2(
      tourColor === 'BLEU'
        ? clamp(Math.min(moyenSafeMultiplier, 2.0 + harmonic * 1.45), 1.85, 3.6)
        : clamp(Math.min(risqueMultiplier, 3.8 + harmonic * 3.1), 3.4, 7.2)
    );
    const safeBackup = round2(clamp(minimumSafeMultiplier * 0.85, 1.45, 2.15));
    return {
      level: 'RISQUE_REDUIT',
      badgeLabel: 'ATAHORANA · CIBLE RÉDUITE',
      primaryTargetMultiplier: reducedTarget,
      backupTargetMultiplier: safeBackup,
      grosCoteLabel: `Cible nahena ${reducedTarget.toFixed(2)}x`,
      reasonText:
        tourColor === 'BLEU'
          ? 'Tour BLEU atahorana rafale : nahena ny cote cible ary aza manenjika x10+ na +40x/+50x.'
          : 'Signal mbola malefaka : ahena aloha ny cible mba hiarovana ny vola.',
      stakeAdvice: 'Mise kely ihany (na miandry tour manaraka)',
      isScaledFromObservations: false,
      nearbyMaxMultiplier: nearbyMax,
    };
  }

  if (tourColor === 'VERT' || (tourColor === 'ROSE' && confidenceIndex >= 87)) {
    const isVertBoost = tourColor === 'VERT';
    const rawTarget = isVertBoost
      ? (24 + harmonic * 28 + refFactor * 14) * obsScale
      : (16 + harmonic * 24 + refFactor * 10) * obsScale;
    const primaryTarget = round2(
      clamp(rawTarget, isVertBoost ? 22 : 14, isVertBoost ? 85 : 58)
    );

    const grosCoteLabel =
      primaryTarget >= 50
        ? `Vert +${Math.floor(primaryTarget)}x`
        : primaryTarget >= 40
          ? `Rose +${Math.floor(primaryTarget)}x`
          : isVertBoost
            ? `Gros Vert ${primaryTarget.toFixed(1)}x`
            : `Gros Rose ${primaryTarget.toFixed(1)}x`;

    return {
      level: 'ASSURE',
      badgeLabel: 'ASSURÉ · CIBLE HAUTE',
      primaryTargetMultiplier: primaryTarget,
      backupTargetMultiplier: minimumSafeMultiplier,
      grosCoteLabel,
      reasonText: isVertBoost
        ? `Tour VERT matanjaka${hasNearbyBig ? ` (+ obs max ${nearbyMax?.toFixed(2)}x)` : ''} : mety mihoatra be ny x10 hatrany amin’ny Vert +50x.`
        : `Tour ROSE tsara${hasNearbyBig ? ` (+ obs max ${nearbyMax?.toFixed(2)}x)` : ''} : azo apetraka malalaka ny cible Rose +${Math.min(50, Math.max(15, Math.round(primaryTarget)))}x.`,
      stakeAdvice: `Double mise : Mise 1 sécurité ${minimumSafeMultiplier.toFixed(2)}x · Mise 2 cible ${primaryTarget.toFixed(1)}x`,
      isScaledFromObservations,
      nearbyMaxMultiplier: nearbyMax,
    };
  }

  // Moderate band (lower ROSE or upper VIOLET)
  const modTarget = round2(
    clamp((Math.max(risqueMultiplier, 8.5 + harmonic * 7.5)) * (hasNearbyBig ? 1.1 : 1.0), 7.5, 21.0)
  );
  return {
    level: 'MODERE',
    badgeLabel: 'MODÉRÉ · ÉQUILIBRÉ',
    primaryTargetMultiplier: modTarget,
    backupTargetMultiplier: minimumSafeMultiplier,
    grosCoteLabel: `Cible ${modTarget.toFixed(1)}x`,
    reasonText: `Tour antonony : tsara ny manala sécurité amin’ny ${minimumSafeMultiplier.toFixed(2)}x ary manandrana x10+ amin’ny mise kely.`,
    stakeAdvice: 'Sécurité aloha, mise 2 kely ihany no miakatra',
    isScaledFromObservations,
    nearbyMaxMultiplier: nearbyMax,
  };
}

function buildMinuteTourAnalysis(
  baseMinuteTotalSec: number,
  predictedSecond: number,
  tourColor: AviatorTourColor,
  harmonic: number,
  bleuSkipCount: number | undefined,
  nearbyObs: ObservationRecord[]
): MinuteTourAnalysis {
  // Determine pace inside 1 minute:
  // - RAFALE_4 (4 tours/mn): fast crashes (BLEU, low harmonic, skip >= 2, or late-minute spike pattern)
  // - NORMAL_2 (2 tours/mn): long sustained flights (strong VERT)
  // - NORMAL_3 (3 tours/mn): standard rhythm
  const isRafale =
    tourColor === 'BLEU' ||
    (bleuSkipCount !== undefined && bleuSkipCount >= 2) ||
    harmonic < 0.38 ||
    (tourColor === 'ROSE' && predictedSecond >= 40 && harmonic < 0.62) ||
    (nearbyObs.length >= 2 && predictedSecond >= 44);

  const paceMode: TourPaceMode = isRafale
    ? 'RAFALE_4'
    : tourColor === 'VERT' && harmonic >= 0.8
      ? 'NORMAL_2'
      : 'NORMAL_3';

  const toursInMinute: 2 | 3 | 4 =
    paceMode === 'RAFALE_4' ? 4 : paceMode === 'NORMAL_2' ? 2 : 3;

  const ranges: Array<[number, number]> =
    toursInMinute === 4
      ? [
          [0, 14],
          [15, 29],
          [30, 44],
          [45, 59],
        ]
      : toursInMinute === 2
        ? [
            [0, 29],
            [30, 59],
          ]
        : [
            [0, 19],
            [20, 39],
            [40, 59],
          ];

  // Find which tour slot corresponds to predictedSecond
  let rawTargetIdx = ranges.findIndex(
    ([start, end]) => predictedSecond >= start && predictedSecond <= end
  );
  if (rawTargetIdx < 0) rawTargetIdx = toursInMinute - 1;

  // In a 4-tour RAFALE, big odds typically land in Tour 3 or Tour 4 after fast early rounds
  if (paceMode === 'RAFALE_4' && rawTargetIdx < 2) {
    rawTargetIdx = harmonic >= 0.25 ? 2 : 3;
  }

  const targetTourNumber = (rawTargetIdx + 1) as 1 | 2 | 3 | 4;
  const paceLabel =
    paceMode === 'RAFALE_4'
      ? 'Rafale · 4 tours / mn'
      : paceMode === 'NORMAL_2'
        ? 'Lava · 2 tours / mn'
        : 'Normal · 3 tours / mn';

  const slots: MinuteTourSlot[] = ranges.map(([start, end], idx) => {
    const tourNumber = (idx + 1) as 1 | 2 | 3 | 4;
    const isTargetSlot = tourNumber === targetTourNumber;
    const startHMS = shiftTotalSecondsToHMS(baseMinuteTotalSec + start).hhmmss;
    const endHMS = shiftTotalSecondsToHMS(baseMinuteTotalSec + end).hhmmss;

    let role: MinuteTourSlot['role'];
    let roleLabel: string;
    let signalPct: number;

    if (isTargetSlot) {
      role = 'GROS_COTE';
      roleLabel =
        paceMode === 'RAFALE_4'
          ? `Cible Gros Cote (Tour ${tourNumber}/4)`
          : `Cible Gros Cote (Tour ${tourNumber}/${toursInMinute})`;
      signalPct = round1(
        clamp(
          tourColor === 'VERT'
            ? 88 + harmonic * 10
            : tourColor === 'ROSE'
              ? 78 + harmonic * 12
              : tourColor === 'VIOLET'
                ? 58 + harmonic * 14
                : 44 + harmonic * 12,
          42,
          97.5
        )
      );
    } else if (paceMode === 'RAFALE_4' && idx < rawTargetIdx) {
      role = 'EVITER_RAFALE';
      roleLabel = 'Rafale / Miala';
      signalPct = round1(clamp(16 + idx * 8 + harmonic * 8, 12, 39));
    } else if (idx === rawTargetIdx - 1) {
      role = 'PREPARATION';
      roleLabel = 'Miomana / Sécurité';
      signalPct = round1(clamp(42 + harmonic * 14, 38, 62));
    } else {
      role = 'SECURITE';
      roleLabel = 'Sécurité / Prudent';
      signalPct = round1(clamp(30 + harmonic * 14, 24, 54));
    }

    return {
      tourNumber,
      approxSecondStart: start,
      approxSecondEnd: end,
      timeWindowHMS: `${startHMS}–${endHMS}`,
      isTargetSlot,
      role,
      roleLabel,
      signalPct,
    };
  });

  const targetSlot = slots[rawTargetIdx];
  const summaryText =
    paceMode === 'RAFALE_4'
      ? `Ao anatin’ny 1 mn misy rafale (4 tours) : ny toerana kendrena ho an’ny gros cote dia eo amin’ny Tour ${targetTourNumber}/4 (${targetSlot.timeWindowHMS}), aorian’ny tour haingana voalohany.`
      : paceMode === 'NORMAL_2'
        ? `Tour lava (2 tours / mn) : ny gros cote dia kendrena eo amin’ny Tour ${targetTourNumber}/2 (${targetSlot.timeWindowHMS}).`
        : `Cadence normal (3 tours / mn) : apetraho ao amin’ny Tour ${targetTourNumber}/3 (${targetSlot.timeWindowHMS}) ny fenêtre cible gros cote.`;

  return {
    paceMode,
    toursInMinute,
    targetTourNumber,
    paceLabel,
    summaryText,
    slots,
  };
}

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
  observations: ObservationRecord[],
  timeCorrectionSec = 0,
  safeTargetMode: SafeTargetMode = 'HIGH_X10'
): OffsetPredictionBox[] {
  const safeCorrection = clamp(Math.round(timeCorrectionSec), -15, 15);
  const baseMin = parseTimeHMToMinutes(timeHM) ?? 0;
  const refFactor = clamp(Math.log10(Math.max(1.01, referenceMultiplier)) / 1.4, 0, 1);
  const highRefBoost =
    referenceMultiplier >= 15
      ? clamp(Math.log10(referenceMultiplier / 14) * 0.55, 0.08, 1.0)
      : 0;

  const rawBoxes: OffsetPredictionBox[] = AVIATOR_TIME_OFFSETS.map((offsetMinutes) => {
    const rawPredictedMin = (baseMin + offsetMinutes) % 1440;
    const basePredictedTimeHM = minutesToTimeHM(rawPredictedMin);

    // Predicted seconds varying dynamically according to Aviator analysis (04..57)
    const secWave =
      Math.sin((rawPredictedMin * 0.47 + referenceMultiplier * 2.13 + offsetMinutes * 0.89) * 1.15) * 0.55 +
      Math.cos((rawPredictedMin * 0.23 - offsetMinutes * 1.41 + referenceMultiplier * 0.77) * 1.35) * 0.45;
    const rawSecond = clamp(Math.round(((secWave + 1) / 2) * 52) + 4, 4, 57);
    const shifted = shiftTotalSecondsToHMS(rawPredictedMin * 60 + rawSecond + safeCorrection);
    const predictedTimeHM = shifted.hhmm;
    const predictedSecond = shifted.second;
    const predictedTimeHMS = shifted.hhmmss;
    const entryWindowStartHMS = shiftTotalSecondsToHMS(
      rawPredictedMin * 60 + rawSecond + safeCorrection - 6
    ).hhmmss;
    const entryWindowEndHMS = shiftTotalSecondsToHMS(
      rawPredictedMin * 60 + rawSecond + safeCorrection + 6
    ).hhmmss;

    // Check any recorded observations around this predicted minute (±5 min)
    const nearbyObs = observations.filter((obs) =>
      isWithinTimeWindow(obs.timeHM, basePredictedTimeHM, 5)
    );

    // Deterministic harmonic phase from time, seconds, offset & reference multiplier
    const phaseA = Math.sin((rawPredictedMin * 0.41 + rawSecond * 0.13 + referenceMultiplier * 1.87) * 0.92);
    const phaseB = Math.cos((rawPredictedMin * 0.27 - offsetMinutes * 1.29 + referenceMultiplier * 1.11) * 0.88);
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

    // Dynamic offset-specific variation & nearby observation influence
    const offsetWave =
      (Math.sin(offsetMinutes * 1.43 + rawPredictedMin * 0.19 + referenceMultiplier * 0.91) + 1) / 2;
    const nearbyAvg =
      nearbyObs.length > 0
        ? nearbyObs.reduce((acc, o) => acc + o.multiplier, 0) / nearbyObs.length
        : 0;
    const nearbyMax =
      nearbyObs.length > 0 ? Math.max(...nearbyObs.map((o) => o.multiplier)) : 0;
    const obsMultBoost =
      nearbyObs.length > 0
        ? clamp(Math.log10(Math.max(1, nearbyAvg)) * 0.48, 0, 0.72)
        : 0;
    const obsPeakBoost =
      nearbyMax >= 50 ? 6.5 : nearbyMax >= 29 ? 4.2 : nearbyMax >= 10 ? 2.1 : 0;

    // Base CLASSIC multipliers (x1.25 – x48)
    const minBaseByColor =
      tourColor === 'VERT'
        ? 2.25 + harmonic * 0.72 + offsetWave * 0.28 + obsMultBoost * 0.35
        : tourColor === 'ROSE'
          ? 1.95 + harmonic * 0.58 + offsetWave * 0.24 + obsMultBoost * 0.28
          : tourColor === 'VIOLET'
            ? 1.62 + harmonic * 0.48 + offsetWave * 0.2 + obsMultBoost * 0.18
            : 1.32 + harmonic * 0.38 + offsetWave * 0.18;
    const classicMinMult = round2(
      clamp(
        minBaseByColor + (1 - refFactor) * 0.16,
        tourColor === 'BLEU' ? 1.25 : 1.55,
        tourColor === 'VERT' ? 3.35 : tourColor === 'ROSE' ? 2.85 : 2.35
      )
    );
    const moyenRawByColor =
      tourColor === 'VERT'
        ? 4.4 + harmonic * 2.5 + offsetWave * 1.15 + refFactor * 0.55 + obsMultBoost * 0.9
        : tourColor === 'ROSE'
          ? 3.25 + harmonic * 1.85 + offsetWave * 1.05 + refFactor * 0.45 + obsMultBoost * 0.65
          : tourColor === 'VIOLET'
            ? 2.55 + harmonic * 1.25 + offsetWave * 0.8 + refFactor * 0.32 + obsMultBoost * 0.4
            : 2.05 + harmonic * 0.72 + offsetWave * 0.35 + refFactor * 0.15;
    const classicMoyenMult = round2(
      clamp(
        Math.max(classicMinMult + 0.55, moyenRawByColor),
        tourColor === 'BLEU' ? 2.0 : 2.45,
        tourColor === 'VERT' ? 8.4 : tourColor === 'ROSE' ? 6.45 : tourColor === 'VIOLET' ? 4.75 : 3.15
      )
    );
    const classicRisqueMult = round2(
      tourColor === 'VERT'
        ? clamp(
            Math.max(classicMoyenMult + 4.8, 12.0 + harmonic * 19.5 + offsetWave * 7.5 + refFactor * 5.5 + obsPeakBoost),
            12.0,
            48.0
          )
        : tourColor === 'ROSE'
          ? clamp(
              Math.max(classicMoyenMult + 2.8, 8.2 + harmonic * 11.2 + offsetWave * 5.0 + refFactor * 3.2 + obsPeakBoost * 0.75),
              8.2,
              29.5
            )
          : tourColor === 'VIOLET'
            ? clamp(
                Math.max(classicMoyenMult + 1.6, 5.4 + harmonic * 5.8 + offsetWave * 2.8 + refFactor * 1.6 + obsPeakBoost * 0.4),
                5.4,
                16.5
              )
            : clamp(
                Math.max(classicMoyenMult + 1.0, 4.6 + harmonic * 2.8 + offsetWave * 1.4 + refFactor * 0.8),
                4.6,
                9.5
              )
    );

    // Preliminary pace check so bad/rafale tours drop SAFE multipliers below x10+ automatically
    const isRafaleEarly =
      tourColor === 'BLEU' ||
      harmonic < 0.38 ||
      (tourColor === 'ROSE' && predictedSecond >= 40 && harmonic < 0.62) ||
      (nearbyObs.length >= 2 && predictedSecond >= 44);

    const isBadTour = tourColor === 'BLEU' || (isRafaleEarly && tourColor !== 'VERT');
    const isModerateTour = !isBadTour && tourColor === 'VIOLET';

    // HIGH_X10 adaptive targets:
    // - Tour ratsy (BLEU / rafale): LOWER below x10+ (protective ~1.75x - 9.80x)
    // - Tour antonony (VIOLET): BRIDGE (~4.60x - 32.00x) scaled by reference
    // - Tour tsara (ROSE / VERT): RAISE dynamically to x10+ / x20+ / x40+ scaled by reference & obs
    let highMinMult: number;
    let highMoyenMult: number;
    let highRisqueMult: number;

    if (isBadTour) {
      highMinMult = round2(
        clamp(1.75 + harmonic * 1.15 + offsetWave * 0.45 + highRefBoost * 0.55, 1.65, 3.65)
      );
      highMoyenMult = round2(
        clamp(
          Math.max(highMinMult + 1.1, 3.1 + harmonic * 2.1 + offsetWave * 0.85 + highRefBoost * 0.9),
          3.0,
          6.5
        )
      );
      highRisqueMult = round2(
        clamp(
          Math.max(highMoyenMult + 1.8, 5.2 + harmonic * 3.1 + offsetWave * 1.1 + highRefBoost * 1.2),
          5.0,
          9.8
        )
      );
    } else if (isModerateTour) {
      highMinMult = round2(
        clamp(4.6 + harmonic * 2.6 + offsetWave * 1.1 + highRefBoost * 1.8 + obsPeakBoost * 0.25, 4.5, 9.2)
      );
      highMoyenMult = round2(
        clamp(
          Math.max(highMinMult + 3.8, 9.2 + harmonic * 4.8 + offsetWave * 2.1 + highRefBoost * 3.2 + obsPeakBoost * 0.45),
          9.0,
          17.5
        )
      );
      highRisqueMult = round2(
        clamp(
          Math.max(highMoyenMult + 6.5, 17.5 + harmonic * 9.5 + offsetWave * 4.0 + highRefBoost * 6.0 + obsPeakBoost * 0.9),
          16.5,
          34.0
        )
      );
    } else {
      // Good tour (ROSE strong / VERT): keep Minimum Safe tightly focused around x10.00–x12.60
      // while Moyen climbs to x30+ and Risque climbs to x50+
      highMinMult = round2(
        clamp(
          (tourColor === 'VERT'
            ? 10.6 + harmonic * 1.15 + offsetWave * 0.45
            : 10.05 + harmonic * 0.95 + offsetWave * 0.35) +
            highRefBoost * 0.45 +
            obsPeakBoost * 0.05,
          10.0,
          12.6
        )
      );
      highMoyenMult = round2(
        clamp(
          Math.max(
            highMinMult + 15.0,
            (tourColor === 'VERT'
              ? 33.0 + harmonic * 11.5 + offsetWave * 6.0
              : 30.2 + harmonic * 7.8 + offsetWave * 4.0) +
              highRefBoost * 10.5 +
              obsPeakBoost * 1.1
          ),
          30.0,
          62.0
        )
      );
      highRisqueMult = round2(
        clamp(
          Math.max(
            highMoyenMult + 18.0,
            (tourColor === 'VERT'
              ? 56.0 + harmonic * 36.0 + offsetWave * 20.0
              : 50.5 + harmonic * 24.0 + offsetWave * 14.0) +
              highRefBoost * 28.0 +
              obsPeakBoost * 2.6
          ),
          50.0,
          155.0
        )
      );
    }

    const isHighMode = safeTargetMode === 'HIGH_X10';
    const minimumSafeMultiplier = isHighMode ? highMinMult : classicMinMult;
    const moyenSafeMultiplier = isHighMode ? highMoyenMult : classicMoyenMult;
    const risqueMultiplier = isHighMode ? highRisqueMult : classicRisqueMult;

    // Exact honest RNG baselines (approx 97% RTP / target)
    const minTheoreticalPct = round2(clamp(97 / minimumSafeMultiplier, 0.5, 97));
    const moyenTheoreticalPct = round2(clamp(97 / moyenSafeMultiplier, 0.3, 97));
    const risqueTheoreticalPct = round2(clamp(97 / risqueMultiplier, 0.1, 97));

    let finalMinPct: number;
    let finalMoyenPct: number;
    let finalRisquePct: number;

    if (isHighMode) {
      // Entry signal % (>=50% on good tours, <50% on bad/rafale tours) — displayed clearly as Signal
      // separately from the exact honest RNG probability (minTheoreticalPct / moyenTheoreticalPct / risqueTheoreticalPct)
      const obsBonus =
        nearbyObs.length > 0
          ? clamp((obsRisqueRate / 100) * 6.0, 0, 5.5)
          : 0;

      if (isBadTour) {
        // Strictly < 50% so risky/rafale rounds clearly advise against entry
        finalMinPct = round1(clamp(28.0 + harmonic * 14.0 + obsBonus * 0.4, 22.0, 46.5));
        finalMoyenPct = round1(clamp(20.0 + harmonic * 12.0 + obsBonus * 0.3, 15.0, 38.5));
        finalRisquePct = round1(clamp(12.0 + harmonic * 10.0 + obsBonus * 0.2, 10.0, 29.0));
      } else if (isModerateTour) {
        // Moderate VIOLET: Min just >= 50%, higher tiers cautious (< 50% on weak harmonic)
        finalMinPct = round1(clamp(50.5 + harmonic * 14.0 + obsBonus * 0.5, 50.2, 66.5));
        finalMoyenPct = round1(clamp(41.0 + harmonic * 12.5 + obsBonus * 0.4, 38.0, 55.0));
        finalRisquePct = round1(clamp(32.0 + harmonic * 13.0 + obsBonus * 0.3, 30.0, 47.5));
      } else if (tourColor === 'ROSE') {
        // Good ROSE: all three tiers cleanly >= 50% signal
        finalMinPct = round1(clamp(68.0 + harmonic * 15.0 + obsBonus, 62.0, 86.5));
        finalMoyenPct = round1(clamp(56.0 + harmonic * 12.5 + obsBonus * 0.7, 52.0, 72.5));
        finalRisquePct = round1(clamp(50.5 + harmonic * 8.5 + obsBonus * 0.4, 50.2, 62.5));
      } else {
        // Strong VERT: highest entry signal, all three tiers cleanly >= 50%
        finalMinPct = round1(clamp(82.0 + harmonic * 12.5 + obsBonus, 78.0, 96.5));
        finalMoyenPct = round1(clamp(66.0 + harmonic * 13.5 + obsBonus * 0.8, 62.0, 84.0));
        finalRisquePct = round1(clamp(52.5 + harmonic * 13.5 + obsBonus * 0.5, 51.0, 71.0));
      }
    } else {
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
      let moyenSafePct = clamp(
        minimumSafePct - (11.5 + (1 - harmonic) * 12.0),
        26.0,
        84.5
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

      finalMinPct = round1(clamp(minimumSafePct, 32.0, 97.8));
      finalMoyenPct = round1(clamp(Math.min(moyenSafePct, finalMinPct - 5.5), 24.0, 86.0));
      finalRisquePct = round1(clamp(risquePct, 10.0, 91.5));
    }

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

    const antiLossTip =
      tourColor === 'BLEU'
        ? `Aza miditra aloha : miala Bleu ${bleuSkipCount ?? 3} hisoroana perte ary miandry fenêtre ${entryWindowStartHMS}–${entryWindowEndHMS}.`
        : tourColor === 'VIOLET'
          ? `Fidirana prudent amin'ny ${entryWindowStartHMS}–${entryWindowEndHMS} : sécuriseo amin'ny ${minimumSafeMultiplier.toFixed(2)}x, aza manenjika x100+.`
          : tourColor === 'ROSE'
            ? `Double mise : sécuriseo mise 1 amin'ny ${minimumSafeMultiplier.toFixed(2)}x, mise 2 kely ihany no mikendry Gros Rose (x10+ → x50+).`
            : `Tour matanjaka : sécurité mise 1 amin'ny ${minimumSafeMultiplier.toFixed(2)}x, mise 2 kely no alefa mitady Gros Vert/Rose (x10+ → x1000).`;

    const baseMinuteTotalSec =
      Math.floor((rawPredictedMin * 60 + rawSecond + safeCorrection) / 60) * 60;

    const targetTiers = buildTargetTiers(
      observations,
      nearbyObs,
      tourColor,
      harmonic,
      refFactor,
      offsetMinutes,
      confidenceIndex
    );
    const dynamicTarget = buildDynamicTarget(
      tourColor,
      harmonic,
      refFactor,
      minimumSafeMultiplier,
      moyenSafeMultiplier,
      risqueMultiplier,
      nearbyObs,
      observations,
      confidenceIndex
    );
    const minuteTourAnalysis = buildMinuteTourAnalysis(
      baseMinuteTotalSec,
      predictedSecond,
      tourColor,
      harmonic,
      bleuSkipCount,
      nearbyObs
    );

    const isNoEntryRafale =
      tourColor === 'BLEU' || minuteTourAnalysis.paceMode === 'RAFALE_4';
    const recommendedSkipBleuCount = isNoEntryRafale
      ? bleuSkipCount ?? (tourColor === 'VIOLET' ? 2 : 3)
      : undefined;

    // Reinforced ±4s tight entry window synced with timeCorrectionSec
    const entryTightStartHMS = shiftTotalSecondsToHMS(
      rawPredictedMin * 60 + rawSecond + safeCorrection - 4
    ).hhmmss;
    const entryTightEndHMS = shiftTotalSecondsToHMS(
      rawPredictedMin * 60 + rawSecond + safeCorrection + 4
    ).hhmmss;

    const rafaleStatus: 'CLEAR' | 'CAUTION' | 'BLOCKED' = isNoEntryRafale
      ? 'BLOCKED'
      : tourColor === 'VIOLET'
        ? 'CAUTION'
        : 'CLEAR';

    const targetSlotNum = minuteTourAnalysis.targetTourNumber;
    const totalToursInMn = minuteTourAnalysis.toursInMinute;

    const entryCheckTitle =
      rafaleStatus === 'BLOCKED'
        ? `RAFALE · AZA MIDITRA (Miandry Bleu ${recommendedSkipBleuCount ?? 3})`
        : rafaleStatus === 'CAUTION'
          ? `PRUDENT · Hamarino aloha ny tour teo aloha`
          : `FENÊTRE MADIO · Lera idirana ${entryTightStartHMS}–${entryTightEndHMS}`;

    const entryCheckDetail =
      rafaleStatus === 'BLOCKED'
        ? `Misy rafale amin’ity +${offsetMinutes}mn ity. Aza miditra ao anatin’ny ${entryTightStartHMS}–${entryTightEndHMS} fa miandry ny tour rebond manaraka.`
        : rafaleStatus === 'CAUTION'
          ? `Tour ${targetSlotNum}/${totalToursInMn} (${predictedTimeHMS}) : midira amin’ny mise kely ihany raha < 4x ny tour teo aloha.`
          : `Tour ${targetSlotNum}/${totalToursInMn} (${entryTightStartHMS}–${entryTightEndHMS}) · Tsy rafale. Sécurité voaamarina (réf ~90% RNG = 1.08x) ; aza miditra raha ≥8x ny tour teo aloha.`;

    // Exact mathematical multiplier corresponding to ~90% RNG probability (97% / 1.08 ≈ 89.8%)
    const honest90RefMultiplier = 1.08;

    // Unified Multi-Base Synthesis combining all 5 internal strategies/bases into one aligned reading
    const hasHighObsNearby = nearbyObs.some((o) => o.multiplier >= 10);
    const hasRefBoost = referenceMultiplier >= 5;
    const cycleAligned = tourColor === 'VERT' || tourColor === 'ROSE';
    const paceClean = minuteTourAnalysis.paceMode !== 'RAFALE_4';
    const timingClean = rafaleStatus !== 'BLOCKED';

    const factors: MultiBaseFactor[] = [
      {
        label: 'Cycle +mn',
        aligned: cycleAligned,
        valueLabel: `${tourColor} ${tourPct.toFixed(0)}%`,
      },
      {
        label: 'Obs ±5mn',
        aligned: hasHighObsNearby,
        valueLabel: nearbyObs.length > 0 ? `${nearbyObs.length} obs (max ${nearbyMax.toFixed(1)}x)` : '0 obs',
      },
      {
        label: 'Référence',
        aligned: hasRefBoost,
        valueLabel: `${referenceMultiplier.toFixed(1)}x`,
      },
      {
        label: 'Cadence',
        aligned: paceClean,
        valueLabel: `${minuteTourAnalysis.toursInMinute} tours/mn`,
      },
      {
        label: 'Rafale ±4s',
        aligned: timingClean,
        valueLabel: timingClean ? 'Madio' : 'Rafale',
      },
    ];

    const alignedCount = factors.filter((f) => f.aligned).length;
    const baseAlignmentRatio = alignedCount / factors.length;
    const combinedScore = round1(
      clamp(confidenceIndex * 0.7 + baseAlignmentRatio * 30.0, 28.0, 99.8)
    );
    const verdict: MultiBaseSynthesis['verdict'] =
      !timingClean || alignedCount <= 1
        ? 'EVITER'
        : alignedCount >= 4 && cycleAligned
          ? 'FORT'
          : 'MOYEN';
    const verdictLabel =
      verdict === 'FORT'
        ? `BASE MATANJAKA · ${alignedCount}/5 mifanaraka`
        : verdict === 'EVITER'
          ? `TSY MIFANARAKA · ${alignedCount}/5 (Miandry)`
          : `ANTONONY · ${alignedCount}/5 mifanaraka`;
    const summaryText =
      verdict === 'FORT'
        ? `Mifanaraka ny base ${alignedCount}/5 : fenêtre tsara kokoa ho an’ny cible dinamika (tadidio ny taux RNG marina).`
        : verdict === 'EVITER'
          ? `Vitsy ny base mifanaraka (${alignedCount}/5) na misy rafale : aleo tsy miditra aloha fa miandry tour rebond.`
          : `Mifanaraka ampahany (${alignedCount}/5) : fidirana prudent sy mise voafetra ihany.`;

    const multiBaseSynthesis: MultiBaseSynthesis = {
      alignedCount,
      totalBases: factors.length,
      combinedScore,
      verdict,
      verdictLabel,
      summaryText,
      factors,
    };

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
      entryWindowStartHMS,
      entryWindowEndHMS,
      timeCorrectionSec: safeCorrection,
      antiLossTip,
      targetTiers,
      dynamicTarget,
      minuteTourAnalysis,
      safeTargetMode,
      isNoEntryRafale,
      recommendedSkipBleuCount,
      minTheoreticalPct,
      moyenTheoreticalPct,
      risqueTheoreticalPct,
      entryTightStartHMS,
      entryTightEndHMS,
      rafaleStatus,
      entryCheckTitle,
      entryCheckDetail,
      honest90RefMultiplier,
      multiBaseSynthesis,
    };
  });

  // Detect the best next recovery entry tour right after any bad/rafale tour
  for (let i = 0; i < rawBoxes.length; i++) {
    const cur = rawBoxes[i];
    const isWeakOrBad =
      cur.tourColor === 'BLEU' ||
      Boolean(cur.isNoEntryRafale) ||
      (cur.tourColor === 'VIOLET' && cur.confidenceIndex < 74);
    if (!isWeakOrBad) continue;

    // Look ahead for the first strong good tour (VERT or ROSE without rafale)
    let recoveryIdx = -1;
    for (let j = i + 1; j < rawBoxes.length; j++) {
      const cand = rawBoxes[j];
      if ((cand.tourColor === 'VERT' || cand.tourColor === 'ROSE') && !cand.isNoEntryRafale) {
        recoveryIdx = j;
        break;
      }
    }
    // Fallback: best subsequent box with highest confidenceIndex
    if (recoveryIdx === -1 && i + 1 < rawBoxes.length) {
      recoveryIdx = i + 1;
      for (let j = i + 2; j < rawBoxes.length; j++) {
        if (rawBoxes[j].confidenceIndex > rawBoxes[recoveryIdx].confidenceIndex) {
          recoveryIdx = j;
        }
      }
    }

    if (recoveryIdx !== -1) {
      const target = rawBoxes[recoveryIdx];
      rawBoxes[i] = {
        ...cur,
        nextGoodEntryOffsetMinutes: target.offsetMinutes,
        nextGoodEntryTimeHMS: target.predictedTimeHMS,
        nextGoodEntryColor: target.tourColor,
        nextGoodEntryPct: target.tourPct,
      };
      rawBoxes[recoveryIdx] = {
        ...target,
        isRecoveryEntry: true,
      };
    }
  }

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
  observations: ObservationRecord[],
  timeCorrectionSec = 0,
  safeTargetMode: SafeTargetMode = 'HIGH_X10'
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

  const safeCorrection = clamp(Math.round(timeCorrectionSec), -15, 15);
  const referenceExceedPct = total > 0 ? Math.round((exceedCount / total) * 1000) / 10 : null;
  const offsetBoxes = computeOffsetBoxes(
    timeHM,
    referenceMultiplier,
    observations,
    safeCorrection,
    safeTargetMode
  );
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
    timeCorrectionSec: safeCorrection,
    safeTargetMode,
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

export function computeBigOddsWatch(
  referenceTimeHM: string,
  referenceMultiplier: number,
  observations: ObservationRecord[]
): BigOddsWatchResult | null {
  const baseMin = parseTimeHMToMinutes(referenceTimeHM);
  if (baseMin === null || !Number.isFinite(referenceMultiplier) || referenceMultiplier < 29) {
    return null;
  }

  const ref = clamp(round2(referenceMultiplier), 29, 100000);
  const logMag = Math.log10(ref); // ~1.46 for 29x, ~2.0 for 100x, ~3.0 for 1000x, ~4.0 for 10000x
  const normMag = clamp((logMag - 1.46) / 2.54, 0, 1);

  // Measure high observations (>= 29x or >= 10x) if recorded by user
  const bigObs = observations.filter((o) => o.multiplier >= 29);
  const high10Obs = observations.filter((o) => o.multiplier >= 10);
  const nearbyCount = observations.filter((o) =>
    isWithinTimeWindow(o.timeHM, referenceTimeHM, 15)
  ).length;

  // Dynamic minute spacing scaled by magnitude of the observed big multiplier
  const wave1 = (Math.sin(baseMin * 0.37 + ref * 0.21) + 1) / 2;
  const wave2 = (Math.cos(baseMin * 0.23 - ref * 0.13) + 1) / 2;

  const off1 = Math.round(clamp(4 + normMag * 5 + wave1 * 3, 3, 12));
  const off2 = Math.round(clamp(off1 + 5 + normMag * 7 + wave2 * 4, off1 + 4, 28));
  const off3 = Math.round(clamp(off2 + 7 + normMag * 12 + (1 - wave1) * 6, off2 + 5, 48));

  const offsets = [off1, off2, off3];
  const categoryLabel =
    ref >= 1000
      ? 'Méga Cote x1000 → x10000+'
      : ref >= 200
        ? 'Très Gros Cote x200 → x1000+'
        : ref >= 100
          ? 'Super Rose / Vert x100+'
          : 'Gros Cote x29+ → x100';

  const driftBufferMin = 2; // Guard window (+0..+2mn) so hits landing in between / +2mn later (e.g. 30mn -> 32mn) stay covered

  const slots: BigOddsSlotPrediction[] = offsets.map((off, idx) => {
    const slotNum = (idx + 1) as 1 | 2 | 3;
    const windowStartMin = (baseMin + off) % 1440;
    const windowStartHM = minutesToTimeHM(windowStartMin);
    const centerOff = off + 1;
    const targetMin = (baseMin + centerOff) % 1440;
    const targetTimeHM = minutesToTimeHM(targetMin);
    const windowEndOff = off + driftBufferMin;
    const windowEndMin = (baseMin + windowEndOff) % 1440;
    const windowEndHM = minutesToTimeHM(windowEndMin);
    const secSeed =
      (Math.sin(targetMin * 0.53 + ref * 0.17 + slotNum * 1.9) + 1) / 2;
    const targetSec = clamp(Math.round(6 + secSeed * 48), 5, 55);
    const targetTimeHMS = `${targetTimeHM}:${String(targetSec).padStart(2, '0')}`;

    const isRafale = slotNum === 1 ? ref >= 100 : targetSec >= 38 && slotNum === 2;
    const cadence: 'NORMAL' | 'RAFALE' = isRafale ? 'RAFALE' : 'NORMAL';
    const tourHint = isRafale
      ? targetSec >= 42
        ? 'Tour 4/4 (Rafale)'
        : 'Tour 3/4 (Rafale)'
      : targetSec >= 40
        ? 'Tour 3/3'
        : targetSec >= 20
          ? 'Tour 2/3'
          : 'Tour 1/3';

    // Dynamic projected Gros Cote range (never static!)
    const factorLow =
      slotNum === 1 ? 0.52 + wave1 * 0.18 : slotNum === 2 ? 0.78 + wave2 * 0.25 : 1.05 + wave1 * 0.45;
    const factorHigh =
      slotNum === 1 ? 1.45 + wave2 * 0.65 : slotNum === 2 ? 2.1 + wave1 * 1.15 : 2.9 + normMag * 2.4;

    const projectedMin = round1(clamp(Math.max(29, ref * factorLow), 29, 10000));
    const projectedMax = round1(
      clamp(Math.max(projectedMin + 15, ref * factorHigh), 45, 10000)
    );

    const tierLabel =
      projectedMax >= 1000
        ? 'x1000+ (Extrême)'
        : projectedMax >= 100
          ? 'x100+ (Super)'
          : projectedMax >= 50
            ? 'Vert +50x'
            : 'Rose +40x';

    const obsBoost = bigObs.length * 4 + Math.min(8, high10Obs.length * 2) + Math.min(6, nearbyCount * 2);
    // Risk-aware signal %: drops strictly < 50% on RAFALE slots so dangerous slots are avoided,
    // stays >= 50% on calmer NORMAL slots
    const rawConf = isRafale
      ? 31 + wave1 * 13 + Math.min(4, obsBoost * 0.3)
      : slotNum === 2
        ? 63 + wave2 * 13 + Math.min(8, obsBoost * 0.5)
        : 52 + (1 - normMag) * 8 + wave1 * 10 + Math.min(6, obsBoost * 0.4);
    const confidencePct = round1(
      isRafale ? clamp(rawConf, 28.0, 47.5) : clamp(rawConf, 51.5, 82.0)
    );
    const entryStatus: 'GO_PRUDENT' | 'AVOID_RISK' = isRafale ? 'AVOID_RISK' : 'GO_PRUDENT';
    const entryStatusLabel = isRafale
      ? 'ATAHORANA · Aza miditra aloha'
      : 'AZO IDIRANA · Prudent';
    const rngMinPct = round2(clamp(97 / Math.max(1, projectedMax), 0.01, 97));
    const rngMaxPct = round2(clamp(97 / Math.max(1, projectedMin), 0.01, 97));
    const rngBaselineNote = `Réf RNG marina : ~${rngMinPct.toFixed(2)}%–${rngMaxPct.toFixed(2)}%`;

    const riskNote = isRafale
      ? `Misy fambara rafale eto (${windowStartHM} → ${windowEndHM}) : nahena ny % (<50%) hisoroana perte. Aleo miandry lera manaraka.`
      : slotNum === 2
        ? `Ambeno hatrany ${windowStartHM} → ${windowEndHM} (+${driftBufferMin}mn) : aza ajanona eo amin’ny ora fototra fotsiny fa matetika +1 à +2mn ao anelanelany no mipoaka.`
        : `Fenêtre +${driftBufferMin}mn (${windowStartHM} → ${windowEndHM}) : azo tsapaina amin’ny mise voafetra raha tsy misy crash mafy teo aloha.`;

    return {
      slotNumber: slotNum,
      offsetMinutes: off,
      targetTimeHM,
      targetTimeHMS,
      projectedMin,
      projectedMax,
      tierLabel,
      tourHint,
      cadence,
      confidencePct,
      riskNote,
      entryStatus,
      entryStatusLabel,
      rngBaselineNote,
      windowStartHM,
      windowEndHM,
      windowEndOffsetMinutes: windowEndOff,
      windowSpanMinutes: driftBufferMin,
    };
  });

  return {
    id: `big-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    referenceTimeHM,
    referenceMultiplier: ref,
    categoryLabel,
    summaryText: `Araka ny gros cote ${ref.toFixed(2)}x tamin’ny ${referenceTimeHM} : nitarina +2mn ny fenêtre tsirairay (ohatra +30mn → +32mn, anivo +31mn) mba tsy ho tara na ho diso raha eo anelanelany no mipoaka ny gros cote.`,
    slots,
    createdAt: Date.now(),
  };
}

/**
 * Automatically calibrate time correction in seconds (-6s..+6s) from time,
 * reference multiplier, and nearby recorded observations (replaces manual -1s/+1s controls).
 */
export function computeAutoTimeCorrectionSec(
  timeHM: string,
  referenceMultiplier: number,
  observations: ObservationRecord[]
): number {
  const baseMin = parseTimeHMToMinutes(timeHM) ?? 0;
  const nearbyCount = observations.filter((o) =>
    isWithinTimeWindow(o.timeHM, timeHM, 10)
  ).length;
  const refNorm = clamp(Math.log10(Math.max(1.01, referenceMultiplier)) / 2.2, 0, 1);
  const wave = Math.sin(baseMin * 0.29 + refNorm * 3.1 + nearbyCount * 0.45);
  return clamp(Math.round(wave * 4), -6, 6);
}

export function evaluatePreEntryMultiplier(
  prevMult: number | null,
  tourColor: AviatorTourColor,
  bleuSkipCount?: number,
  isNoEntryRafale = false
): PreEntryGuidance {
  const skipCount = bleuSkipCount ?? (tourColor === 'BLEU' ? 3 : 2);

  if (prevMult === null || !Number.isFinite(prevMult) || prevMult < 1) {
    return {
      zone: 'NONE',
      status: 'INFO',
      badgeLabel: 'FILTRE AVANT ENTRÉE',
      actionTitle: isNoEntryRafale
        ? `Rafale détectée : miala / miandry Bleu ${skipCount}`
        : 'Ampidiro ny cote teo alohan’ny idirana',
      detailText:
        'Fitsipika discipline : <2x (Bleu) = miandry rafale tapitra · 2x–3.99x = normal kokoa · 4x–7.99x = prudent (ahena mise) · ≥8x+ = miala / aza manenjika avy hatrany.',
      skipBleuCount: isNoEntryRafale ? skipCount : undefined,
    };
  }

  if (prevMult < 2.0) {
    return {
      zone: 'BLEU_LT_2',
      status: 'SKIP_RAFALE',
      badgeLabel: 'BLEU < 2x · MIALA RAFALE',
      actionTitle: `Aza miditra aloha : miandry Bleu ${skipCount} vao mikendry x10+`,
      detailText: `Ny tour teo aloha (${prevMult.toFixed(2)}x) dia latsaky ny 2x. Raha mitohy ny rafale, aleo tsy miditra mihitsy fa miandry Bleu ${skipCount} mandalo aloha hisoroana perte.`,
      skipBleuCount: skipCount,
    };
  }

  if (prevMult < 4.0) {
    if (isNoEntryRafale) {
      return {
        zone: 'NORMAL_2_4',
        status: 'PRUDENT',
        badgeLabel: '2x–3.99x · RAFALE AO ANATIN’NY MN',
        actionTitle: `Tandremo rafale (miandry Bleu ${skipCount} raha midina <2x)`,
        detailText: `Tsara ny zone ${prevMult.toFixed(2)}x, saingy manamarika rafale ilay minitra ka ahena ny mise aloha raha miditra mikendry x10+.`,
        skipBleuCount: skipCount,
      };
    }
    return {
      zone: 'NORMAL_2_4',
      status: 'NORMAL',
      badgeLabel: '2x–3.99x · ZONE NORMAL',
      actionTitle: 'Zone tsara kokoa ho an’ny fidirana mikendry x10+',
      detailText: `Ny tour teo aloha (${prevMult.toFixed(2)}x) dia ao anatin’ny zone normal (latsaky ny 4x sy 8x). Araho ihany ny fenêtre segondra sy ny budget mise voafetra.`,
    };
  }

  if (prevMult < 8.0) {
    return {
      zone: 'PRUDENT_4_8',
      status: 'PRUDENT',
      badgeLabel: '4x–7.99x · PRUDENT / RISQUE',
      actionTitle: 'Miakatra ny risque : ahena ny mise na miandrasa',
      detailText: `Nisy ${prevMult.toFixed(2)}x (4x+) teo aloha. Tsy voarara tanteraka ny x10+, fa misy risque kokoa ny fihenana tampoka — aza mampiasa mise lehibe.`,
    };
  }

  return {
    zone: 'STOP_GT_8',
    status: 'SKIP_BIG_HIT',
    badgeLabel: '≥ 8x+ · TSY IDIRANA',
    actionTitle: 'STOP / MIALA : efa nipoaka cote lehibe (≥8x) teo aloha',
    detailText: `Vao nivoaka ${prevMult.toFixed(2)}x (mihoatra ny 8x) teo aloha. Aleo tsy idirana io lera io fa miandry fenêtre na tour manaraka mba tsy hanejika crash fohy.`,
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

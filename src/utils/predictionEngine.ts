import { CAN_TEAMS, ENGLISH_LEAGUE_TEAMS } from '../data/historicalData';
import {
  CompetitionId,
  ExactScoreCandidate,
  FormResult,
  HistoricalMatchResult,
  LiveMatchMarkets,
  MatchPredictionResult,
  PredictionInput,
  TeamHistoricalStats,
} from '../types/sports';
import { normalizeTeamKey, teamsMatch } from './instantLeagueApi';

const ALL_TEAMS: TeamHistoricalStats[] = [...ENGLISH_LEAGUE_TEAMS, ...CAN_TEAMS];

export function clampOdds(val: number): number {
  if (!Number.isFinite(val)) return 2.0;
  return Math.min(100, Math.max(1.0, Number(val.toFixed(2))));
}

export function findTeamStats(
  name: string,
  competition?: CompetitionId,
  customTeams?: TeamHistoricalStats[]
): TeamHistoricalStats | undefined {
  const normalized = normalizeTeamKey(name);
  if (!normalized) return undefined;

  const pool =
    customTeams && customTeams.length > 0
      ? customTeams
      : competition
        ? ALL_TEAMS.filter((t) => t.competition === competition)
        : ALL_TEAMS;

  return (
    pool.find(
      (t) =>
        normalizeTeamKey(t.fullName) === normalized ||
        normalizeTeamKey(t.shortName) === normalized ||
        t.code.toLowerCase() === name.trim().toLowerCase()
    ) ||
    pool.find(
      (t) =>
        normalizeTeamKey(t.fullName).includes(normalized) ||
        normalized.includes(normalizeTeamKey(t.shortName))
    )
  );
}

function getTeamRankInTable(
  team: TeamHistoricalStats | undefined,
  customTeams?: TeamHistoricalStats[]
): number | undefined {
  if (!team) return undefined;
  const pool =
    customTeams && customTeams.length > 0
      ? customTeams
      : team.competition === 'english_league'
        ? ENGLISH_LEAGUE_TEAMS
        : team.competition === 'coupe_dafrique'
          ? CAN_TEAMS
          : [];
  const sorted = [...pool].sort(
    (a, b) =>
      b.points - a.points ||
      b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst) ||
      b.goalsFor - a.goalsFor
  );
  const idx = sorted.findIndex(
    (t) =>
      t.id === team.id ||
      normalizeTeamKey(t.fullName) === normalizeTeamKey(team.fullName)
  );
  return idx >= 0 ? idx + 1 : undefined;
}

interface LiveApiDerivedSignals {
  active: boolean;
  exactScoreProbs: Record<string, number>; // normalized 0..1 from API 30081
  totalGoalsProbs: Record<number, number>; // normalized 0..1 from API 30090
  over15Prob?: number; // 0..1 from API 30087
  over25Prob?: number; // 0..1 from API 30087
  over35Prob?: number; // 0..1 from API 30087
  ggProb?: number; // 0..1 from API 30091
  homeScoresProb?: number; // 0..1 from API 30097
  awayScoresProb?: number; // 0..1 from API 30098
  halfTime1X2Probs?: { home: number; draw: number; away: number }; // normalized 0..1 from API 30084
  expectedGoalsTotal?: number;
}

function extractLiveMarketSignals(
  markets: LiveMatchMarkets | undefined,
  oddsHome: number,
  oddsDraw: number,
  oddsAway: number
): LiveApiDerivedSignals {
  const empty: LiveApiDerivedSignals = {
    active: false,
    exactScoreProbs: {},
    totalGoalsProbs: {},
  };
  if (!markets) return empty;

  // Match live API markets only when input 1X2 odds align with the live fixture odds
  const deltaH = Math.abs(markets.odds1X2.home - oddsHome);
  const deltaD = Math.abs(markets.odds1X2.draw - oddsDraw);
  const deltaA = Math.abs(markets.odds1X2.away - oddsAway);
  if (deltaH > 0.06 || deltaD > 0.08 || deltaA > 0.08) {
    return empty;
  }

  const exactScoreProbs: Record<string, number> = {};
  let exactSum = 0;
  for (const [k, o] of Object.entries(markets.exactScores || {})) {
    if (o >= 1.01) {
      const inv = 1 / o;
      exactScoreProbs[k] = inv;
      exactSum += inv;
    }
  }
  if (exactSum > 0) {
    for (const k of Object.keys(exactScoreProbs)) {
      exactScoreProbs[k] /= exactSum;
    }
  }

  const totalGoalsProbs: Record<number, number> = {};
  let totalSum = 0;
  let expectedGoalsTotal = 0;
  for (const [gStr, o] of Object.entries(markets.totalGoals || {})) {
    const g = Number(gStr);
    if (Number.isFinite(g) && o >= 1.01) {
      const inv = 1 / o;
      totalGoalsProbs[g] = inv;
      totalSum += inv;
    }
  }
  if (totalSum > 0) {
    for (const gKey of Object.keys(totalGoalsProbs)) {
      const g = Number(gKey);
      totalGoalsProbs[g] /= totalSum;
      expectedGoalsTotal += g * totalGoalsProbs[g];
    }
  }

  const normTwoWay = (yesOdds?: number, noOdds?: number): number | undefined => {
    if (!yesOdds || !noOdds) return undefined;
    const invY = 1 / yesOdds;
    const invN = 1 / noOdds;
    return invY / (invY + invN);
  };

  let halfTime1X2Probs: LiveApiDerivedSignals['halfTime1X2Probs'];
  if (
    markets.halfTime1X2?.home &&
    markets.halfTime1X2?.draw &&
    markets.halfTime1X2?.away
  ) {
    const iH = 1 / markets.halfTime1X2.home;
    const iD = 1 / markets.halfTime1X2.draw;
    const iA = 1 / markets.halfTime1X2.away;
    const iSum = iH + iD + iA;
    halfTime1X2Probs = {
      home: iH / iSum,
      draw: iD / iSum,
      away: iA / iSum,
    };
  }

  return {
    active:
      Object.keys(exactScoreProbs).length > 0 ||
      Object.keys(totalGoalsProbs).length > 0,
    exactScoreProbs,
    totalGoalsProbs,
    over15Prob: normTwoWay(markets.overUnder?.over15, markets.overUnder?.under15),
    over25Prob: normTwoWay(markets.overUnder?.over25, markets.overUnder?.under25),
    over35Prob: normTwoWay(markets.overUnder?.over35, markets.overUnder?.under35),
    ggProb: normTwoWay(markets.ggNg?.yes, markets.ggNg?.no),
    homeScoresProb: normTwoWay(markets.homeScores?.yes, markets.homeScores?.no),
    awayScoresProb: normTwoWay(markets.awayScores?.yes, markets.awayScores?.no),
    halfTime1X2Probs,
    expectedGoalsTotal: totalSum > 0 ? expectedGoalsTotal : undefined,
  };
}

function computeLiveH2hSummary(
  homeTeam: string,
  awayTeam: string,
  liveResults?: HistoricalMatchResult[]
): string | undefined {
  if (!liveResults || liveResults.length === 0) return undefined;
  const matching = liveResults.filter(
    (m) =>
      (teamsMatch(m.homeTeamFull, homeTeam) && teamsMatch(m.awayTeamFull, awayTeam)) ||
      (teamsMatch(m.homeTeamFull, awayTeam) && teamsMatch(m.awayTeamFull, homeTeam))
  );
  if (matching.length === 0) return undefined;

  let homeWins = 0;
  let draws = 0;
  let awayWins = 0;
  let goalsSum = 0;

  for (const m of matching) {
    const isDirect = teamsMatch(m.homeTeamFull, homeTeam);
    const hg = isDirect ? m.homeScoreFT : m.awayScoreFT;
    const ag = isDirect ? m.awayScoreFT : m.homeScoreFT;
    if (hg > ag) homeWins += 1;
    else if (hg === ag) draws += 1;
    else awayWins += 1;
    goalsSum += hg + ag;
  }

  return `H2H API (${matching.length} matchs): ${homeWins}V · ${draws}N · ${awayWins}D (Moy. ${(goalsSum / matching.length).toFixed(1)} buts)`;
}

function deriveFormFromProb(winProb: number, drawProb: number): FormResult[] {
  if (winProb >= 0.58) return ['V', 'V', 'V', 'N', 'V'];
  if (winProb >= 0.44) return ['V', 'N', 'V', 'D', 'V'];
  if (drawProb >= 0.31) return ['N', 'V', 'N', 'D', 'N'];
  if (winProb <= 0.22) return ['D', 'D', 'N', 'D', 'V'];
  return ['V', 'N', 'D', 'N', 'D'];
}

function factorial(n: number): number {
  let res = 1;
  for (let i = 2; i <= n; i++) res *= i;
  return res;
}

function poissonPmf(k: number, lambda: number): number {
  if (lambda <= 0) return k === 0 ? 1 : 0;
  return (Math.pow(lambda, k) * Math.exp(-lambda)) / factorial(k);
}

function computePoissonMatrix(lambdaHome: number, lambdaAway: number, maxGoals = 7) {
  const matrix: number[][] = [];
  for (let i = 0; i <= maxGoals; i++) {
    const row: number[] = [];
    const pi = poissonPmf(i, lambdaHome);
    for (let j = 0; j <= maxGoals; j++) {
      row.push(pi * poissonPmf(j, lambdaAway));
    }
    matrix.push(row);
  }
  return matrix;
}

function summarizeMatrix(matrix: number[][]) {
  let pHome = 0;
  let pDraw = 0;
  let pAway = 0;
  let pOver15 = 0;
  let pOver25 = 0;
  let pOver35 = 0;
  let pGG = 0;
  let pHomeScores = 0;
  let pAwayScores = 0;
  const candidates: ExactScoreCandidate[] = [];

  for (let i = 0; i < matrix.length; i++) {
    for (let j = 0; j < matrix[i].length; j++) {
      const p = matrix[i][j];
      if (i > j) pHome += p;
      else if (i === j) pDraw += p;
      else pAway += p;

      const total = i + j;
      if (total > 1.5) pOver15 += p;
      if (total > 2.5) pOver25 += p;
      if (total > 3.5) pOver35 += p;
      if (i >= 1 && j >= 1) pGG += p;
      if (i >= 1) pHomeScores += p;
      if (j >= 1) pAwayScores += p;

      if (i <= 5 && j <= 5) {
        candidates.push({
          homeGoals: i,
          awayGoals: j,
          probability: Number((p * 100).toFixed(1)),
        });
      }
    }
  }

  candidates.sort((a, b) => b.probability - a.probability);

  return {
    pHome,
    pDraw,
    pAway,
    pOver15,
    pOver25,
    pOver35,
    pGG,
    pHomeScores,
    pAwayScores,
    candidates,
  };
}

function computeTeamBaseLambdas(
  competition: CompetitionId,
  homeStats: TeamHistoricalStats | undefined,
  awayStats: TeamHistoricalStats | undefined
): { lambdaHome: number; lambdaAway: number } {
  const defaultAvgMap: Record<CompetitionId, number> = {
    english_league: 1.38,
    champions_league: 1.44,
    coupe_du_monde: 1.28,
    madagascar_league: 1.18,
    coupe_dafrique: 1.12,
  };
  const defaultAvg = defaultAvgMap[competition] ?? 1.28;

  if (!homeStats && !awayStats) {
    return { lambdaHome: defaultAvg * 1.04, lambdaAway: defaultAvg * 0.94 };
  }

  const hAtk = homeStats?.xgPerMatch ?? defaultAvg;
  const hDefWeak = homeStats?.xgaPerMatch ?? defaultAvg;
  const aAtk = awayStats?.xgPerMatch ?? defaultAvg;
  const aDefWeak = awayStats?.xgaPerMatch ?? defaultAvg;

  const rawLH = (hAtk * 0.56 + aDefWeak * 0.44) * 1.03;
  const rawLA = (aAtk * 0.56 + hDefWeak * 0.44) * 0.97;

  return {
    lambdaHome: Math.max(0.28, Math.min(3.5, Number(rawLH.toFixed(2)))),
    lambdaAway: Math.max(0.24, Math.min(3.3, Number(rawLA.toFixed(2)))),
  };
}

function calibrateLambdasFromTargets(
  targetPHome: number,
  targetPDraw: number,
  targetPAway: number,
  targetTotalGoals: number
): { lambdaHome: number; lambdaAway: number } {
  let bestLH = targetTotalGoals * 0.52;
  let bestLA = targetTotalGoals * 0.48;
  let bestLoss = Number.POSITIVE_INFINITY;

  const minTotal = Math.max(0.7, targetTotalGoals - 0.5);
  const maxTotal = Math.min(5.0, targetTotalGoals + 0.5);

  for (let total = minTotal; total <= maxTotal; total += 0.1) {
    for (let share = 0.08; share <= 0.92; share += 0.02) {
      const lh = total * share;
      const la = total * (1 - share);
      const summary = summarizeMatrix(computePoissonMatrix(lh, la, 7));

      const loss =
        Math.pow(summary.pHome - targetPHome, 2) +
        Math.pow(summary.pDraw - targetPDraw, 2) +
        Math.pow(summary.pAway - targetPAway, 2) +
        0.04 * Math.pow(total - targetTotalGoals, 2);

      if (loss < bestLoss) {
        bestLoss = loss;
        bestLH = lh;
        bestLA = la;
      }
    }
  }

  return {
    lambdaHome: Number(bestLH.toFixed(2)),
    lambdaAway: Number(bestLA.toFixed(2)),
  };
}

export function calculateMatchPrediction(input: PredictionInput): MatchPredictionResult {
  const hasExplicitOdds =
    typeof input.oddsHome === 'number' &&
    typeof input.oddsDraw === 'number' &&
    typeof input.oddsAway === 'number';

  const homeStats = findTeamStats(input.homeTeam, input.competition, input.liveTeams);
  const awayStats = findTeamStats(input.awayTeam, input.competition, input.liveTeams);
  const historicalMatchFound = Boolean(homeStats && awayStats);

  const homeRankUsed = getTeamRankInTable(homeStats, input.liveTeams);
  const awayRankUsed = getTeamRankInTable(awayStats, input.liveTeams);
  const homePointsUsed = homeStats?.points;
  const awayPointsUsed = awayStats?.points;
  const h2hSummary = computeLiveH2hSummary(
    input.homeTeam,
    input.awayTeam,
    input.liveResults
  );

  const teamLambdas = computeTeamBaseLambdas(input.competition, homeStats, awayStats);
  const teamSummary = summarizeMatrix(
    computePoissonMatrix(teamLambdas.lambdaHome, teamLambdas.lambdaAway, 7)
  );

  let oddsHome: number;
  let oddsDraw: number;
  let oddsAway: number;
  let probHome: number;
  let probDraw: number;
  let probAway: number;
  let lambdaHome: number;
  let lambdaAway: number;
  let liveSignals: LiveApiDerivedSignals = {
    active: false,
    exactScoreProbs: {},
    totalGoalsProbs: {},
  };

  if (hasExplicitOdds) {
    oddsHome = clampOdds(input.oddsHome!);
    oddsDraw = clampOdds(input.oddsDraw!);
    oddsAway = clampOdds(input.oddsAway!);

    liveSignals = extractLiveMarketSignals(
      input.liveMatchMarkets,
      oddsHome,
      oddsDraw,
      oddsAway
    );

    // Pure API 1X2 implied probabilities (normalized to 100.0%)
    const invH = 1 / oddsHome;
    const invD = 1 / oddsDraw;
    const invA = 1 / oddsAway;
    const invSum = invH + invD + invA;

    const pH = invH / invSum;
    const pD = invD / invSum;
    const pA = invA / invSum;

    probHome = Number((pH * 100).toFixed(1));
    probDraw = Number((pD * 100).toFixed(1));
    probAway = Number((100 - probHome - probDraw).toFixed(1));

    const leagueBaseMap: Record<CompetitionId, number> = {
      english_league: 2.75,
      champions_league: 2.95,
      coupe_du_monde: 2.45,
      madagascar_league: 2.15,
      coupe_dafrique: 1.85,
    };
    const fallbackTotal =
      teamStatsTotalOrLeague(homeStats, awayStats, leagueBaseMap[input.competition] ?? 2.45);
    const targetTotalGoals =
      liveSignals.expectedGoalsTotal !== undefined
        ? liveSignals.expectedGoalsTotal
        : fallbackTotal;

    const calibrated = calibrateLambdasFromTargets(pH, pD, pA, targetTotalGoals);
    lambdaHome = calibrated.lambdaHome;
    lambdaAway = calibrated.lambdaAway;
  } else {
    lambdaHome = teamLambdas.lambdaHome;
    lambdaAway = teamLambdas.lambdaAway;

    probHome = Number((teamSummary.pHome * 100).toFixed(1));
    probDraw = Number((teamSummary.pDraw * 100).toFixed(1));
    probAway = Number((100 - probHome - probDraw).toFixed(1));

    const margin = 1.065;
    oddsHome = clampOdds(1 / ((Math.max(2, probHome) / 100) * margin));
    oddsDraw = clampOdds(1 / ((Math.max(4, probDraw) / 100) * margin));
    oddsAway = clampOdds(1 / ((Math.max(2, probAway) / 100) * margin));
  }

  const poissonMatrix = computePoissonMatrix(lambdaHome, lambdaAway, 7);
  const poissonSummary = summarizeMatrix(poissonMatrix);

  const homeDisplayName = homeStats
    ? homeStats.fullName
    : input.homeTeam.trim() || 'Équipe 1';
  const awayDisplayName = awayStats
    ? awayStats.fullName
    : input.awayTeam.trim() || 'Équipe 2';

  const homeFormUsed: FormResult[] =
    homeStats?.form ?? deriveFormFromProb(probHome / 100, probDraw / 100);
  const awayFormUsed: FormResult[] =
    awayStats?.form ?? deriveFormFromProb(probAway / 100, probDraw / 100);

  // Favorite 1 / X / 2 strictly from API implied probabilities
  let favoriteOutcome: '1' | 'X' | '2' = '1';
  if (probAway > probHome && probAway >= probDraw) {
    favoriteOutcome = '2';
  } else if (probDraw > probHome && probDraw > probAway) {
    favoriteOutcome = 'X';
  }

  const favoriteLabel =
    favoriteOutcome === '1'
      ? homeDisplayName
      : favoriteOutcome === '2'
        ? awayDisplayName
        : 'Match Nul (X)';
  const favoriteOdds =
    favoriteOutcome === '1' ? oddsHome : favoriteOutcome === '2' ? oddsAway : oddsDraw;

  // Pure API % for the Favori
  const winnerConfidencePct =
    favoriteOutcome === '1' ? probHome : favoriteOutcome === '2' ? probAway : probDraw;

  // Double Chance directly from API odds / 1X2 probabilities
  const useX2 = favoriteOutcome === '2' || (favoriteOutcome === 'X' && probAway > probHome);
  const doubleChanceLabel = useX2 ? 'X2' : '1X';
  const doubleChanceProb = Number(
    (useX2 ? probAway + probDraw : probHome + probDraw).toFixed(1)
  );
  const apiDcOdd = useX2
    ? input.liveMatchMarkets?.oddsDC?.x2
    : input.liveMatchMarkets?.oddsDC?.oneX;
  const doubleChanceOdds = apiDcOdd
    ? clampOdds(apiDcOdd)
    : clampOdds(1 / (1 / (useX2 ? oddsAway : oddsHome) + 1 / oddsDraw));

  // Score Exact: pure API Score Exact (30081) probabilities when active, else calibrated Poisson
  const hasLiveExactScores =
    liveSignals.active && Object.keys(liveSignals.exactScoreProbs).length > 0;

  let topExactScores: ExactScoreCandidate[];
  if (hasLiveExactScores) {
    topExactScores = Object.entries(liveSignals.exactScoreProbs)
      .map(([key, prob]) => {
        const [hg, ag] = key.split('-').map(Number);
        return {
          homeGoals: hg,
          awayGoals: ag,
          probability: Number((prob * 100).toFixed(1)),
        };
      })
      .filter((c) => Number.isFinite(c.homeGoals) && Number.isFinite(c.awayGoals))
      .sort((a, b) => b.probability - a.probability)
      .slice(0, 3);
  } else {
    topExactScores = poissonSummary.candidates.slice(0, 3);
  }

  const topCandidate = topExactScores[0] ?? {
    homeGoals: 1,
    awayGoals: 0,
    probability: 10.0,
  };
  const exactScore = `${topCandidate.homeGoals} - ${topCandidate.awayGoals}`;

  // Total de Buts: pure API Total de buts (30090) probabilities when active, else Poisson
  const hasLiveTotals =
    liveSignals.active && Object.keys(liveSignals.totalGoalsProbs).length > 0;

  let totalGoalsBreakdown: { goals: number; probability: number }[];
  if (hasLiveTotals) {
    totalGoalsBreakdown = Object.entries(liveSignals.totalGoalsProbs)
      .map(([g, prob]) => ({
        goals: Number(g),
        probability: Number((prob * 100).toFixed(1)),
      }))
      .sort((a, b) => b.probability - a.probability)
      .slice(0, 2);
  } else {
    const poissonTotals: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (let i = 0; i < poissonMatrix.length; i++) {
      for (let j = 0; j < poissonMatrix[i].length; j++) {
        const sum = Math.min(5, i + j);
        poissonTotals[sum] += poissonMatrix[i][j];
      }
    }
    totalGoalsBreakdown = Object.entries(poissonTotals)
      .map(([g, prob]) => ({
        goals: Number(g),
        probability: Number((prob * 100).toFixed(1)),
      }))
      .sort((a, b) => b.probability - a.probability)
      .slice(0, 2);
  }

  const assuredTotalGoals = totalGoalsBreakdown[0]?.goals ?? 2;
  const totalGoalsLabel = `Total de but ${assuredTotalGoals}`;

  // Over / Under probabilities: pure API +/- (30087) when present, else Poisson
  const over15Prob = Number(
    (
      (liveSignals.over15Prob !== undefined
        ? liveSignals.over15Prob
        : poissonSummary.pOver15) * 100
    ).toFixed(1)
  );
  const over25Prob = Number(
    (
      (liveSignals.over25Prob !== undefined
        ? liveSignals.over25Prob
        : poissonSummary.pOver25) * 100
    ).toFixed(1)
  );
  const under25Prob = Number((100 - over25Prob).toFixed(1));
  const over35Prob = Number(
    (
      (liveSignals.over35Prob !== undefined
        ? liveSignals.over35Prob
        : poissonSummary.pOver35) * 100
    ).toFixed(1)
  );
  const under35Prob = Number((100 - over35Prob).toFixed(1));

  const overUnderCall: 'OVER 2.5' | 'UNDER 2.5' =
    over25Prob >= 50 ? 'OVER 2.5' : 'UNDER 2.5';
  const overUnderLineLabel =
    overUnderCall === 'OVER 2.5'
      ? `OVER 2.5 (${over25Prob.toFixed(1)}%)`
      : `UNDER 2.5 (${under25Prob.toFixed(1)}%)`;

  // Pick the highest-probability real API Over/Under line
  const goalLineOptions = [
    { label: 'Plus de 1.5 buts', prob: over15Prob },
    { label: 'Plus de 2.5 buts', prob: over25Prob },
    { label: 'Moins de 2.5 buts', prob: under25Prob },
    { label: 'Moins de 3.5 buts', prob: under35Prob },
  ].sort((a, b) => b.prob - a.prob);
  const assuredGoalLineLabel = goalLineOptions[0].label;
  const assuredGoalLineProb = goalLineOptions[0].prob;

  // G / NG directly from API 30091 when active, else Poisson
  const rawGgPct = Number(
    (
      (liveSignals.ggProb !== undefined
        ? liveSignals.ggProb
        : poissonSummary.pGG) * 100
    ).toFixed(1)
  );
  const rawNgPct = Number((100 - rawGgPct).toFixed(1));
  const ggCall: 'OUI (G/G)' | 'NON (N/G)' = rawGgPct >= 50 ? 'OUI (G/G)' : 'NON (N/G)';

  const homeTeamScoresProb = Number(
    (
      (liveSignals.homeScoresProb !== undefined
        ? liveSignals.homeScoresProb
        : poissonSummary.pHomeScores) * 100
    ).toFixed(1)
  );
  const awayTeamScoresProb = Number(
    (
      (liveSignals.awayScoresProb !== undefined
        ? liveSignals.awayScoresProb
        : poissonSummary.pAwayScores) * 100
    ).toFixed(1)
  );

  const homeTeamScoresCall = `${homeTeamScoresProb >= 50 ? 'OUI' : 'NON'} (${homeStats?.shortName || homeDisplayName})`;
  const awayTeamScoresCall = `${awayTeamScoresProb >= 50 ? 'OUI' : 'NON'} (${awayStats?.shortName || awayDisplayName})`;

  // Half-Time from API 30084 when active, else Poisson
  const htSummary = summarizeMatrix(
    computePoissonMatrix(
      Number((lambdaHome * 0.44).toFixed(2)),
      Number((lambdaAway * 0.44).toFixed(2)),
      4
    )
  );
  const halfTimeProbHome = Number(
    ((liveSignals.halfTime1X2Probs?.home ?? htSummary.pHome) * 100).toFixed(1)
  );
  const halfTimeProbDraw = Number(
    ((liveSignals.halfTime1X2Probs?.draw ?? htSummary.pDraw) * 100).toFixed(1)
  );
  const halfTimeProbAway = Number((100 - halfTimeProbHome - halfTimeProbDraw).toFixed(1));
  const htTop = htSummary.candidates[0] ?? { homeGoals: 0, awayGoals: 0, probability: 30 };
  const halfTimeResultLabel = `${htTop.homeGoals}-${htTop.awayGoals} (MT)`;

  const expectedGoalsTotal = Number((lambdaHome + lambdaAway).toFixed(2));
  const confidenceScore = winnerConfidencePct;
  const exactScoreReliability = topCandidate.probability;

  return {
    id: `pred-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
    competition: input.competition,
    homeTeam: homeDisplayName,
    awayTeam: awayDisplayName,
    oddsHome,
    oddsDraw,
    oddsAway,
    homeRankUsed,
    homePointsUsed,
    homeFormUsed,
    awayRankUsed,
    awayPointsUsed,
    awayFormUsed,
    probHome,
    probDraw,
    probAway,
    favoriteOutcome,
    favoriteLabel,
    favoriteOdds,
    winnerConfidencePct,
    isValueGrosCote: false,
    isTrapOddsDetected: false,
    doubleChanceLabel,
    doubleChanceOdds,
    doubleChanceProb,
    expectedGoalsHome: lambdaHome,
    expectedGoalsAway: lambdaAway,
    expectedGoalsTotal,
    predictedTotalGoalsRounded: assuredTotalGoals,
    assuredTotalGoals,
    totalGoalsLabel,
    totalGoalsBreakdown,
    exactScore,
    exactScoreProb: topCandidate.probability,
    exactScoreReliability,
    topExactScores,
    halfTimeResultLabel,
    halfTimeProbHome,
    halfTimeProbDraw,
    halfTimeProbAway,
    ggProb: rawGgPct,
    ngProb: rawNgPct,
    ggCall,
    homeTeamScoresProb,
    homeTeamScoresCall,
    awayTeamScoresProb,
    awayTeamScoresCall,
    over15Prob,
    over25Prob,
    under25Prob,
    over35Prob,
    overUnderCall,
    overUnderLineLabel,
    assuredGoalLineLabel,
    assuredGoalLineProb,
    confidenceScore,
    historicalMatchFound,
    apiPowered: Boolean(input.liveTeams?.length || liveSignals.active),
    liveRoundNumber: input.liveRoundNumber,
    h2hSummary,
  };
}

function teamStatsTotalOrLeague(
  homeStats: TeamHistoricalStats | undefined,
  awayStats: TeamHistoricalStats | undefined,
  leagueDefault: number
): number {
  if (homeStats && awayStats) {
    return Number(
      (((homeStats.xgPerMatch + awayStats.xgaPerMatch) / 2 +
        (awayStats.xgPerMatch + homeStats.xgaPerMatch) / 2) ||
        leagueDefault).toFixed(2)
    );
  }
  return leagueDefault;
}

export function generateInitialPredictions(): MatchPredictionResult[] {
  return [];
}

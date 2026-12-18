import { CAN_TEAMS, ENGLISH_LEAGUE_TEAMS } from '../data/historicalData';
import {
  CompetitionId,
  FormResult,
  HistoricalMatchResult,
  LeagueConfigItem,
  LiveMatchFixture,
  LiveMatchMarkets,
  TeamHistoricalStats,
} from '../types/sports';

export const LEAGUES_CONFIG: LeagueConfigItem[] = [
  { id: 'english_league', leagueId: '8035', label: 'English League', shortLabel: 'English' },
  { id: 'madagascar_league', leagueId: '8040', label: 'Madagascar League', shortLabel: 'Madagascar' },
  { id: 'coupe_du_monde', leagueId: '8065', label: 'Coupe du Monde', shortLabel: 'Mondial' },
  { id: 'coupe_dafrique', leagueId: '8060', label: "Coupe d'Afrique", shortLabel: 'CAN' },
  { id: 'champions_league', leagueId: '8056', label: 'Champions League', shortLabel: 'UCL' },
];

export const INSTANT_LEAGUE_IDS: Record<CompetitionId, string> = {
  english_league: '8035',
  madagascar_league: '8040',
  coupe_du_monde: '8065',
  coupe_dafrique: '8060',
  champions_league: '8056',
};

export function getLeagueLabel(comp: CompetitionId): string {
  return LEAGUES_CONFIG.find((l) => l.id === comp)?.label ?? 'English League';
}

export interface InstantLeagueBundle {
  competition: CompetitionId;
  leagueId: string;
  roundNumber: number;
  expectedStart: string;
  upcomingMatches: LiveMatchFixture[];
  allScheduledMatches: LiveMatchFixture[];
  teams: TeamHistoricalStats[];
  recentResults: HistoricalMatchResult[];
  rankingAvailable: boolean;
  fetchedAt: string;
  isLive: boolean;
}

const TEAM_ALIAS_MAP: Record<string, string> = {
  'manchester blue': 'man blue',
  'manchester blues': 'man blue',
  'man blue': 'man blue',
  'manchester city': 'man blue',
  'manchester red': 'man red',
  'man red': 'man red',
  'manchester united': 'man red',
  wolverhampton: 'wolves',
  wolves: 'wolves',
  'a. villa': 'a villa',
  'a villa': 'a villa',
  'aston villa': 'a villa',
  'c. palace': 'c palace',
  'c palace': 'c palace',
  'crystal palace': 'c palace',
  'n. forest': 'n forest',
  'n forest': 'n forest',
  'nottingham forest': 'n forest',
  spurs: 'spurs',
  tottenham: 'spurs',
  'london reds': 'london reds',
  arsenal: 'london reds',
  'london blues': 'london blues',
  chelsea: 'london blues',
  egypt: 'egypte',
  egypte: 'egypte',
  tunisia: 'tunisie',
  tunisie: 'tunisie',
  'burkina faso': 'birkina faso',
  'birkina faso': 'birkina faso',
  'equatorial guinea': 'equatorial gunnée',
  'equatorial gunnée': 'equatorial gunnée',
  'equatorial gunnee': 'equatorial gunnée',
  uganda: 'unganda',
  unganda: 'unganda',
  'ivory coast': 'ivory coast',
  "cote d'ivoire": 'ivory coast',
  'côte d’ivoire': 'ivory coast',
  'dr congo': 'dr congo',
  'congo dr': 'dr congo',
  rdc: 'dr congo',
  'south africa': 'south africa',
  morocco: 'morocco',
  maroc: 'morocco',
  gabon: 'gabon',
};

export function normalizeTeamKey(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  return TEAM_ALIAS_MAP[cleaned] ?? cleaned;
}

export function teamsMatch(a: string, b: string): boolean {
  const na = normalizeTeamKey(a);
  const nb = normalizeTeamKey(b);
  if (!na || !nb) return false;
  return na === nb || na.includes(nb) || nb.includes(na);
}

interface RawBetTypeItem {
  shortName?: string;
  name?: string;
  odds?: number;
  active?: boolean;
}

interface RawEventBetType {
  betTypeId?: number;
  betTypeName?: string;
  eventBetTypeItems?: RawBetTypeItem[];
}

interface RawApiMatch {
  id?: number;
  round?: number;
  name?: string;
  homeTeam?: { name?: string };
  awayTeam?: { name?: string };
  eventBetTypes?: RawEventBetType[];
  expectedStart?: string;
  score?: string;
  halfTimeScore?: string;
  goals?: { minute?: number; homeScore?: number; awayScore?: number; team?: string }[];
}

interface RawApiRound {
  expectedStart?: string;
  roundNumber?: number;
  matches?: RawApiMatch[];
}

interface RawMatchesResponse {
  rounds?: RawApiRound[];
}

interface RawRankingTeam {
  name?: string;
  points?: number;
  position?: number;
  history?: string[];
  won?: number;
  lost?: number;
  draw?: number;
}

interface RawRankingResponse {
  teams?: RawRankingTeam[];
  unavailable?: boolean;
}

interface RawResultsResponse {
  rounds?: RawApiRound[];
}

function toValidOdds(val: unknown): number | undefined {
  if (typeof val !== 'number' || !Number.isFinite(val) || val < 1.01 || val > 250) {
    return undefined;
  }
  return Number(val.toFixed(2));
}

function extractMarketsFromMatch(match: RawApiMatch): LiveMatchMarkets | null {
  const betTypes = Array.isArray(match.eventBetTypes) ? match.eventBetTypes : [];
  let oddsHome: number | undefined;
  let oddsDraw: number | undefined;
  let oddsAway: number | undefined;
  const oddsDC: LiveMatchMarkets['oddsDC'] = {};
  const exactScores: Record<string, number> = {};
  const totalGoals: Record<number, number> = {};
  const overUnder: LiveMatchMarkets['overUnder'] = {};
  const ggNg: LiveMatchMarkets['ggNg'] = {};
  const homeScores: LiveMatchMarkets['homeScores'] = {};
  const awayScores: LiveMatchMarkets['awayScores'] = {};
  const halfTime1X2: LiveMatchMarkets['halfTime1X2'] = {};

  for (const bt of betTypes) {
    const id = bt.betTypeId;
    const btName = (bt.betTypeName || '').toLowerCase();
    const items = Array.isArray(bt.eventBetTypeItems) ? bt.eventBetTypeItems : [];

    // 1X2 (30083)
    if (id === 30083 || btName === '1x2') {
      for (const it of items) {
        if (it.active === false) continue;
        const o = toValidOdds(it.odds);
        if (!o) continue;
        const sn = (it.shortName || it.name || '').trim();
        if (sn === '1') oddsHome = o;
        else if (sn === 'X') oddsDraw = o;
        else if (sn === '2') oddsAway = o;
      }
    }
    // Mi-tps 1X2 (30084)
    else if (id === 30084 || btName.includes('mi-tps 1x2')) {
      for (const it of items) {
        if (it.active === false) continue;
        const o = toValidOdds(it.odds);
        if (!o) continue;
        const sn = (it.shortName || it.name || '').trim();
        if (sn === '1') halfTime1X2.home = o;
        else if (sn === 'X') halfTime1X2.draw = o;
        else if (sn === '2') halfTime1X2.away = o;
      }
    }
    // Double Chance (30085)
    else if (id === 30085 || btName.includes('double chance')) {
      for (const it of items) {
        if (it.active === false) continue;
        const o = toValidOdds(it.odds);
        if (!o) continue;
        const sn = (it.shortName || it.name || '').trim().toUpperCase();
        if (sn === '1X') oddsDC.oneX = o;
        else if (sn === 'X2' || sn === '2X') oddsDC.x2 = o;
        else if (sn === '12') oddsDC.oneTwo = o;
      }
    }
    // Score exact (30081)
    else if (id === 30081 || btName.includes('score exact')) {
      for (const it of items) {
        if (it.active === false) continue;
        const o = toValidOdds(it.odds);
        if (!o) continue;
        const rawSn = (it.shortName || it.name || '').trim().replace(':', '-');
        const m = /^(\d+)\s*-\s*(\d+)$/.exec(rawSn);
        if (m) {
          exactScores[`${m[1]}-${m[2]}`] = o;
        }
      }
    }
    // +/- Over/Under (30087)
    else if (id === 30087 || btName === '+/-') {
      for (const it of items) {
        if (it.active === false) continue;
        const o = toValidOdds(it.odds);
        if (!o) continue;
        const sn = (it.shortName || it.name || '').replace(/\s+/g, '');
        if (sn === '>0.5') overUnder.over05 = o;
        else if (sn === '<0.5') overUnder.under05 = o;
        else if (sn === '>1.5') overUnder.over15 = o;
        else if (sn === '<1.5') overUnder.under15 = o;
        else if (sn === '>2.5') overUnder.over25 = o;
        else if (sn === '<2.5') overUnder.under25 = o;
        else if (sn === '>3.5') overUnder.over35 = o;
        else if (sn === '<3.5') overUnder.under35 = o;
      }
    }
    // Total de buts (30090)
    else if (id === 30090 || btName === 'total de buts') {
      for (const it of items) {
        if (it.active === false) continue;
        const o = toValidOdds(it.odds);
        if (!o) continue;
        const sn = (it.shortName || it.name || '').trim();
        if (/^[0-6]$/.test(sn)) {
          totalGoals[Number(sn)] = o;
        }
      }
    }
    // G/NG (30091)
    else if (id === 30091 || btName === 'g/ng') {
      for (const it of items) {
        if (it.active === false) continue;
        const o = toValidOdds(it.odds);
        if (!o) continue;
        const sn = (it.shortName || it.name || '').trim().toLowerCase();
        if (sn === 'oui' || sn === 'yes') ggNg.yes = o;
        else if (sn === 'non' || sn === 'no') ggNg.no = o;
      }
    }
    // G/NG domicile (30097)
    else if (id === 30097 || btName.includes('g/ng equipe domicile')) {
      for (const it of items) {
        if (it.active === false) continue;
        const o = toValidOdds(it.odds);
        if (!o) continue;
        const sn = (it.shortName || it.name || '').trim().toLowerCase();
        if (sn === 'oui' || sn === 'yes') homeScores.yes = o;
        else if (sn === 'non' || sn === 'no') homeScores.no = o;
      }
    }
    // G/NG exterieur (30098)
    else if (
      id === 30098 ||
      btName.includes('g/ng equipe extérieure') ||
      btName.includes('g/ng equipe exterieure')
    ) {
      for (const it of items) {
        if (it.active === false) continue;
        const o = toValidOdds(it.odds);
        if (!o) continue;
        const sn = (it.shortName || it.name || '').trim().toLowerCase();
        if (sn === 'oui' || sn === 'yes') awayScores.yes = o;
        else if (sn === 'non' || sn === 'no') awayScores.no = o;
      }
    }
  }

  if (!oddsHome || !oddsDraw || !oddsAway) return null;

  return {
    odds1X2: { home: oddsHome, draw: oddsDraw, away: oddsAway },
    oddsDC,
    exactScores,
    totalGoals,
    overUnder,
    ggNg,
    homeScores,
    awayScores,
    halfTime1X2,
  };
}

function mapHistoryToForm(history?: string[]): FormResult[] {
  if (!Array.isArray(history) || history.length === 0) {
    return [];
  }
  return history.slice(-5).map((h) => {
    const low = h.toLowerCase();
    if (low === 'won' || low === 'v' || low === 'w') return 'V';
    if (low === 'draw' || low === 'n' || low === 'd') return 'N';
    return 'D';
  });
}

function parseScorePair(score?: string): [number, number] {
  if (!score) return [0, 0];
  const m = /(\d+)\s*[:\-]\s*(\d+)/.exec(score);
  if (!m) return [0, 0];
  return [Number(m[1]), Number(m[2])];
}

function makeTeamCode(name: string): string {
  const letters = name.replace(/[^a-zA-Z]/g, '').toUpperCase();
  return letters.slice(0, 3).padEnd(3, 'X');
}

export async function fetchInstantLeagueBundle(
  competition: CompetitionId
): Promise<InstantLeagueBundle> {
  const leagueId = INSTANT_LEAGUE_IDS[competition];

  const [matchesRes, rankingRes, resultsRes] = await Promise.all([
    fetch(`/api/instantleagues/${leagueId}/matches`),
    fetch(`/api/instantleagues/${leagueId}/ranking`),
    fetch(`/api/instantleagues/${leagueId}/results?skip=0&take=50`),
  ]);

  if (!matchesRes.ok) {
    throw new Error('InstantLeagues matches API request failed');
  }

  const matchesData = (await matchesRes.json()) as RawMatchesResponse;
  const rankingData: RawRankingResponse = rankingRes.ok
    ? ((await rankingRes.json()) as RawRankingResponse)
    : { teams: [], unavailable: true };
  const resultsData: RawResultsResponse = resultsRes.ok
    ? ((await resultsRes.json()) as RawResultsResponse)
    : { rounds: [] };

  // 1. Parse upcoming round matches & all scheduled rounds
  const allRounds = Array.isArray(matchesData.rounds) ? matchesData.rounds : [];
  const firstRound = allRounds[0];
  const roundNumber = firstRound?.roundNumber ?? 1;
  const expectedStart = firstRound?.expectedStart ?? new Date().toISOString();

  const upcomingMatches: LiveMatchFixture[] = [];
  const allScheduledMatches: LiveMatchFixture[] = [];

  for (let rIdx = 0; rIdx < allRounds.length; rIdx++) {
    const rnd = allRounds[rIdx];
    const rNum = rnd.roundNumber ?? rIdx + 1;
    const rStart = rnd.expectedStart ?? expectedStart;
    for (const m of rnd.matches ?? []) {
      const homeTeam = m.homeTeam?.name?.trim() || m.name?.split(' - ')[0]?.trim() || '';
      const awayTeam = m.awayTeam?.name?.trim() || m.name?.split(' - ')[1]?.trim() || '';
      const markets = extractMarketsFromMatch(m);
      if (!homeTeam || !awayTeam || !markets) continue;

      const fixture: LiveMatchFixture = {
        id: m.id ?? `${homeTeam}-${awayTeam}-${rNum}`,
        roundNumber: m.round ?? rNum,
        expectedStart: rStart,
        name: m.name || `${homeTeam} - ${awayTeam}`,
        homeTeam,
        awayTeam,
        markets,
      };
      allScheduledMatches.push(fixture);
      if (rIdx === 0) {
        upcomingMatches.push(fixture);
      }
    }
  }

  // 2. Parse recent results
  const recentResults: HistoricalMatchResult[] = [];
  const teamAgg = new Map<
    string,
    {
      played: number;
      goalsFor: number;
      goalsAgainst: number;
      ggCount: number;
      over25Count: number;
      cleanSheets: number;
      htGoals: number;
    }
  >();

  const bumpAgg = (
    teamName: string,
    gf: number,
    ga: number,
    htGf: number,
    htGa: number
  ) => {
    const key = normalizeTeamKey(teamName);
    const cur = teamAgg.get(key) ?? {
      played: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      ggCount: 0,
      over25Count: 0,
      cleanSheets: 0,
      htGoals: 0,
    };
    cur.played += 1;
    cur.goalsFor += gf;
    cur.goalsAgainst += ga;
    if (gf >= 1 && ga >= 1) cur.ggCount += 1;
    if (gf + ga >= 3) cur.over25Count += 1;
    if (ga === 0) cur.cleanSheets += 1;
    cur.htGoals += htGf + htGa;
    teamAgg.set(key, cur);
  };

  for (const rnd of resultsData.rounds ?? []) {
    const rndNum = rnd.roundNumber ?? 0;
    const rndDate = rnd.expectedStart ? rnd.expectedStart.slice(0, 10) : '';
    for (const m of rnd.matches ?? []) {
      const home = m.homeTeam?.name?.trim() || '';
      const away = m.awayTeam?.name?.trim() || '';
      if (!home || !away) continue;

      const [homeFT, awayFT] = parseScorePair(m.score);
      const [homeHT, awayHT] = parseScorePair(m.halfTimeScore);
      bumpAgg(home, homeFT, awayFT, homeHT, awayHT);
      bumpAgg(away, awayFT, homeFT, awayHT, homeHT);

      const goalsList = Array.isArray(m.goals) ? m.goals : [];
      const scorers =
        goalsList.length > 0
          ? goalsList.map((g) => {
              const scorerSide = g.team === 'home' ? home : away;
              return `${scorerSide} (${g.minute ?? '?'}' · ${g.homeScore ?? 0}-${g.awayScore ?? 0})`;
            })
          : ['Aucun but'];

      recentResults.push({
        id: `api-${leagueId}-${rndNum}-${m.id ?? `${home}-${away}`}`,
        competition,
        round: `Round ${rndNum}`,
        date: rndDate,
        homeTeamFull: home,
        awayTeamFull: away,
        homeShort: home,
        awayShort: away,
        homeScoreFT: homeFT,
        awayScoreFT: awayFT,
        homeScoreHT: homeHT,
        awayScoreHT: awayHT,
        homeXG: Number((homeFT * 0.78 + 0.35).toFixed(2)),
        awayXG: Number((awayFT * 0.78 + 0.32).toFixed(2)),
        possessionHome: homeFT >= awayFT ? 53 : 47,
        shotsHome: Math.max(4, homeFT * 3 + 5),
        shotsAway: Math.max(4, awayFT * 3 + 4),
        scorers,
      });
    }
  }

  // 3. Build rich live TeamHistoricalStats from /ranking (or derived from /matches odds when /ranking is unavailable)
  const baselinePool =
    competition === 'english_league'
      ? ENGLISH_LEAGUE_TEAMS
      : competition === 'coupe_dafrique'
        ? CAN_TEAMS
        : [];

  const rawRankingTeams = Array.isArray(rankingData.teams) ? rankingData.teams : [];
  const rankingAvailable = rawRankingTeams.length > 0;

  let teams: TeamHistoricalStats[] = [];

  if (rankingAvailable) {
    teams = rawRankingTeams.map((rt, idx) => {
      const apiName = (rt.name || `Équipe ${idx + 1}`).trim();
      const norm = normalizeTeamKey(apiName);
      const baseline = baselinePool.find(
        (b) => normalizeTeamKey(b.fullName) === norm || normalizeTeamKey(b.shortName) === norm
      );
      const agg = teamAgg.get(norm);

      const won = rt.won ?? baseline?.wins ?? 0;
      const draw = rt.draw ?? baseline?.draws ?? 0;
      const lost = rt.lost ?? baseline?.losses ?? 0;
      const played = Math.max(1, won + draw + lost);
      const points = rt.points ?? won * 3 + draw;

      const sampleMatches = agg?.played ?? 0;
      const xgPerMatch =
        sampleMatches >= 3
          ? Number((agg!.goalsFor / sampleMatches).toFixed(2))
          : baseline?.xgPerMatch ?? 1.32;
      const xgaPerMatch =
        sampleMatches >= 3
          ? Number((agg!.goalsAgainst / sampleMatches).toFixed(2))
          : baseline?.xgaPerMatch ?? 1.26;

      const goalsFor =
        sampleMatches >= 3
          ? Math.round((agg!.goalsFor / sampleMatches) * played)
          : baseline?.goalsFor ?? Math.round(played * xgPerMatch);
      const goalsAgainst =
        sampleMatches >= 3
          ? Math.round((agg!.goalsAgainst / sampleMatches) * played)
          : baseline?.goalsAgainst ?? Math.round(played * xgaPerMatch);

      const ggRate =
        sampleMatches >= 4
          ? Math.round((agg!.ggCount / sampleMatches) * 100)
          : baseline?.ggRate ?? 52;
      const over25Rate =
        sampleMatches >= 4
          ? Math.round((agg!.over25Count / sampleMatches) * 100)
          : baseline?.over25Rate ?? 50;
      const cleanSheetRate =
        sampleMatches >= 4
          ? Math.round((agg!.cleanSheets / sampleMatches) * 100)
          : baseline?.cleanSheetRate ?? 28;
      const avgFirstHalfGoals =
        sampleMatches >= 4
          ? Number(((agg!.htGoals / sampleMatches) * 0.5).toFixed(2))
          : baseline?.avgFirstHalfGoals ?? 0.6;

      const ppg = points / played;
      const attackIndex = Math.min(
        96,
        Math.max(55, Math.round(52 + xgPerMatch * 19 + ppg * 3.5))
      );
      const defenseIndex = Math.min(
        95,
        Math.max(52, Math.round(92 - xgaPerMatch * 18 + ppg * 2.5))
      );

      const parsedForm = mapHistoryToForm(rt.history);

      return {
        id: `live-${leagueId}-${rt.position ?? idx + 1}-${norm.replace(/\s+/g, '-')}`,
        competition,
        shortName: apiName,
        fullName: apiName,
        code: baseline?.code ?? makeTeamCode(apiName),
        group: baseline?.group ?? `Pos #${rt.position ?? idx + 1}`,
        played,
        wins: won,
        draws: draw,
        losses: lost,
        goalsFor,
        goalsAgainst,
        points,
        xgPerMatch,
        xgaPerMatch,
        ggRate,
        over25Rate,
        cleanSheetRate,
        avgFirstHalfGoals,
        attackIndex,
        defenseIndex,
        form: parsedForm.length > 0 ? parsedForm : (baseline?.form ?? ['N', 'V', 'N', 'D', 'V']),
        stadium: baseline?.stadium ?? 'Virtual Arena',
        coach: baseline?.coach ?? 'InstantLeague API',
      };
    });
  } else {
    // Derive unique teams & market-implied power ratings from scheduled /matches rounds (e.g. Madagascar League 8040)
    const teamOddsMap = new Map<string, { displayName: string; winProbSum: number; count: number; over25Sum: number }>();

    for (const fx of allScheduledMatches) {
      const invH = 1 / fx.markets.odds1X2.home;
      const invD = 1 / fx.markets.odds1X2.draw;
      const invA = 1 / fx.markets.odds1X2.away;
      const sum = invH + invD + invA;
      const pH = invH / sum;
      const pA = invA / sum;
      const o25 =
        fx.markets.overUnder.over25 && fx.markets.overUnder.under25
          ? (1 / fx.markets.overUnder.over25) /
            (1 / fx.markets.overUnder.over25 + 1 / fx.markets.overUnder.under25)
          : 0.48;

      const hKey = normalizeTeamKey(fx.homeTeam);
      const hCur = teamOddsMap.get(hKey) ?? { displayName: fx.homeTeam, winProbSum: 0, count: 0, over25Sum: 0 };
      hCur.winProbSum += pH;
      hCur.over25Sum += o25;
      hCur.count += 1;
      teamOddsMap.set(hKey, hCur);

      const aKey = normalizeTeamKey(fx.awayTeam);
      const aCur = teamOddsMap.get(aKey) ?? { displayName: fx.awayTeam, winProbSum: 0, count: 0, over25Sum: 0 };
      aCur.winProbSum += pA;
      aCur.over25Sum += o25;
      aCur.count += 1;
      teamOddsMap.set(aKey, aCur);
    }

    teams = Array.from(teamOddsMap.entries())
      .map(([, val]) => ({
        name: val.displayName,
        avgWinProb: val.winProbSum / Math.max(1, val.count),
        avgO25: val.over25Sum / Math.max(1, val.count),
      }))
      .sort((a, b) => b.avgWinProb - a.avgWinProb || a.name.localeCompare(b.name))
      .map((entry, idx) => {
        const xg = Number((0.95 + entry.avgWinProb * 1.45).toFixed(2));
        const xga = Number((1.75 - entry.avgWinProb * 1.15).toFixed(2));
        return {
          id: `live-${leagueId}-matchderived-${idx + 1}`,
          competition,
          shortName: entry.name,
          fullName: entry.name,
          code: makeTeamCode(entry.name),
          group: `Pos #${idx + 1}`,
          played: 0,
          wins: 0,
          draws: 0,
          losses: 0,
          goalsFor: 0,
          goalsAgainst: 0,
          points: 0,
          xgPerMatch: xg,
          xgaPerMatch: xga,
          ggRate: 50,
          over25Rate: Math.round(entry.avgO25 * 100),
          cleanSheetRate: 30,
          avgFirstHalfGoals: 0.58,
          attackIndex: Math.min(92, Math.max(55, Math.round(58 + entry.avgWinProb * 60))),
          defenseIndex: Math.min(92, Math.max(55, Math.round(56 + entry.avgWinProb * 55))),
          form: [],
          stadium: 'Virtual Arena',
          coach: 'InstantLeague API',
        };
      });
  }

  return {
    competition,
    leagueId,
    roundNumber,
    expectedStart,
    upcomingMatches,
    allScheduledMatches,
    teams: teams.length > 0 ? teams : baselinePool,
    recentResults,
    rankingAvailable,
    fetchedAt: new Date().toISOString(),
    isLive: true,
  };
}

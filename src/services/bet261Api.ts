import {
  BetMarket,
  BetMarketItem,
  ConsensusExactScore,
  FormLetter,
  LeagueConfig,
  LeagueHistoryStats,
  LeagueId,
  LeagueSnapshot,
  LiveMatch,
  LiveRound,
  MatchSignalSummary,
  Odds1X2Item,
  ResultGoal,
  ResultMatch,
  ResultRound,
  SuggestedTicket,
  TeamStanding,
  TicketSelection,
  TotalGoalOption,
} from '../types/bet261';

export const BET261_LEAGUES: LeagueConfig[] = [
  { id: '8035', name: 'Angleterre', shortName: 'Angleterre', flag: 'ENG' },
  { id: '8036', name: 'Italie', shortName: 'Italie', flag: 'ITA' },
  { id: '8037', name: 'Espagne', shortName: 'Espagne', flag: 'ESP' },
  { id: '8042', name: 'France', shortName: 'France', flag: 'FRA' },
  { id: '8043', name: 'Allemagne', shortName: 'Allemagne', flag: 'DEU' },
  { id: '8044', name: 'Portugal', shortName: 'Portugal', flag: 'PRT' },
  { id: '8040', name: 'Madagascar League', shortName: 'Madagascar', flag: 'MDG' },
  { id: '8056', name: 'Champions League', shortName: 'Champions League', flag: 'UCL' },
  { id: '8060', name: "Coupe d'Afrique", shortName: "Coupe d'Afrique", flag: 'CAN' },
];

const PROXY_BASE = '/.netlify/functions/bet261-proxy';
const REQUEST_TIMEOUT_MS = 10000;
const MAX_RETRIES = 2;

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
let serverClockOffsetMs = 0;

/** Current UTC timestamp synchronized to Sporty-Tech's real server clock */
export function getSyncedNowMs(): number {
  return Date.now() + serverClockOffsetMs;
}

function updateServerClock(res: Response): void {
  const rawMs = res.headers.get('X-Sporty-Time-Ms');
  if (rawMs) {
    const parsed = Number(rawMs);
    if (Number.isFinite(parsed) && parsed > 1_600_000_000_000) {
      serverClockOffsetMs = parsed - Date.now();
      return;
    }
  }
  const dateHdr = res.headers.get('Date');
  if (dateHdr) {
    const parsed = Date.parse(dateHdr);
    if (Number.isFinite(parsed) && parsed > 1_600_000_000_000) {
      serverClockOffsetMs = parsed - Date.now();
    }
  }
}

export function normalizeTeamKey(name: string): string {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function buildProxyUrl(
  leagueId: LeagueId,
  endpoint: 'matches' | 'ranking' | 'results',
  params?: Record<string, string | number>
): string {
  const qs = new URLSearchParams({ leagueId, endpoint });
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      qs.set(k, String(v));
    }
  }
  return `${PROXY_BASE}?${qs.toString()}`;
}

async function fetchJsonWithRetry<T>(
  cacheKey: string,
  url: string,
  ttlMs: number,
  forceRefresh = false,
  timeoutMs = REQUEST_TIMEOUT_MS,
  maxRetries = MAX_RETRIES
): Promise<T> {
  const now = Date.now();
  if (!forceRefresh) {
    const cached = memoryCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.data as T;
    }
  }

  let lastError: unknown = null;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const timerId = window.setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      window.clearTimeout(timerId);

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      updateServerClock(res);
      const data = (await res.json()) as T;
      memoryCache.set(cacheKey, { data, expiresAt: Date.now() + ttlMs });
      return data;
    } catch (err) {
      window.clearTimeout(timerId);
      lastError = err;
      if (attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, 220 * (attempt + 1)));
      }
    }
  }

  const stale = memoryCache.get(cacheKey);
  if (stale) {
    return stale.data as T;
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('API BET261 temporairement indisponible.');
}

interface RawMatchItem {
  id?: number;
  shortName?: string;
  odds?: number;
  active?: boolean;
  bettingAllowed?: boolean;
}

interface RawEventBetType {
  betTypeId?: number;
  name?: string;
  betTypeName?: string;
  displayPriority?: number;
  active?: boolean;
  bettingAllowed?: boolean;
  eventBetTypeItems?: RawMatchItem[];
}

interface RawApiMatch {
  id?: number;
  name?: string;
  homeTeam?: { name?: string };
  awayTeam?: { name?: string };
  eventBetTypes?: RawEventBetType[];
}

interface RawApiRound {
  id?: number;
  roundNumber?: number;
  expectedStart?: string;
  matches?: RawApiMatch[];
}

interface RawMatchesResponse {
  rounds?: RawApiRound[];
  betTypes?: Array<{ id?: number; name?: string }>;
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
}

interface RawResultMatch {
  id?: number;
  name?: string;
  homeTeam?: { name?: string };
  awayTeam?: { name?: string };
  score?: string;
  halfTimeScore?: string;
  goals?: Array<{
    minute?: number;
    homeScore?: number;
    awayScore?: number;
    team?: string;
  }>;
}

interface RawResultsResponse {
  rounds?: Array<{
    roundNumber?: number;
    expectedStart?: string;
    matches?: RawResultMatch[];
  }>;
}

function isValidOdd(odds: unknown): odds is number {
  return typeof odds === 'number' && Number.isFinite(odds) && odds >= 0.9;
}

function mapFormHistory(history?: string[]): FormLetter[] {
  if (!Array.isArray(history)) return [];
  return history.slice(-5).map((entry) => {
    const low = String(entry || '').toLowerCase();
    if (low === 'won' || low === 'w' || low === 'v') return 'V';
    if (low === 'draw' || low === 'd' || low === 'n') return 'N';
    return 'D';
  });
}

function normalizeItems(items: BetMarketItem[]): Array<{
  shortName: string;
  odds: number;
  prob: number;
}> {
  if (items.length === 0) return [];
  const sum = items.reduce((acc, it) => acc + it.impliedProb, 0);
  if (sum <= 0) return [];
  return items.map((it) => ({
    shortName: it.shortName,
    odds: it.odds,
    prob: (it.impliedProb / sum) * 100,
  }));
}

function parseScoreKey(raw: string): [number, number] | null {
  const m = /^(\d+)\s*[:\-]\s*(\d+)$/.exec(raw.trim());
  if (!m) return null;
  return [Number(m[1]), Number(m[2])];
}

function teamOUToDistribution(markets: BetMarket[], betTypeId: number): number[] | null {
  const relevant = markets.filter((m) => m.betTypeId === betTypeId);
  if (relevant.length === 0) return null;
  const lineOverProb = new Map<number, number>();
  for (const mkt of relevant) {
    const norm = normalizeItems(mkt.items);
    for (const it of norm) {
      const sn = it.shortName.replace(/\s+/g, '');
      const match = /^([<>])(\d+\.\d+)$/.exec(sn);
      if (!match) continue;
      const line = Number(match[2]);
      if (match[1] === '>') {
        lineOverProb.set(line, it.prob / 100);
      } else if (!lineOverProb.has(line)) {
        lineOverProb.set(line, 1 - it.prob / 100);
      }
    }
  }
  const pOver05 = lineOverProb.get(0.5);
  const pOver15 = lineOverProb.get(1.5);
  const pOver25 = lineOverProb.get(2.5);
  const pOver35 = lineOverProb.get(3.5);
  if (pOver05 === undefined && pOver15 === undefined) return null;

  const p0 = pOver05 !== undefined ? Math.max(0.005, 1 - pOver05) : 0.25;
  const p1 =
    pOver05 !== undefined && pOver15 !== undefined
      ? Math.max(0.005, pOver05 - pOver15)
      : 0.35;
  const p2 =
    pOver15 !== undefined && pOver25 !== undefined
      ? Math.max(0.005, pOver15 - pOver25)
      : 0.22;
  const p3 =
    pOver25 !== undefined && pOver35 !== undefined
      ? Math.max(0.005, pOver25 - pOver35)
      : 0.11;
  const p4 = pOver35 !== undefined ? Math.max(0.004, pOver35 * 0.65) : 0.05;
  const p5 = pOver35 !== undefined ? Math.max(0.002, pOver35 * 0.35) : 0.02;

  const raw = [p0, p1, p2, p3, p4, p5];
  const s = raw.reduce((a, b) => a + b, 0);
  return raw.map((v) => v / s);
}

function computeTeamStrength(
  standing: TeamStanding | undefined,
  totalTeams: number
): number {
  if (!standing) return 0.5;
  const maxIdx = Math.max(1, totalTeams - 1);
  const posScore = Math.max(0, Math.min(1, 1 - (standing.position - 1) / maxIdx));
  // Pure ranking basis (position + points ratio) as requested
  const maxPts = Math.max(1, standing.played * 3);
  const ptsScore = standing.played > 0 ? Math.max(0, Math.min(1, standing.points / maxPts)) : posScore;
  return posScore * 0.65 + ptsScore * 0.35;
}

/**
 * Multi-market API + Ranking/Form exact score consensus engine:
 * - Enforces strict >= 50% threshold before picking a straight 1X2 victory (1 or 2).
 * - Combines 30081 (Score exact FT), 30082 x 30105 (1H x 2H convolution),
 *   30095 x 30096 (Team O/U ladder marginals), cross-checked against 30083/30085/30087/30090/30091/30099,
 *   plus real /ranking position & 5-match form.
 * - Unifies topTotalGoals[0] and topScores[0] so BUT and SCORE always match identically.
 */
function buildSignals(
  markets: BetMarket[],
  odds1X2: LiveMatch['odds1X2'],
  homeStanding?: TeamStanding,
  awayStanding?: TeamStanding,
  totalTeams = 20,
  leagueStats?: LeagueHistoryStats
): MatchSignalSummary {
  const MAX_G = 5;
  const csMarket = markets.find((m) => m.betTypeId === 30081 || m.name.toLowerCase() === 'score exact');
  const htCsMarket = markets.find((m) => m.betTypeId === 30082);
  const shCsMarket = markets.find((m) => m.betTypeId === 30105);
  const tgMarket = markets.find((m) => m.betTypeId === 30090 || m.name.toLowerCase() === 'total de buts');
  const bttsMarket = markets.find((m) => m.betTypeId === 30091 || m.name.toLowerCase() === 'g/ng');
  const dcMarket = markets.find((m) => m.betTypeId === 30085 || m.name.toLowerCase().includes('double chance'));
  const ht1X2Market = markets.find((m) => m.betTypeId === 30084 || m.name.toLowerCase().includes('mi-tps 1x2'));
  const oddEvenMarket = markets.find((m) => m.betTypeId === 30099);
  const resBttsMarket = markets.find((m) => m.betTypeId === 30094);
  const resTotalMarket = markets.find((m) => m.betTypeId === 30093);
  const htFtMarket = markets.find((m) => m.betTypeId === 30089);
  const homeBttsMarket = markets.find((m) => m.betTypeId === 30097);
  const awayBttsMarket = markets.find((m) => m.betTypeId === 30098);
  const fttsMarket = markets.find((m) => m.betTypeId === 30101);
  const multiGoalsMarket = markets.find((m) => m.betTypeId === 30102);

  // Best single 1X2
  const fCandidates: Array<{ label: string; odds: number; prob: number }> = [];
  if (odds1X2.home) fCandidates.push({ label: '1', odds: odds1X2.home.odds, prob: odds1X2.home.normalizedProb });
  if (odds1X2.draw) fCandidates.push({ label: 'X', odds: odds1X2.draw.odds, prob: odds1X2.draw.normalizedProb });
  if (odds1X2.away) fCandidates.push({ label: '2', odds: odds1X2.away.odds, prob: odds1X2.away.normalizedProb });
  fCandidates.sort((a, b) => b.prob - a.prob);
  const fav1X2 = fCandidates[0] ?? { label: '—', odds: 0, prob: 0 };

  // Best DC
  const dcNorm = dcMarket ? normalizeItems(dcMarket.items).sort((a, b) => b.prob - a.prob) : [];
  const bestDC = dcNorm[0] ?? null;

  // Best MT 1X2
  const mtNorm = ht1X2Market ? normalizeItems(ht1X2Market.items).sort((a, b) => b.prob - a.prob) : [];
  const bestMT = mtNorm[0] ?? null;

  // Strict small-odd rule (cote + classement):
  // - If the small odd (1 or 2) has prob >= 50% -> take victory (1 or 2).
  // - If the small odd (1 or 2) has prob < 50% -> NEVER take it; take the opponent (adven: X2 or 1X)!
  const homeProb = odds1X2.home?.normalizedProb ?? 0;
  const awayProb = odds1X2.away?.normalizedProb ?? 0;
  const smallOddSide: '1' | '2' | null =
    homeProb === 0 && awayProb === 0 ? null : homeProb >= awayProb ? '1' : '2';
  const smallOddProb = smallOddSide === '1' ? homeProb : smallOddSide === '2' ? awayProb : 0;
  const smallOddOdds = smallOddSide === '1' ? (odds1X2.home?.odds ?? null) : (odds1X2.away?.odds ?? null);
  const victoryBlocked = Boolean(smallOddSide && smallOddProb < 50);
  const opponentDCKey: 'X2' | '1X' | null = victoryBlocked
    ? smallOddSide === '1'
      ? 'X2'
      : '1X'
    : null;
  const opponentDC = opponentDCKey
    ? dcNorm.find((d) => d.shortName.toUpperCase() === opponentDCKey) ?? null
    : null;
  const opponent1X2 =
    smallOddSide === '1'
      ? odds1X2.away
        ? { label: '2', odds: odds1X2.away.odds, prob: odds1X2.away.normalizedProb }
        : null
      : odds1X2.home
        ? { label: '1', odds: odds1X2.home.odds, prob: odds1X2.home.normalizedProb }
        : null;

  let mainCategory: '1X2' | 'DC' | 'MT' = '1X2';
  let mainLabel = fav1X2.label;
  let mainOdds: number | null = fav1X2.odds || null;
  let mainProb = fav1X2.prob;

  if (!victoryBlocked && smallOddSide && smallOddProb >= 50) {
    // >= 50%: clear victory pick!
    mainCategory = '1X2';
    mainLabel = smallOddSide;
    mainOdds = smallOddOdds;
    mainProb = smallOddProb;
  } else if (victoryBlocked && opponentDC) {
    // < 50%: take opponent Double Chance (X2 when 1 < 50%, 1X when 2 < 50%)
    mainCategory = 'DC';
    mainLabel = opponentDC.shortName;
    mainOdds = opponentDC.odds;
    mainProb = opponentDC.prob;
  } else if (victoryBlocked && opponent1X2) {
    // Fallback if DC market absent: opponent single side
    mainCategory = '1X2';
    mainLabel = opponent1X2.label;
    mainOdds = opponent1X2.odds;
    mainProb = opponent1X2.prob;
  } else if (bestDC && bestDC.prob > fav1X2.prob) {
    mainCategory = 'DC';
    mainLabel = bestDC.shortName;
    mainOdds = bestDC.odds;
    mainProb = bestDC.prob;
  }

  // Over/Under 2.5 (preferred), with real normalized prob from 30087
  const ouMarkets = markets.filter((m) => m.betTypeId === 30087 || m.name === '+/-');
  const ouLines = new Map<string, Array<{ shortName: string; odds: number; prob: number }>>();
  for (const mkt of ouMarkets) {
    const items = normalizeItems(mkt.items);
    for (const it of items) {
      const m = /([<>])\s*(\d+\.\d+)/.exec(it.shortName);
      if (!m) continue;
      const lineKey = m[2];
      const arr = ouLines.get(lineKey) ?? [];
      arr.push({ shortName: `${m[1]} ${m[2].replace('.', ',')}`, odds: it.odds, prob: it.prob });
      ouLines.set(lineKey, arr);
    }
  }
  const line25 = (ouLines.get('2.5') ?? []).sort((a, b) => b.prob - a.prob)[0];
  const line15 = (ouLines.get('1.5') ?? []).sort((a, b) => b.prob - a.prob)[0];
  const line35 = (ouLines.get('3.5') ?? []).sort((a, b) => b.prob - a.prob)[0];
  const bestOU = line25 ?? line35 ?? line15 ?? null;

  // BTTS (G/NG)
  const bttsNorm = bttsMarket ? normalizeItems(bttsMarket.items).sort((a, b) => b.prob - a.prob) : [];
  const bestBtts = bttsNorm[0] ?? null;

  // --- BUILD MULTI-MARKET EXACT SCORE CONSENSUS MATRIX ---
  const initMatrix = () =>
    Array.from({ length: MAX_G + 1 }, () => Array<number>(MAX_G + 1).fill(0));
  const normalizeMatrix = (mat: number[][]) => {
    let s = 0;
    for (let i = 0; i <= MAX_G; i += 1) {
      for (let j = 0; j <= MAX_G; j += 1) s += mat[i][j];
    }
    if (s <= 0) return mat;
    for (let i = 0; i <= MAX_G; i += 1) {
      for (let j = 0; j <= MAX_G; j += 1) mat[i][j] /= s;
    }
    return mat;
  };

  let marketsCount = 0;
  const oddsByScore = new Map<string, number>();
  let rawMinOddScore: string | null = null;

  const matCS = initMatrix();
  let hasCS = false;
  if (csMarket && csMarket.items.length > 0) {
    marketsCount += 1;
    hasCS = true;
    let minOdd = Infinity;
    for (const it of csMarket.items) {
      const parsed = parseScoreKey(it.shortName);
      if (!parsed) continue;
      const [h, a] = parsed;
      const key = `${h}:${a}`;
      oddsByScore.set(key, it.odds);
      if (it.odds < minOdd) {
        minOdd = it.odds;
        rawMinOddScore = key;
      }
      if (h <= MAX_G && a <= MAX_G) {
        matCS[h][a] = it.impliedProb;
      }
    }
    normalizeMatrix(matCS);
  }

  // Independent source 2: 1st Half CS x 2nd Half CS convolution
  const matHalfConv = initMatrix();
  let hasHalfConv = false;
  if (htCsMarket && shCsMarket && htCsMarket.items.length > 0 && shCsMarket.items.length > 0) {
    marketsCount += 2;
    hasHalfConv = true;
    const htItems = normalizeItems(htCsMarket.items)
      .map((it) => ({ p: parseScoreKey(it.shortName), prob: it.prob / 100 }))
      .filter((x): x is { p: [number, number]; prob: number } => Boolean(x.p));
    const shItems = normalizeItems(shCsMarket.items)
      .map((it) => ({ p: parseScoreKey(it.shortName), prob: it.prob / 100 }))
      .filter((x): x is { p: [number, number]; prob: number } => Boolean(x.p));

    for (const h1 of htItems) {
      for (const h2 of shItems) {
        const fh = h1.p[0] + h2.p[0];
        const fa = h1.p[1] + h2.p[1];
        if (fh <= MAX_G && fa <= MAX_G) {
          matHalfConv[fh][fa] += h1.prob * h2.prob;
        }
      }
    }
    normalizeMatrix(matHalfConv);
  }

  // Independent source 3: Home & Away Team Goals O/U marginals (30095 x 30096)
  const hDist = teamOUToDistribution(markets, 30095);
  const aDist = teamOUToDistribution(markets, 30096);
  const matTeamOU = initMatrix();
  let hasTeamOU = false;
  if (hDist && aDist) {
    marketsCount += 2;
    hasTeamOU = true;
    for (let i = 0; i <= MAX_G; i += 1) {
      for (let j = 0; j <= MAX_G; j += 1) {
        matTeamOU[i][j] = hDist[i] * aDist[j];
      }
    }
    normalizeMatrix(matTeamOU);
  }

  // Blend available independent matrices anchored on real 30081 FT CS market
  const consensus = initMatrix();
  const wCS = hasCS ? 0.42 : 0;
  const wHalf = hasHalfConv ? 0.30 : 0;
  const wTeam = hasTeamOU ? 0.28 : 0;
  const wSum = wCS + wHalf + wTeam;

  for (let i = 0; i <= MAX_G; i += 1) {
    for (let j = 0; j <= MAX_G; j += 1) {
      if (wSum > 0) {
        consensus[i][j] = (wCS * matCS[i][j] + wHalf * matHalfConv[i][j] + wTeam * matTeamOU[i][j]) / wSum;
      } else {
        consensus[i][j] = 1 / ((MAX_G + 1) * (MAX_G + 1));
      }
    }
  }

  // Cross-market Bayesian likelihood damping using 30090, 30091, 30099, 30094
  const tgOddsByNum = new Map<number, number>();
  const tgProbByNum = new Map<number, number>();
  if (tgMarket && tgMarket.items.length > 0) {
    marketsCount += 1;
    for (const it of normalizeItems(tgMarket.items)) {
      const g = Number(it.shortName.trim());
      if (Number.isInteger(g) && g >= 0 && g <= 6) {
        tgOddsByNum.set(g, it.odds);
        tgProbByNum.set(g, it.prob / 100);
      }
    }
  }
  const oddEvenNorm = oddEvenMarket ? normalizeItems(oddEvenMarket.items) : [];
  if (oddEvenNorm.length > 0) marketsCount += 1;
  const pOdd = oddEvenNorm.find((x) => x.shortName.toLowerCase().includes('impair'))?.prob;
  const pEven = oddEvenNorm.find((x) => x.shortName.toLowerCase().includes('pair'))?.prob;
  const bttsYesProb = bttsNorm.find((x) => x.shortName.toLowerCase().startsWith('oui'))?.prob;
  if (bttsNorm.length > 0) marketsCount += 1;
  if (resBttsMarket && resBttsMarket.items.length > 0) marketsCount += 1;
  if (resTotalMarket && resTotalMarket.items.length > 0) marketsCount += 1;
  if (htFtMarket && htFtMarket.items.length > 0) marketsCount += 1;
  if (fttsMarket && fttsMarket.items.length > 0) marketsCount += 1;
  if (multiGoalsMarket && multiGoalsMarket.items.length > 0) marketsCount += 1;
  if (homeBttsMarket && homeBttsMarket.items.length > 0) marketsCount += 1;
  if (awayBttsMarket && awayBttsMarket.items.length > 0) marketsCount += 1;
  if (bestDC) marketsCount += 1;

  // Unbiased match-specific BTTS (G/NG):
  // Follows THIS match's real API odds & team scoring probabilities (never forced to Non or Oui!):
  // - 30091 (G/NG) de-vigged: 0.58
  // - 30097 x 30098 (exact home/away "marque >= 1") or 30095 x 30096 fallback: 0.20
  // - Independent Exact-Score matrix BTTS sum: 0.15
  // - Real league /results BTTS rate (single gentle weight 0.07 ONLY, NO double shrinkage!): 0.07
  const bttsYesSources: Array<{ val: number; w: number }> = [];

  if (bttsMarket && bttsMarket.items.length >= 2) {
    const bn = normalizeItems(bttsMarket.items);
    const yesItem = bn.find((x) => {
      const l = x.shortName.toLowerCase();
      return l.startsWith('oui') || l === 'g' || l === 'yes';
    });
    const noItem = bn.find((x) => {
      const l = x.shortName.toLowerCase();
      return l.startsWith('non') || l === 'ng' || l === 'no';
    });
    if (yesItem && noItem) {
      bttsYesSources.push({ val: yesItem.prob, w: 0.58 });
    }
  }

  // Exact team-to-score probabilities from 30097 / 30098 (preferred) or 30095 / 30096
  const findYesProb = (mkt: BetMarket | undefined): number | null => {
    if (!mkt || mkt.items.length < 2) return null;
    const norm = normalizeItems(mkt.items);
    const yes = norm.find((x) => {
      const l = x.shortName.toLowerCase();
      return l.startsWith('oui') || l === 'yes';
    });
    return yes ? yes.prob / 100 : null;
  };
  const pHScoreExact = findYesProb(homeBttsMarket) ?? (hDist ? Math.max(0, Math.min(1, 1 - hDist[0])) : null);
  const pAScoreExact = findYesProb(awayBttsMarket) ?? (aDist ? Math.max(0, Math.min(1, 1 - aDist[0])) : null);

  let bttsCleanSheetRisk: number | null = null;
  if (pHScoreExact !== null && pAScoreExact !== null) {
    bttsCleanSheetRisk = Math.max(1 - pHScoreExact, 1 - pAScoreExact) * 100;
    bttsYesSources.push({ val: pHScoreExact * pAScoreExact * 100, w: 0.20 });
  }

  let matBttsYes = 0;
  for (let i = 1; i <= MAX_G; i += 1) {
    for (let j = 1; j <= MAX_G; j += 1) matBttsYes += consensus[i][j];
  }
  bttsYesSources.push({ val: matBttsYes * 100, w: 0.15 });

  const hasLeagueBttsPrior = Boolean(leagueStats && leagueStats.totalMatches >= 20);
  if (hasLeagueBttsPrior) {
    bttsYesSources.push({ val: leagueStats!.bttsPct, w: 0.07 });
  }

  const bttsWSum = bttsYesSources.reduce((acc, s) => acc + s.w, 0);
  const rawBlendedBttsYes =
    bttsWSum > 0
      ? bttsYesSources.reduce((acc, s) => acc + s.val * s.w, 0) / bttsWSum
      : bttsYesProb ?? 50;

  // Keep true API direction — NO double shrinkage dragging Oui down to Non!
  const calibratedBttsYes = Math.max(14, Math.min(86, rawBlendedBttsYes));
  const calibratedBttsNo = 100 - calibratedBttsYes;

  const bttsPickIsYes = calibratedBttsYes >= 50;
  const bttsPickProb = bttsPickIsYes ? calibratedBttsYes : calibratedBttsNo;

  // Honest reliability tier aligned with actual match probabilities (never forced)
  const bttsReliability: 'FIABLE' | 'PRUDENT' | 'INCERTAIN' =
    bttsPickProb >= 64 &&
    (!bttsPickIsYes || bttsCleanSheetRisk === null || bttsCleanSheetRisk < 40) &&
    (bttsPickIsYes || bttsCleanSheetRisk === null || bttsCleanSheetRisk >= 42)
      ? 'FIABLE'
      : bttsPickProb >= 56
        ? 'PRUDENT'
        : 'INCERTAIN';

  const bttsYesOddItem = bttsMarket?.items.find((it) => {
    const l = it.shortName.toLowerCase();
    return l.startsWith('oui') || l === 'g' || l === 'yes';
  });
  const bttsNoOddItem = bttsMarket?.items.find((it) => {
    const l = it.shortName.toLowerCase();
    return l.startsWith('non') || l === 'ng' || l === 'no';
  });
  const verifiedBtts =
    bttsYesSources.length > 0
      ? {
          shortName: bttsPickIsYes ? 'Oui' : 'Non',
          odds: bttsPickIsYes ? (bttsYesOddItem?.odds ?? null) : (bttsNoOddItem?.odds ?? null),
          prob: bttsPickProb,
        }
      : bestBtts;

  // --- EXTRACT JOINT API MARKET DISTRIBUTIONS FOR STRONGER SCORE EXACT & TOTAL DE BUTS ---
  // 1) 30093: 1X2 & Total (e.g. "1 / > 1.5", "X / < 1.5", "2 / > 1.5")
  const resTotalProb = new Map<string, number>();
  const matResTotalProb = new Map<string, number>();
  if (resTotalMarket && resTotalMarket.items.length >= 4) {
    for (const it of normalizeItems(resTotalMarket.items)) {
      const m = /^([1X2])\s*\/\s*([<>])\s*(\d+(?:\.\d+)?)$/i.exec(it.shortName.trim());
      if (!m) continue;
      resTotalProb.set(`${m[1].toUpperCase()}_${m[2]}_${m[3]}`, it.prob / 100);
    }
  }

  // 2) 30094: 1X2 & G/NG (joint winner + both/only-one/0-0)
  const resBttsProb = new Map<string, number>();
  const matResBttsProb = new Map<string, number>();
  if (resBttsMarket && resBttsMarket.items.length >= 4) {
    for (const it of normalizeItems(resBttsMarket.items)) {
      const l = it.shortName.toLowerCase();
      let bucket: string | null = null;
      if (l.startsWith('1') && (l.includes('deux') || l.includes('both'))) bucket = '1_YES';
      else if (l.startsWith('1')) bucket = '1_NO';
      else if (l.startsWith('x') && (l.includes('aucun') || l.includes('0'))) bucket = 'X_00';
      else if (l.startsWith('x') && (l.includes('deux') || l.includes('both'))) bucket = 'X_YES';
      else if (l.startsWith('2') && (l.includes('deux') || l.includes('both'))) bucket = '2_YES';
      else if (l.startsWith('2')) bucket = '2_NO';
      if (bucket) resBttsProb.set(bucket, (resBttsProb.get(bucket) ?? 0) + it.prob / 100);
    }
  }

  // 3) 30102: Multi-Buts (0-2, 1-3, 2-4, >4)
  const multiGoalBuckets: Array<{ min: number; max: number; apiProb: number; matProb: number }> = [];
  if (multiGoalsMarket && multiGoalsMarket.items.length >= 2) {
    for (const it of normalizeItems(multiGoalsMarket.items)) {
      const l = it.shortName.toLowerCase();
      if (l.includes('0, 1') || l.includes('0-2') || l.includes('0,1,2')) {
        multiGoalBuckets.push({ min: 0, max: 2, apiProb: it.prob / 100, matProb: 0 });
      } else if (l.includes('1, 2') || l.includes('1-3') || l.includes('1,2,3')) {
        multiGoalBuckets.push({ min: 1, max: 3, apiProb: it.prob / 100, matProb: 0 });
      } else if (l.includes('2, 3') || l.includes('2-4') || l.includes('2,3,4')) {
        multiGoalBuckets.push({ min: 2, max: 4, apiProb: it.prob / 100, matProb: 0 });
      } else if (l.includes('supérieur à 4') || l.includes('> 4') || l.includes('5+')) {
        multiGoalBuckets.push({ min: 5, max: 12, apiProb: it.prob / 100, matProb: 0 });
      }
    }
  }

  // 4) 30089: HT/FT aggregated to FT 1 / X / 2
  const htFtWinner = { '1': 0, X: 0, '2': 0 };
  let hasHtFt = false;
  if (htFtMarket && htFtMarket.items.length >= 3) {
    for (const it of normalizeItems(htFtMarket.items)) {
      const parts = it.shortName.split('/');
      const ft = parts[1]?.trim().toUpperCase();
      if (ft === '1' || ft === 'X' || ft === '2') {
        htFtWinner[ft] += it.prob / 100;
        hasHtFt = true;
      }
    }
  }

  // 5) 30101: FTTS ("Pas de but" = direct 0:0 probability check)
  let noGoalProbApi: number | null = null;
  if (fttsMarket && fttsMarket.items.length >= 2) {
    const noGoal = normalizeItems(fttsMarket.items).find((it) => {
      const l = it.shortName.toLowerCase();
      return l.includes('pas de but') || l.includes('no goal') || l.includes('aucun');
    });
    if (noGoal) noGoalProbApi = noGoal.prob / 100;
  }

  // Compute matrix marginals BEFORE Bayesian smoothing
  const matTgRaw = Array<number>(MAX_G * 2 + 1).fill(0);
  const matFtWinner = { '1': 0, X: 0, '2': 0 };
  for (let i = 0; i <= MAX_G; i += 1) {
    for (let j = 0; j <= MAX_G; j += 1) {
      const p = consensus[i][j];
      const tot = i + j;
      matTgRaw[tot] += p;
      const side = i > j ? '1' : i === j ? 'X' : '2';
      matFtWinner[side] += p;

      const rtKey = `${side}_${tot > 1 ? '>' : '<'}_1.5`;
      if (resTotalProb.has(rtKey)) {
        matResTotalProb.set(rtKey, (matResTotalProb.get(rtKey) ?? 0) + p);
      }
      const rbKey =
        side === 'X'
          ? tot === 0
            ? 'X_00'
            : 'X_YES'
          : i >= 1 && j >= 1
            ? `${side}_YES`
            : `${side}_NO`;
      if (resBttsProb.has(rbKey)) {
        matResBttsProb.set(rbKey, (matResBttsProb.get(rbKey) ?? 0) + p);
      }
      for (const b of multiGoalBuckets) {
        if (tot >= b.min && tot <= b.max) b.matProb += p;
      }
    }
  }

  // Incorporate ranking, strict 50% small-odd rule, AND all BET261 joint markets into Exact Score consensus
  const hasRanking = Boolean(homeStanding && awayStanding);
  const homeStrength = computeTeamStrength(homeStanding, totalTeams);
  const awayStrength = computeTeamStrength(awayStanding, totalTeams);
  const rankDiff = hasRanking ? homeStrength - awayStrength : 0; // -1..+1
  const bttsEdge = (calibratedBttsYes - 50) / 50; // smooth edge, ~0 near 50/50

  for (let i = 0; i <= MAX_G; i += 1) {
    for (let j = 0; j <= MAX_G; j += 1) {
      let mult = 1;
      const tot = i + j;
      const side = i > j ? '1' : i === j ? 'X' : '2';

      if (hasRanking && Math.abs(rankDiff) > 0.04) {
        mult *= Math.max(0.74, Math.min(1.36, Math.exp(rankDiff * 0.28 * (i - j))));
      }
      // Enforce the small-odd < 50% -> opponent (adven) rule directly inside Exact Score consensus!
      if (victoryBlocked && opponentDCKey) {
        const matchesAdven =
          (opponentDCKey === 'X2' && j >= i) ||
          (opponentDCKey === '1X' && i >= j);
        mult *= matchesAdven ? 1.24 : 0.78;
      } else if (!victoryBlocked && smallOddSide && smallOddProb >= 50) {
        const matchesFavWin =
          (smallOddSide === '1' && i > j) ||
          (smallOddSide === '2' && j > i);
        mult *= matchesFavWin ? 1.15 : 0.92;
      }
      // 30090 Total de buts Bayesian smoothing
      const apiTg = tgProbByNum.get(tot);
      const curTg = matTgRaw[tot];
      if (apiTg !== undefined && curTg > 0.005) {
        const ratio = Math.max(0.8, Math.min(1.22, apiTg / curTg));
        mult *= 0.55 + 0.45 * ratio;
      }
      // 30093 (1X2 & Total) joint reinforcement
      const rtKey = `${side}_${tot > 1 ? '>' : '<'}_1.5`;
      const apiRt = resTotalProb.get(rtKey);
      const curRt = matResTotalProb.get(rtKey) ?? 0;
      if (apiRt !== undefined && curRt > 0.008) {
        const ratio = Math.max(0.82, Math.min(1.2, apiRt / curRt));
        mult *= 0.65 + 0.35 * ratio;
      }
      // 30094 (1X2 & G/NG) joint reinforcement
      const rbKey =
        side === 'X'
          ? tot === 0
            ? 'X_00'
            : 'X_YES'
          : i >= 1 && j >= 1
            ? `${side}_YES`
            : `${side}_NO`;
      const apiRb = resBttsProb.get(rbKey);
      const curRb = matResBttsProb.get(rbKey) ?? 0;
      if (apiRb !== undefined && curRb > 0.008) {
        const ratio = Math.max(0.82, Math.min(1.2, apiRb / curRb));
        mult *= 0.65 + 0.35 * ratio;
      }
      // 30089 HT/FT FT-winner reinforcement
      if (hasHtFt && matFtWinner[side] > 0.02) {
        const ratio = Math.max(0.85, Math.min(1.18, htFtWinner[side] / matFtWinner[side]));
        mult *= 0.72 + 0.28 * ratio;
      }
      // 30101 FTTS ("Pas de but") direct 0:0 check
      if (noGoalProbApi !== null && tot === 0 && consensus[0][0] > 0.005) {
        const ratio = Math.max(0.78, Math.min(1.25, noGoalProbApi / consensus[0][0]));
        mult *= 0.65 + 0.35 * ratio;
      }
      // 30102 Multi-Buts range reinforcement (strongest overlapping bucket)
      if (multiGoalBuckets.length > 0) {
        let mSum = 0;
        let mCnt = 0;
        for (const b of multiGoalBuckets) {
          if (tot >= b.min && tot <= b.max && b.matProb > 0.02) {
            mSum += Math.max(0.85, Math.min(1.18, b.apiProb / b.matProb));
            mCnt += 1;
          }
        }
        if (mCnt > 0) {
          mult *= 0.75 + 0.25 * (mSum / mCnt);
        }
      }
      // Smooth edge-proportional BTTS nudge (virtually 1.00x near 50/50 — never flips coin-flip scores!)
      if (verifiedBtts && Math.abs(bttsEdge) > 0.12) {
        const scoreIsBoth = i >= 1 && j >= 1;
        const aligns = bttsEdge > 0 ? scoreIsBoth : !scoreIsBoth;
        const nudge = Math.min(0.1, (Math.abs(bttsEdge) - 0.12) * 0.24);
        mult *= aligns ? 1 + nudge : 1 - nudge * 0.85;
      }
      consensus[i][j] *= mult;
    }
  }
  normalizeMatrix(consensus);

  const bestMultiBucket = [...multiGoalBuckets].sort((a, b) => b.apiProb - a.apiProb)[0] ?? null;

  // Build candidate checklist (cote + classement + all API joint markets)
  const candidates: Array<ConsensusExactScore & { rawProb: number }> = [];
  for (let i = 0; i <= MAX_G; i += 1) {
    for (let j = 0; j <= MAX_G; j += 1) {
      const tot = i + j;
      let matched = 0;
      let totalChecks = 0;

      // Check 1: Victory (>= 50%) OR Opponent/Draw (adven when small odd < 50%)
      if (victoryBlocked && opponentDCKey) {
        totalChecks += 1;
        const ok =
          (opponentDCKey === 'X2' && j >= i) ||
          (opponentDCKey === '1X' && i >= j);
        if (ok) matched += 1;
      } else if (!victoryBlocked && smallOddSide && smallOddProb >= 50) {
        totalChecks += 1;
        const dir = i > j ? '1' : i === j ? 'X' : '2';
        if (dir === smallOddSide) matched += 1;
      }
      // Check 2: Double chance best side
      if (bestDC) {
        totalChecks += 1;
        const targetDC = opponentDCKey ?? bestDC.shortName.toUpperCase();
        const ok =
          (targetDC === '1X' && i >= j) ||
          (targetDC === 'X2' && j >= i) ||
          (targetDC === '12' && i !== j);
        if (ok) matched += 1;
      }
      // Check 3: O/U 2.5
      if (line25) {
        totalChecks += 1;
        const isOver = line25.shortName.startsWith('>');
        if ((isOver && tot >= 3) || (!isOver && tot <= 2)) matched += 1;
      }
      // Check 4: Multi-Buts (30102) top API goal range
      if (bestMultiBucket) {
        totalChecks += 1;
        if (tot >= bestMultiBucket.min && tot <= bestMultiBucket.max) matched += 1;
      }
      // Check 5: Verified G/NG — ONLY count when G/NG is NOT an uncertain 50/50 coin-flip!
      if (verifiedBtts && bttsReliability !== 'INCERTAIN') {
        totalChecks += 1;
        if ((bttsPickIsYes && i >= 1 && j >= 1) || (!bttsPickIsYes && (i === 0 || j === 0))) {
          matched += 1;
        }
      }
      // Check 5: Pair / Impair
      if (pOdd !== undefined && pEven !== undefined) {
        totalChecks += 1;
        const preferEven = pEven >= pOdd;
        if ((preferEven && tot % 2 === 0) || (!preferEven && tot % 2 === 1)) matched += 1;
      }
      // Check 6: Ranking direction (position + points)
      if (hasRanking) {
        totalChecks += 1;
        if (
          (rankDiff > 0.1 && i > j) ||
          (rankDiff < -0.1 && j > i) ||
          (Math.abs(rankDiff) <= 0.1 && Math.abs(i - j) <= 1)
        ) {
          matched += 1;
        }
      }

      const key = `${i}:${j}`;
      const rawProb = consensus[i][j] * 100;
      const ratio = totalChecks > 0 ? matched / totalChecks : 0.5;
      candidates.push({
        score: key,
        homeGoals: i,
        awayGoals: j,
        odds: oddsByScore.get(key) ?? null,
        prob: rawProb,
        rawProb,
        signalsMatched: matched,
        signalsTotal: totalChecks,
        isStrong: rawProb >= 13 && ratio >= 0.6,
      });
    }
  }

  // Rank Score Exact strictly by true multi-market Bayesian posterior probability (rawProb),
  // using signalsMatched ONLY as a tie-breaker within 0.35% so a lower-% score NEVER steals #1!
  candidates.sort((a, b) => {
    const diff = b.rawProb - a.rawProb;
    if (Math.abs(diff) >= 0.35) return diff;
    const ratioA = a.signalsTotal > 0 ? a.signalsMatched / a.signalsTotal : 0.5;
    const ratioB = b.signalsTotal > 0 ? b.signalsMatched / b.signalsTotal : 0.5;
    return ratioB - ratioA || diff;
  });

  const topRaw = candidates.slice(0, 3);
  const topScoreRaw = topRaw[0];
  const beatTrapOdd = Boolean(
    rawMinOddScore && topScoreRaw && topScoreRaw.score !== rawMinOddScore
  );

  // Unified Cote + Classement + Marchés consensus index (kept for sorting safest matches first)
  let rankAlign = 0.55;
  if (hasRanking && topScoreRaw) {
    const { homeGoals: hG, awayGoals: aG } = topScoreRaw;
    if (hG > aG) {
      rankAlign = rankDiff >= 0 ? Math.min(1, 0.68 + rankDiff * 0.6) : Math.max(0.2, 0.5 + rankDiff * 0.5);
    } else if (aG > hG) {
      rankAlign = rankDiff <= 0 ? Math.min(1, 0.68 + Math.abs(rankDiff) * 0.6) : Math.max(0.2, 0.5 - rankDiff * 0.5);
    } else {
      rankAlign = Math.max(0.28, 0.85 - Math.abs(rankDiff) * 0.8);
    }
  }

  const signalRatio =
    topScoreRaw && topScoreRaw.signalsTotal > 0
      ? topScoreRaw.signalsMatched / topScoreRaw.signalsTotal
      : 0.5;
  const oddsEdge = Math.min(1, mainProb / 85);
  const ouEdge = bestOU ? Math.min(1, bestOU.prob / 82) : 0.55;
  const consensusConfidence = Math.round(
    Math.max(30, Math.min(94, signalRatio * 34 + oddsEdge * 28 + rankAlign * 24 + ouEdge * 14))
  );

  // Compute dynamic multi-market convergence index (indexPct) for top 3 Exact Scores:
  // - STRICTLY preserves the true API posterior ranking (#1 >= #2 >= #3 by rawProb!)
  // - Dynamically scales up toward ~90% (max 92%) ONLY when signals, ranking & separation align strongly.
  const top1Raw = topRaw[0]?.rawProb ?? 10;
  const top2Raw = topRaw[1]?.rawProb ?? top1Raw * 0.85;
  const csGapEdge = Math.max(0, Math.min(1, (top1Raw - top2Raw) / 4.5));
  const topCsIndex = Math.round(
    Math.max(58, Math.min(92, consensusConfidence * 0.82 + csGapEdge * 10 + 12))
  );

  const topScores: ConsensusExactScore[] = topRaw.map((cand, idx) => {
    const truePct = Number(cand.rawProb.toFixed(1));
    const rel = top1Raw > 0 ? cand.rawProb / top1Raw : 0.7;
    const matchRatio = cand.signalsTotal > 0 ? cand.signalsMatched / cand.signalsTotal : 0.5;
    const idxPct =
      idx === 0
        ? topCsIndex
        : Math.round(
            Math.max(
              22,
              Math.min(
                topCsIndex - (idx === 1 ? 4 : 9),
                topCsIndex * Math.pow(rel, 0.92) * (0.88 + 0.12 * matchRatio)
              )
            )
          );
    return {
      score: cand.score,
      homeGoals: cand.homeGoals,
      awayGoals: cand.awayGoals,
      odds: cand.odds,
      prob: truePct,
      indexPct: idxPct,
      rawProb: cand.rawProb,
      signalsMatched: cand.signalsMatched,
      signalsTotal: cand.signalsTotal,
      isStrong:
        idx === 0 &&
        cand.rawProb >= 12 &&
        cand.signalsMatched >= Math.max(3, Math.ceil(cand.signalsTotal * 0.55)),
    };
  });

  // Rank Total de Buts (0..6) INDEPENDENTLY by true API 30090 + multi-market matrix posterior!
  // NEVER force Total de Buts #1 to match 1:1's goal sum when 30090 clearly favors e.g. 3 goals!
  const tgRawMap = new Map<number, number>();
  for (let g = 0; g <= 6; g += 1) {
    const apiP = tgProbByNum.get(g);
    let matP = 0;
    for (let i = 0; i <= MAX_G; i += 1) {
      for (let j = 0; j <= MAX_G; j += 1) {
        if (i + j === g) matP += consensus[i][j];
      }
    }
    tgRawMap.set(g, apiP !== undefined ? apiP * 0.65 + matP * 0.35 : matP);
  }
  const rankedGoalsAll = Array.from(tgRawMap.entries()).sort((a, b) => b[1] - a[1]);

  // Build Total 1..6 dynamic selector breakdown (strictly ordered by true API posterior)
  const tg1to6Entries = ([1, 2, 3, 4, 5, 6] as const).map((g) => ({
    goals: g,
    p: tgRawMap.get(g) ?? 0,
    odds: tgOddsByNum.get(g) ?? null,
  }));
  const sorted1to6 = [...tg1to6Entries].sort((a, b) => b.p - a.p);
  const tgMaxP = sorted1to6[0]?.p ?? 0.25;
  const tgSecondP = sorted1to6[1]?.p ?? tgMaxP * 0.85;
  const tgGap = tgMaxP - tgSecondP;
  const tgGapNorm = Math.max(0, Math.min(1, tgGap / 0.08));
  const totalGoalsTightGap = tgGap < 0.035;

  const ouIsOver25 = line25 ? line25.shortName.startsWith('>') : null;
  const ouStrength = line25 ? Math.max(0, Math.min(1, (line25.prob - 50) / 30)) : 0.35;
  const avgGoalsRef =
    leagueStats && leagueStats.totalMatches >= 10 && leagueStats.avgGoals > 0
      ? leagueStats.avgGoals
      : null;

  // Dynamic non-fixed API Index for #1 goal count (scales up toward 96% only when strongly dominant!)
  const tgTopIndex = Math.round(
    Math.max(
      70,
      Math.min(
        96,
        74 + tgGapNorm * 13 + ouStrength * 6 + Math.min(1, tgMaxP / 0.32) * 3
      )
    )
  );

  // Enforce strict descending indexPct matching true API rank order (no lower-prob option hijacking #1)
  const tgIndexByGoal = new Map<number, number>();
  sorted1to6.forEach((entry, rankIdx) => {
    if (rankIdx === 0) {
      tgIndexByGoal.set(entry.goals, tgTopIndex);
      return;
    }
    const rel = tgMaxP > 0 ? entry.p / tgMaxP : 0.5;
    const agreesOU =
      ouIsOver25 === null ? 0.5 : (ouIsOver25 ? entry.goals >= 3 : entry.goals <= 2) ? 1 : 0;
    const agreesMulti =
      bestMultiBucket && entry.goals >= bestMultiBucket.min && entry.goals <= bestMultiBucket.max
        ? 1
        : 0.35;
    const agreesAvg =
      avgGoalsRef !== null ? Math.max(0.2, 1 - Math.abs(entry.goals - avgGoalsRef) / 4) : 0.5;
    const agreeFactor = 0.86 + 0.14 * (agreesOU * 0.45 + agreesMulti * 0.35 + agreesAvg * 0.2);
    const prevIdx = tgIndexByGoal.get(sorted1to6[rankIdx - 1].goals) ?? tgTopIndex;
    const computed = Math.round(tgTopIndex * Math.pow(rel, 1.04) * agreeFactor);
    tgIndexByGoal.set(entry.goals, Math.max(8, Math.min(prevIdx - 1, computed)));
  });

  const topGoalNum = sorted1to6[0]?.goals ?? 2;
  const runnerUpGoalNum = sorted1to6[1]?.goals ?? 3;
  const totalGoalsBreakdown: TotalGoalOption[] = tg1to6Entries.map((entry) => ({
    goals: entry.goals,
    rawProb: Number((entry.p * 100).toFixed(1)),
    indexPct: tgIndexByGoal.get(entry.goals) ?? 10,
    odds: entry.odds,
    isTop: entry.goals === topGoalNum,
    isRunnerUp: entry.goals === runnerUpGoalNum,
    agreesWithOU:
      ouIsOver25 !== null && (ouIsOver25 ? entry.goals >= 3 : entry.goals <= 2),
  }));

  // Safest consecutive 2-goal range (e.g. "2–3 buts") with true combined probability
  let bestBandStart = 2;
  let bestBandSum = -1;
  for (let start = 1; start <= 5; start += 1) {
    const sum = (tgRawMap.get(start) ?? 0) + (tgRawMap.get(start + 1) ?? 0);
    if (sum > bestBandSum) {
      bestBandSum = sum;
      bestBandStart = start;
    }
  }
  const totalGoalsSafeRange = {
    label: `${bestBandStart}–${bestBandStart + 1} buts`,
    prob: Math.round(Math.max(1, Math.min(95, bestBandSum * 100))),
  };
  const totalGoalsZeroProb = Number(((tgRawMap.get(0) ?? 0) * 100).toFixed(1));

  const topTotalGoals: Array<{ goals: number; prob: number; indexPct?: number; odds: number | null }> =
    rankedGoalsAll.slice(0, 2).map(([g, p]) => ({
      goals: g,
      prob: Math.round(Math.max(1, Math.min(95, p * 100))),
      indexPct: tgIndexByGoal.get(g) ?? (g === 0 ? Math.round(Math.min(tgTopIndex - 1, (p / tgMaxP) * tgTopIndex)) : 10),
      odds: tgOddsByNum.get(g) ?? null,
    }));

  // Overall certainty score for sorting safest matches first (reduces noisy G/NG influence!)
  const ouP = bestOU?.prob ?? 50;
  const bttsP = verifiedBtts?.prob ?? 50;
  const suretyScore = Number(
    (consensusConfidence * 0.44 + mainProb * 0.32 + ouP * 0.18 + bttsP * 0.06).toFixed(1)
  );

  return {
    mainCategory,
    mainLabel,
    mainOdds,
    mainProb,
    victoryBlocked,
    ouLabel: bestOU ? bestOU.shortName : '—',
    ouOdds: bestOU ? bestOU.odds : null,
    ouProb: bestOU ? bestOU.prob : null,
    bttsLabel: verifiedBtts ? `G ${verifiedBtts.shortName}` : '—',
    bttsOdds: verifiedBtts ? verifiedBtts.odds : null,
    bttsProb: verifiedBtts ? verifiedBtts.prob : null,
    bttsYesProb: bttsYesSources.length > 0 ? calibratedBttsYes : null,
    bttsNoProb: bttsYesSources.length > 0 ? calibratedBttsNo : null,
    bttsYesOdds: bttsYesOddItem?.odds ?? null,
    bttsNoOdds: bttsNoOddItem?.odds ?? null,
    bttsReliability,
    bttsCleanSheetRisk,
    topTotalGoals,
    totalGoalsBreakdown,
    totalGoalsZeroProb,
    totalGoalsTightGap,
    totalGoalsSafeRange,
    topScores,
    consensusConfidence,
    beatTrapOdd,
    rawMinOddScore,
    favoriteLabel: fav1X2.label,
    favoriteProb: fav1X2.prob,
    suretyScore,
    marketsCount: hasRanking ? marketsCount + 1 : marketsCount,
    isRiskyUpset: victoryBlocked && (bestDC?.prob ?? 0) < 70,
  };
}

export function buildSuggestedTickets(round: LiveRound | undefined): SuggestedTicket[] {
  if (!round || round.matches.length === 0) return [];
  const tickets: SuggestedTicket[] = [];

  // Ticket 1: Top 3 highest-probability safe picks (like "Cote ~4")
  const safeCandidates: TicketSelection[] = [];
  for (const m of round.matches) {
    const isBlockedVictory =
      m.signals.mainCategory === '1X2' &&
      (m.signals.mainLabel === '1' || m.signals.mainLabel === '2') &&
      m.signals.mainProb < 50;

    if (!isBlockedVictory && m.signals.mainOdds && m.signals.mainProb >= 66) {
      safeCandidates.push({
        matchId: m.id,
        matchName: `${m.homeTeam} - ${m.awayTeam}`,
        marketLabel: m.signals.mainCategory,
        pickLabel: `${m.signals.mainLabel}`,
        odds: m.signals.mainOdds,
        prob: m.signals.mainProb,
      });
    } else if (m.signals.ouOdds && (m.signals.ouProb ?? 0) >= 64) {
      safeCandidates.push({
        matchId: m.id,
        matchName: `${m.homeTeam} - ${m.awayTeam}`,
        marketLabel: '+/- 2,5',
        pickLabel: `${m.signals.ouLabel} buts`,
        odds: m.signals.ouOdds,
        prob: m.signals.ouProb ?? 0,
      });
    }
  }
  safeCandidates.sort((a, b) => b.prob - a.prob);
  const safeTop = safeCandidates.slice(0, 3);
  if (safeTop.length >= 2) {
    const comb = safeTop.reduce((acc, s) => acc * s.odds, 1);
    tickets.push({
      id: 'safe',
      title: `Cote ~${Math.round(comb)} · ${safeTop.length}m`,
      subtitle: 'Sélections API les plus sûres',
      combinedOdds: comb,
      selections: safeTop,
    });
  }

  // Ticket 2: Top 2 multi-market exact score / total goals picks (like "Cote ~50")
  const valueCandidates: TicketSelection[] = [];
  const usedMatches = new Set<number>();
  const sortedByScore = [...round.matches].sort(
    (a, b) =>
      (b.signals.topScores[0]?.rawProb ?? b.signals.topScores[0]?.prob ?? 0) -
      (a.signals.topScores[0]?.rawProb ?? a.signals.topScores[0]?.prob ?? 0)
  );
  for (const m of sortedByScore) {
    if (usedMatches.has(m.id)) continue;
    const topCS = m.signals.topScores[0];
    if (topCS && topCS.odds && topCS.odds >= 4 && topCS.signalsMatched >= 3) {
      valueCandidates.push({
        matchId: m.id,
        matchName: `${m.homeTeam} - ${m.awayTeam}`,
        marketLabel: 'Score Exact',
        pickLabel: topCS.score,
        odds: topCS.odds,
        prob: topCS.prob,
      });
      usedMatches.add(m.id);
    }
    if (valueCandidates.length >= 2) break;
  }
  if (valueCandidates.length === 2) {
    const comb = valueCandidates.reduce((acc, s) => acc * s.odds, 1);
    tickets.push({
      id: 'value',
      title: `Cote ~${Math.round(comb)} · 2m`,
      subtitle: 'Scores exacts consensus API',
      combinedOdds: comb,
      selections: valueCandidates,
    });
  }

  return tickets;
}

function parseScore(raw?: string): [number, number] {
  const m = /(\d+)\s*[:\-]\s*(\d+)/.exec(String(raw || ''));
  if (!m) return [0, 0];
  return [Number(m[1]), Number(m[2])];
}

function parseMatchesPayload(data: RawMatchesResponse): LiveRound[] {
  const betTypeNameById = new Map<number, string>();
  for (const bt of data.betTypes ?? []) {
    if (typeof bt.id === 'number' && typeof bt.name === 'string' && bt.name.trim()) {
      betTypeNameById.set(bt.id, bt.name.trim());
    }
  }

  const rawRounds = Array.isArray(data.rounds) ? data.rounds : [];
  const rounds: LiveRound[] = [];

  for (const r of rawRounds) {
    const roundStart =
      typeof r.expectedStart === 'string' && !r.expectedStart.startsWith('0001-01-01')
        ? r.expectedStart
        : new Date().toISOString();
    const roundNumber = typeof r.roundNumber === 'number' ? r.roundNumber : 0;
    const roundId = typeof r.id === 'number' ? r.id : roundNumber;

    const matches: LiveMatch[] = [];
    for (const m of r.matches ?? []) {
      const homeTeam = m.homeTeam?.name?.trim() || m.name?.split(' vs ')[0]?.trim() || '';
      const awayTeam = m.awayTeam?.name?.trim() || m.name?.split(' vs ')[1]?.trim() || '';
      if (!homeTeam || !awayTeam) continue;

      const markets: BetMarket[] = [];
      for (const bt of m.eventBetTypes ?? []) {
        if (bt.active === false || bt.bettingAllowed === false) continue;
        const betTypeId = typeof bt.betTypeId === 'number' ? bt.betTypeId : 0;
        const resolvedName =
          betTypeNameById.get(betTypeId) || bt.name?.trim() || bt.betTypeName?.trim() || `Marché ${betTypeId}`;
        const displayPriority =
          typeof bt.displayPriority === 'number' ? bt.displayPriority : 999;

        const validItems: BetMarketItem[] = [];
        for (const it of bt.eventBetTypeItems ?? []) {
          if (it.active !== true || it.bettingAllowed !== true) continue;
          if (!isValidOdd(it.odds)) continue;
          validItems.push({
            id: typeof it.id === 'number' ? it.id : validItems.length,
            shortName: String(it.shortName || '').trim(),
            odds: it.odds,
            impliedProb: 1 / it.odds,
            active: true,
            bettingAllowed: true,
          });
        }

        if (validItems.length === 0) continue;
        markets.push({
          betTypeId,
          name: resolvedName,
          displayPriority,
          items: validItems,
        });
      }

      markets.sort((a, b) => a.displayPriority - b.displayPriority || a.betTypeId - b.betTypeId);

      const mkt1X2 = markets.find((mk) => mk.betTypeId === 30083 || mk.name === '1X2');
      const find1X2 = (key: '1' | 'X' | '2'): Odds1X2Item | null => {
        const item = mkt1X2?.items.find((it) => it.shortName.toUpperCase() === key);
        if (!item) return null;
        return {
          shortName: key,
          odds: item.odds,
          impliedProb: item.impliedProb * 100,
          normalizedProb: 0,
        };
      };

      const home = find1X2('1');
      const draw = find1X2('X');
      const away = find1X2('2');

      let marginPct: number | null = null;
      if (home && draw && away) {
        const sumInv = 1 / home.odds + 1 / draw.odds + 1 / away.odds;
        marginPct = (sumInv - 1) * 100;
        home.normalizedProb = (1 / home.odds / sumInv) * 100;
        draw.normalizedProb = (1 / draw.odds / sumInv) * 100;
        away.normalizedProb = (1 / away.odds / sumInv) * 100;
      }

      const odds1X2 = { home, draw, away };

      matches.push({
        id: typeof m.id === 'number' ? m.id : matches.length,
        roundId,
        roundNumber,
        expectedStart: roundStart,
        name: m.name?.trim() || `${homeTeam} vs ${awayTeam}`,
        homeTeam,
        awayTeam,
        odds1X2,
        marginPct,
        markets,
        signals: buildSignals(markets, odds1X2),
      });
    }

    if (matches.length > 0) {
      rounds.push({
        id: roundId,
        roundNumber,
        expectedStart: roundStart,
        matches,
      });
    }
  }

  return rounds;
}

function parseRankingPayload(data: RawRankingResponse): {
  standings: TeamStanding[];
  standingsByKey: Record<string, TeamStanding>;
} {
  const teams = Array.isArray(data.teams) ? data.teams : [];
  const standings: TeamStanding[] = teams
    .map((t, idx) => {
      const won = Number(t.won ?? 0);
      const draw = Number(t.draw ?? 0);
      const lost = Number(t.lost ?? 0);
      return {
        position: Number(t.position ?? idx + 1),
        name: String(t.name || `Équipe ${idx + 1}`).trim(),
        points: Number(t.points ?? won * 3 + draw),
        played: won + draw + lost,
        won,
        draw,
        lost,
        history: mapFormHistory(t.history),
      };
    })
    .sort((a, b) => a.position - b.position || b.points - a.points);

  const standingsByKey: Record<string, TeamStanding> = {};
  for (const st of standings) {
    standingsByKey[normalizeTeamKey(st.name)] = st;
  }

  return { standings, standingsByKey };
}

function parseResultsPayload(data: RawResultsResponse): ResultRound[] {
  const rawRounds = Array.isArray(data.rounds) ? data.rounds : [];
  const resultRounds: ResultRound[] = [];

  for (const r of rawRounds) {
    const roundNumber = Number(r.roundNumber ?? 0);
    const expectedStart = String(r.expectedStart || '');
    const matches: ResultMatch[] = [];

    for (let i = 0; i < (r.matches ?? []).length; i += 1) {
      const m = r.matches![i];
      const homeTeam = m.homeTeam?.name?.trim() || m.name?.split(' vs ')[0]?.trim() || '';
      const awayTeam = m.awayTeam?.name?.trim() || m.name?.split(' vs ')[1]?.trim() || '';
      if (!homeTeam || !awayTeam) continue;

      const [homeScore, awayScore] = parseScore(m.score);
      const [halfTimeHome, halfTimeAway] = parseScore(m.halfTimeScore);
      const goals: ResultGoal[] = Array.isArray(m.goals)
        ? m.goals.map((g) => ({
            minute: Number(g.minute ?? 0),
            homeScore: Number(g.homeScore ?? 0),
            awayScore: Number(g.awayScore ?? 0),
            team: String(g.team || ''),
          }))
        : [];

      matches.push({
        id: `${roundNumber}-${m.id ?? i}-${homeTeam}-${awayTeam}`,
        roundNumber,
        expectedStart,
        name: m.name?.trim() || `${homeTeam} vs ${awayTeam}`,
        homeTeam,
        awayTeam,
        homeScore,
        awayScore,
        halfTimeHome,
        halfTimeAway,
        score: `${homeScore}-${awayScore}`,
        halfTimeScore: `${halfTimeHome}-${halfTimeAway}`,
        goals,
      });
    }

    if (matches.length > 0) {
      resultRounds.push({ roundNumber, expectedStart, matches });
    }
  }

  resultRounds.sort((a, b) => {
    const ta = new Date(a.expectedStart).getTime() || 0;
    const tb = new Date(b.expectedStart).getTime() || 0;
    if (tb !== ta) return tb - ta;
    return b.roundNumber - a.roundNumber;
  });

  return resultRounds;
}

export function computeLeagueStats(resultRounds: ResultRound[]): LeagueHistoryStats {
  let totalMatches = 0;
  let totalGoals = 0;
  let homeWins = 0;
  let draws = 0;
  let awayWins = 0;
  let over25 = 0;
  let btts = 0;
  const scoreCounts = new Map<string, number>();

  for (const rnd of resultRounds) {
    for (const m of rnd.matches) {
      totalMatches += 1;
      const g = m.homeScore + m.awayScore;
      totalGoals += g;
      if (m.homeScore > m.awayScore) homeWins += 1;
      else if (m.homeScore === m.awayScore) draws += 1;
      else awayWins += 1;
      if (g >= 3) over25 += 1;
      if (m.homeScore >= 1 && m.awayScore >= 1) btts += 1;

      const key = `${m.homeScore}-${m.awayScore}`;
      scoreCounts.set(key, (scoreCounts.get(key) ?? 0) + 1);
    }
  }

  const pct = (n: number) => (totalMatches > 0 ? (n / totalMatches) * 100 : 0);

  const topExactScores = Array.from(scoreCounts.entries())
    .map(([score, count]) => ({
      score,
      count,
      pct: pct(count),
    }))
    .sort((a, b) => b.count - a.count || a.score.localeCompare(b.score))
    .slice(0, 6);

  return {
    totalMatches,
    totalGoals,
    avgGoals: totalMatches > 0 ? totalGoals / totalMatches : 0,
    homeWinPct: pct(homeWins),
    drawPct: pct(draws),
    awayWinPct: pct(awayWins),
    over25Pct: pct(over25),
    under25Pct: totalMatches > 0 ? 100 - pct(over25) : 0,
    bttsPct: pct(btts),
    topExactScores,
  };
}

export async function fetchLeagueMatches(
  leagueId: LeagueId,
  forceRefresh = false,
  fastTick = false
): Promise<LiveRound[]> {
  const data = await fetchJsonWithRetry<RawMatchesResponse>(
    `matches:${leagueId}`,
    buildProxyUrl(leagueId, 'matches', forceRefresh ? { fresh: 1 } : undefined),
    2000,
    forceRefresh,
    fastTick ? 5000 : REQUEST_TIMEOUT_MS,
    fastTick ? 1 : MAX_RETRIES
  );
  return parseMatchesPayload(data);
}

export async function fetchLeagueRanking(
  leagueId: LeagueId,
  forceRefresh = false
): Promise<{ standings: TeamStanding[]; standingsByKey: Record<string, TeamStanding> }> {
  const data = await fetchJsonWithRetry<RawRankingResponse>(
    `ranking:${leagueId}`,
    buildProxyUrl(leagueId, 'ranking', forceRefresh ? { fresh: 1 } : undefined),
    15000,
    forceRefresh
  );
  return parseRankingPayload(data);
}

export async function fetchLeagueResults(
  leagueId: LeagueId,
  take: 4 | 10 | 20 = 10,
  forceRefresh = false,
  fastTick = false
): Promise<ResultRound[]> {
  const data = await fetchJsonWithRetry<RawResultsResponse>(
    `results:${leagueId}:${take}`,
    buildProxyUrl(
      leagueId,
      'results',
      forceRefresh ? { skip: 0, take, fresh: 1 } : { skip: 0, take }
    ),
    2000,
    forceRefresh,
    fastTick ? 5000 : REQUEST_TIMEOUT_MS,
    fastTick ? 1 : MAX_RETRIES
  );
  return parseResultsPayload(data);
}

export function enrichRoundsWithSignals(
  rounds: LiveRound[],
  standingsByKey: Record<string, TeamStanding>,
  totalTeams: number,
  leagueStats?: LeagueHistoryStats
): LiveRound[] {
  const safeTotal = Math.max(2, totalTeams);
  return rounds.map((rnd) => ({
    ...rnd,
    matches: rnd.matches.map((m) => ({
      ...m,
      signals: buildSignals(
        m.markets,
        m.odds1X2,
        standingsByKey[normalizeTeamKey(m.homeTeam)],
        standingsByKey[normalizeTeamKey(m.awayTeam)],
        safeTotal,
        leagueStats
      ),
    })),
  }));
}

/** Ultra-fast transition poll: fetches ONLY live matches + results (fresh=1, short timeout), skipping ranking */
export async function fetchLiveDirectTick(
  leagueId: LeagueId,
  resultsTake: 4 | 10 | 20 = 10
): Promise<{ rounds: LiveRound[]; resultRounds: ResultRound[] }> {
  const [rounds, resultRounds] = await Promise.all([
    fetchLeagueMatches(leagueId, true, true),
    fetchLeagueResults(leagueId, resultsTake, true, true),
  ]);
  return { rounds, resultRounds };
}

export async function fetchLeagueSnapshot(
  leagueId: LeagueId,
  resultsTake: 4 | 10 | 20 = 10,
  forceRefresh = false
): Promise<LeagueSnapshot> {
  const [rounds, ranking, resultRounds] = await Promise.all([
    fetchLeagueMatches(leagueId, forceRefresh),
    fetchLeagueRanking(leagueId, forceRefresh),
    fetchLeagueResults(leagueId, resultsTake, forceRefresh),
  ]);

  const stats = computeLeagueStats(resultRounds);
  // Enrich every match's signals with REAL /ranking position, points & empirical league /results stats!
  const enrichedRounds = enrichRoundsWithSignals(
    rounds,
    ranking.standingsByKey,
    ranking.standings.length,
    stats
  );

  return {
    leagueId,
    rounds: enrichedRounds,
    standings: ranking.standings,
    standingsByKey: ranking.standingsByKey,
    resultRounds,
    stats,
    tickets: buildSuggestedTickets(enrichedRounds[0]),
    fetchedAt: new Date(getSyncedNowMs()),
  };
}

export type LeagueId =
  | '8035'
  | '8036'
  | '8037'
  | '8040'
  | '8042'
  | '8043'
  | '8044'
  | '8056'
  | '8060';

export interface LeagueConfig {
  id: LeagueId;
  name: string;
  shortName: string;
  flag: string;
}

export type FormLetter = 'V' | 'N' | 'D';

export interface BetMarketItem {
  id: number;
  shortName: string;
  odds: number;
  impliedProb: number;
  active: boolean;
  bettingAllowed: boolean;
}

export interface BetMarket {
  betTypeId: number;
  name: string;
  displayPriority: number;
  items: BetMarketItem[];
}

export interface Odds1X2Item {
  shortName: '1' | 'X' | '2';
  odds: number;
  impliedProb: number;
  normalizedProb: number;
}

export interface ConsensusExactScore {
  score: string;
  homeGoals: number;
  awayGoals: number;
  odds: number | null;
  prob: number; // True calibrated API posterior probability % (0-100)
  indexPct?: number; // Dynamic multi-market convergence index (0-92%, never fixed)
  rawProb?: number; // Raw bookmaker consensus probability (0-100)
  signalsMatched: number;
  signalsTotal: number;
  isStrong: boolean;
}

export interface TotalGoalOption {
  goals: number; // 1..6
  rawProb: number; // True calibrated API posterior probability % (0-100)
  indexPct: number; // Dynamic relative API index (0-96%, varies by match & separation)
  odds: number | null; // Real API 30090 odd
  isTop: boolean;
  isRunnerUp: boolean;
  agreesWithOU: boolean;
}

export interface MatchSignalSummary {
  /** Highest-certainty main line (1X2 / DC / MT) from active API markets */
  mainCategory: '1X2' | 'DC' | 'MT';
  mainLabel: string;
  mainOdds: number | null;
  mainProb: number;
  /** True when straight 1X2 victory (< 50%) was blocked in favor of Double Chance / MT */
  victoryBlocked: boolean;
  /** Best Over/Under line from 30087 (preferring 2.5 when clear, otherwise safest real line) */
  ouLabel: string;
  ouOdds: number | null;
  ouProb: number | null;
  /** BTTS (G/NG) calibrated pick from cross-checked markets + league base rate */
  bttsLabel: string;
  bttsOdds: number | null;
  bttsProb: number | null;
  bttsYesProb?: number | null;
  bttsNoProb?: number | null;
  bttsYesOdds?: number | null;
  bttsNoOdds?: number | null;
  bttsReliability?: 'FIABLE' | 'PRUDENT' | 'INCERTAIN';
  bttsCleanSheetRisk?: number | null;
  /** Top 2 total goals ranked strictly by true 30090 + multi-market API posterior */
  topTotalGoals: Array<{ goals: number; prob: number; indexPct?: number; odds: number | null }>;
  /** Full Total 1..6 selector breakdown driven by real BET261 API */
  totalGoalsBreakdown?: TotalGoalOption[];
  /** True probability of 0 goals (if notable) */
  totalGoalsZeroProb?: number;
  /** True when #1 and #2 goal counts are very close (< 3.5% apart) */
  totalGoalsTightGap?: boolean;
  /** Safest consecutive 2-goal range (e.g. "2–3 buts") with true combined API % */
  totalGoalsSafeRange?: { label: string; prob: number };
  /** Top 3 exact scores strictly ranked by true multi-market API posterior */
  topScores: ConsensusExactScore[];
  /** Unified Cote + Classement + Marchés convergence index */
  consensusConfidence: number;
  /** True when the naive smallest odd in 30081 was overruled by market consensus */
  beatTrapOdd: boolean;
  rawMinOddScore: string | null;
  /** Best single 1X2 favorite */
  favoriteLabel: string;
  favoriteProb: number;
  /** Overall real certainty score (0-100) used to sort safest matches first */
  suretyScore: number;
  /** Count of independent markets that agree on the top exact score */
  marketsCount: number;
  isRiskyUpset: boolean;
}

export interface LiveMatch {
  id: number;
  roundId: number;
  roundNumber: number;
  expectedStart: string; // STRICTLY from rounds[].expectedStart
  name: string;
  homeTeam: string;
  awayTeam: string;
  odds1X2: {
    home: Odds1X2Item | null;
    draw: Odds1X2Item | null;
    away: Odds1X2Item | null;
  };
  marginPct: number | null;
  markets: BetMarket[];
  signals: MatchSignalSummary;
}

export interface LiveRound {
  id: number;
  roundNumber: number;
  expectedStart: string;
  matches: LiveMatch[];
}

export interface TeamStanding {
  position: number;
  name: string;
  points: number;
  played: number;
  won: number;
  draw: number;
  lost: number;
  history: FormLetter[];
}

export interface ResultGoal {
  minute: number;
  homeScore: number;
  awayScore: number;
  team: 'Home' | 'Away' | string;
}

export interface ResultMatch {
  id: string;
  roundNumber: number;
  expectedStart: string;
  name: string;
  homeTeam: string;
  awayTeam: string;
  homeScore: number;
  awayScore: number;
  halfTimeHome: number;
  halfTimeAway: number;
  score: string;
  halfTimeScore: string;
  goals: ResultGoal[];
}

export interface ResultRound {
  roundNumber: number;
  expectedStart: string;
  matches: ResultMatch[];
}

export interface LeagueHistoryStats {
  totalMatches: number;
  totalGoals: number;
  avgGoals: number;
  homeWinPct: number;
  drawPct: number;
  awayWinPct: number;
  over25Pct: number;
  under25Pct: number;
  bttsPct: number;
  topExactScores: Array<{ score: string; count: number; pct: number }>;
}

export interface TicketSelection {
  matchId: number;
  matchName: string;
  marketLabel: string;
  pickLabel: string;
  odds: number;
  prob: number;
}

export interface SuggestedTicket {
  id: 'safe' | 'value';
  title: string;
  subtitle: string;
  combinedOdds: number;
  selections: TicketSelection[];
}

export interface LeagueSnapshot {
  leagueId: LeagueId;
  rounds: LiveRound[];
  standings: TeamStanding[];
  standingsByKey: Record<string, TeamStanding>;
  resultRounds: ResultRound[];
  stats: LeagueHistoryStats;
  tickets: SuggestedTicket[];
  fetchedAt: Date;
}

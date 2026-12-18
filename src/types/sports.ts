export type CompetitionId =
  | 'english_league'
  | 'madagascar_league'
  | 'coupe_du_monde'
  | 'coupe_dafrique'
  | 'champions_league';

export interface LeagueConfigItem {
  id: CompetitionId;
  leagueId: string;
  label: string;
  shortLabel: string;
}

export type FormResult = 'V' | 'N' | 'D';

export interface TeamHistoricalStats {
  id: string;
  competition: CompetitionId;
  shortName: string;
  fullName: string;
  code: string;
  group?: string; // Useful for CAN groups
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  xgPerMatch: number;
  xgaPerMatch: number;
  ggRate: number; // % of matches with Both Teams To Score (0-100)
  over25Rate: number; // % of matches Over 2.5 goals (0-100)
  cleanSheetRate: number; // % clean sheet (0-100)
  avgFirstHalfGoals: number;
  attackIndex: number; // 1-100 historical rating
  defenseIndex: number; // 1-100 historical rating
  form: FormResult[]; // Last 5 matches (most recent last)
  stadium: string;
  coach: string;
}

export interface PlayerMatchPerformance {
  playerName: string;
  teamName: string;
  position: 'ATT' | 'MIL' | 'DEF' | 'GAR';
  minutes: number;
  goals: number;
  assists: number;
  shotsOnTarget: number;
  keyPasses: number;
  yellowCards: number;
  rating: number; // 1.0 - 10.0
}

export interface HistoricalMatchResult {
  id: string;
  competition: CompetitionId;
  round: string;
  date: string;
  homeTeamFull: string;
  awayTeamFull: string;
  homeShort: string;
  awayShort: string;
  homeScoreFT: number;
  awayScoreFT: number;
  homeScoreHT: number;
  awayScoreHT: number;
  homeXG: number;
  awayXG: number;
  possessionHome: number;
  shotsHome: number;
  shotsAway: number;
  scorers: string[];
  playerPerformances?: PlayerMatchPerformance[];
}

export interface LiveMatchMarkets {
  odds1X2: { home: number; draw: number; away: number };
  oddsDC?: { oneX?: number; x2?: number; oneTwo?: number };
  exactScores: Record<string, number>;
  totalGoals: Record<number, number>;
  overUnder: {
    over05?: number;
    under05?: number;
    over15?: number;
    under15?: number;
    over25?: number;
    under25?: number;
    over35?: number;
    under35?: number;
  };
  ggNg?: { yes?: number; no?: number };
  homeScores?: { yes?: number; no?: number };
  awayScores?: { yes?: number; no?: number };
  halfTime1X2?: { home?: number; draw?: number; away?: number };
}

export interface LiveMatchFixture {
  id: number | string;
  roundNumber: number;
  expectedStart: string;
  name: string;
  homeTeam: string;
  awayTeam: string;
  markets: LiveMatchMarkets;
}

export interface PredictionInput {
  competition: CompetitionId;
  homeTeam: string;
  awayTeam: string;
  oddsHome?: number; // Optional (auto-derived if omitted)
  oddsDraw?: number; // Optional (auto-derived if omitted)
  oddsAway?: number; // Optional (auto-derived if omitted)
  homeRank?: number;
  homePoints?: number;
  homeFormStr?: string;
  awayRank?: number;
  awayPoints?: number;
  awayFormStr?: string;
  strengthIndexHome?: number;
  strengthIndexAway?: number;
  historicalWeight: number;
  liveMatchMarkets?: LiveMatchMarkets;
  liveTeams?: TeamHistoricalStats[];
  liveResults?: HistoricalMatchResult[];
  liveRoundNumber?: number;
}

export interface ExactScoreCandidate {
  homeGoals: number;
  awayGoals: number;
  probability: number; // 0-100
}

export interface DrawScenarioResult {
  drawProb: number;
  drawOdds: number;
  assuredTotalGoals: number;
  totalGoalsBreakdown: { goals: number; probability: number }[];
  exactScore: string;
  exactScoreProb: number;
  topExactScores: ExactScoreCandidate[];
  ggCall: 'OUI (G/G)' | 'NON (N/G)';
  ggProb: number;
  ngProb: number;
  overUnderCall: 'OVER 2.5' | 'UNDER 2.5';
  overUnderLineLabel: string;
  reliability: number;
  passRate?: number;
  verdict?: string;
}

export interface SideFavoriteSummary {
  outcome: '1' | '2';
  label: string;
  odds: number;
  prob: number;
  exactScore: string;
  totalGoals: number;
  passRate?: number;
  verdict?: string;
}

export interface MatchAdviceMalagasy {
  status: 'AFAKA' | 'ANTONONY' | 'TSY_AFAKA';
  headline: string;
  summary: string;
  homeWinPassRate: number;
  homeWinBadge: string;
  totalGoalsSignal: string;
  totalGoalsAssurancePct: number;
  exactScoreSignal: string;
  exactScoreIsGrosCote: boolean;
  exactScoreAssurancePct: number;
}

export interface MatchPredictionResult {
  id: string;
  createdAt: string;
  competition: CompetitionId;
  homeTeam: string;
  awayTeam: string;
  oddsHome: number;
  oddsDraw: number;
  oddsAway: number;
  homeRankUsed?: number;
  homePointsUsed?: number;
  homeFormUsed: FormResult[];
  awayRankUsed?: number;
  awayPointsUsed?: number;
  awayFormUsed: FormResult[];
  probHome: number; // %
  probDraw: number; // %
  probAway: number; // %
  favoriteOutcome: '1' | 'X' | '2';
  favoriteLabel: string;
  favoriteOdds: number;
  winnerConfidencePct?: number;
  isValueGrosCote?: boolean;
  isTrapOddsDetected?: boolean;
  doubleChanceLabel: string;
  doubleChanceOdds: number;
  doubleChanceProb: number;
  expectedGoalsHome: number;
  expectedGoalsAway: number;
  expectedGoalsTotal: number;
  predictedTotalGoalsRounded: number;
  assuredTotalGoals: number;
  totalGoalsLabel: string; // e.g. "Total de but 3"
  totalGoalsBreakdown: { goals: number; probability: number }[];
  exactScore: string; // e.g. "2 - 1"
  exactScoreProb: number;
  exactScoreReliability: number; // Calibrated % confidence for the primary exact score
  topExactScores: ExactScoreCandidate[];
  halfTimeResultLabel: string; // e.g. "1-0 (Équipe 1 MT)"
  halfTimeProbHome: number;
  halfTimeProbDraw: number;
  halfTimeProbAway: number;
  ggProb: number; // Both teams to score YES %
  ngProb: number; // Both teams to score NO %
  ggCall: 'OUI (G/G)' | 'NON (N/G)';
  homeTeamScoresProb: number; // Équipe 1 marque %
  homeTeamScoresCall: string; // e.g. "OUI - Arsenal"
  awayTeamScoresProb: number; // Équipe 2 marque %
  awayTeamScoresCall: string; // e.g. "NON - Everton"
  over15Prob: number;
  over25Prob: number;
  under25Prob: number;
  over35Prob: number;
  overUnderCall: 'OVER 2.5' | 'UNDER 2.5';
  overUnderLineLabel: string; // e.g. "OVER 2.5 (64.2%)"
  assuredGoalLineLabel?: string; // e.g. "Plus de 1.5 buts" / "Moins de 2.5 buts"
  assuredGoalLineProb?: number; // e.g. 82.4
  confidenceScore: number; // 0-100 statistical reliability
  historicalMatchFound: boolean;
  drawScenario?: DrawScenarioResult;
  sideFavorite?: SideFavoriteSummary;
  malagasyAdvice?: MatchAdviceMalagasy;
  apiPowered?: boolean;
  liveRoundNumber?: number;
  h2hSummary?: string;
}

export interface ProjectedTeamStanding {
  rankBefore: number;
  rankAfter: number;
  rankDelta: number;
  teamName: string;
  shortName: string;
  isMatchTeam: boolean;
  isWinner: boolean;
  pointsBefore: number;
  pointsAfter: number;
  pointsAdded: number;
  goalDiffBefore: number;
  goalDiffAfter: number;
  playedAfter: number;
}

export interface Bet261HistoricalOddsRecord {
  oddsHome: number;
  oddsDraw: number;
  oddsAway: number;
  homeGoals: number;
  awayGoals: number;
  totalGoals: number;
}

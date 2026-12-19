export type MainTab = 'live' | 'leagues' | 'matches' | 'poisson' | 'toto' | 'saved' | 'settings' | 'assistant';

export type MatchDetailTab =
  | 'overview'
  | 'stats'
  | 'form'
  | 'h2h'
  | 'lineups'
  | 'injuries'
  | 'predictions'
  | 'report';

export type MatchStatus = 'live' | 'upcoming' | 'finished' | 'postponed';

export type LeagueRegion = 'europe' | 'world';

export interface LeagueInfo {
  slug: string;
  name: string;
  shortName: string;
  country: string;
  region: LeagueRegion;
  tier: number;
  featured: boolean;
  accentColor: string;
  flagCode: string;
}

export interface TeamRef {
  id: string;
  name: string;
  shortName: string;
  abbreviation: string;
  logo?: string;
  color?: string;
  form?: string;
  rank?: number;
  record?: string;
}

export interface MatchSummary {
  id: string;
  leagueSlug: string;
  leagueName: string;
  date: string; // ISO
  displayTime: string;
  displayDate: string;
  status: MatchStatus;
  statusText: string;
  minute?: string;
  clockSeconds?: number;
  clockPeriod?: number;
  clockCapturedAt?: number;
  isHalftime?: boolean;
  isStoppage?: boolean;
  homeTeam: TeamRef;
  awayTeam: TeamRef;
  homeScore: number | null;
  awayScore: number | null;
  venue?: string;
  important?: boolean;
  source: 'espn';
}

export interface StandingEntry {
  rank: number;
  teamId: string;
  teamName: string;
  shortName: string;
  logo?: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
  form?: string;
}

export interface MatchStatRow {
  key: string;
  label: string;
  home: string;
  away: string;
  homeNum: number;
  awayNum: number;
  isPercentage?: boolean;
}

export interface TeamRecentMatch {
  id: string;
  date: string;
  opponent: string;
  opponentLogo?: string;
  isHome: boolean;
  goalsFor: number;
  goalsAgainst: number;
  result: 'G' | 'B' | 'M';
  scoreText: string;
  leagueName?: string;
}

export interface TeamFormSummary {
  teamId: string;
  teamName: string;
  matches: TeamRecentMatch[];
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  avgScored: number;
  avgConceded: number;
  homeRecord: {played: number; won: number; drawn: number; lost: number; gf: number; ga: number};
  awayRecord: {played: number; won: number; drawn: number; lost: number; gf: number; ga: number};
  streakLabel: string;
}

export interface H2HMatch {
  id: string;
  date: string;
  competition: string;
  homeTeam: string;
  awayTeam: string;
  homeScore: number;
  awayScore: number;
}

export interface H2HSummary {
  matches: H2HMatch[];
  homeWins: number;
  draws: number;
  awayWins: number;
  avgGoals: number;
  bttsPct: number;
}

export interface LineupPlayer {
  id: string;
  name: string;
  jersey?: string;
  position: string;
  starter: boolean;
  statsText?: string;
}

export interface TeamLineup {
  teamId: string;
  teamName: string;
  formation?: string;
  coach?: string;
  starters: LineupPlayer[];
  substitutes: LineupPlayer[];
}

export interface InjuryEntry {
  playerName: string;
  position?: string;
  status: string;
  reason?: string;
  expectedReturn?: string;
  impact: 'Yüksek' | 'Orta' | 'Düşük';
}

export interface KeyEvent {
  minute: string;
  type: string;
  text: string;
  teamSide?: 'home' | 'away';
}

export interface MatchDetail {
  match: MatchSummary;
  stats: MatchStatRow[];
  firstHalfStats: MatchStatRow[];
  secondHalfStats: MatchStatRow[];
  homeForm: TeamFormSummary | null;
  awayForm: TeamFormSummary | null;
  h2h: H2HSummary | null;
  homeLineup: TeamLineup | null;
  awayLineup: TeamLineup | null;
  homeInjuries: InjuryEntry[];
  awayInjuries: InjuryEntry[];
  homeStanding: StandingEntry | null;
  awayStanding: StandingEntry | null;
  officials: string[];
  attendance?: number;
  keyEvents: KeyEvent[];
  dataNotes: string[];
  fetchedAt: string;
}

export type RiskLevel = 'Düşük' | 'Dengeli' | 'Yüksek';

export interface ScoreCell {
  home: number;
  away: number;
  probability: number; // 0..100
}

export interface PredictionDataSources {
  standings: boolean;
  homeForm: boolean;
  awayForm: boolean;
  h2h: boolean;
  injuriesChecked: boolean;
  injuriesFound: number;
  coveragePct: number;
  tierLabel: 'Derin Analiz' | 'Orta Kapsam' | 'Temel Veri';
}

export interface PoissonPrediction {
  homeLambda: number; // expected goals (xG)
  awayLambda: number;
  totalLambda: number;
  homeWinPct: number;
  drawPct: number;
  awayWinPct: number;
  over15Pct: number;
  under15Pct: number;
  over25Pct: number;
  under25Pct: number;
  over35Pct: number;
  bttsYesPct: number;
  bttsNoPct: number;
  htHomeWinPct: number;
  htDrawPct: number;
  htAwayWinPct: number;
  htOver05Pct: number;
  doubleChance1X: number;
  doubleChanceX2: number;
  doubleChance12: number;
  topScores: ScoreCell[];
  matrix: number[][]; // 7x7 (0..6 goals) percentages
  confidencePct: number;
  confidenceLabel: 'Yüksek' | 'Orta' | 'Düşük';
  riskLevel: RiskLevel;
  recommendedMarket: string;
  recommendedPick: string;
  dataQualityNotes: string[];
  evidenceLines: string[];
  sourcesUsed: PredictionDataSources;
  factors: {
    baseGoalAvg: number;
    homeMultiplier: number;
    awayMultiplier: number;
    standingDeltaHome: number;
    standingDeltaAway: number;
    formDeltaHome: number;
    formDeltaAway: number;
    h2hDeltaHome: number;
    h2hDeltaAway: number;
    injuryPenaltyHome: number;
    injuryPenaltyAway: number;
  };
}

export type TotoMarketOption =
  | '1'
  | 'X'
  | '2'
  | '1X'
  | 'X2'
  | '12'
  | '2.5 Üst'
  | '2.5 Alt'
  | 'KG Var'
  | 'KG Yok';

export interface TotoSelection {
  matchId: string;
  leagueSlug: string;
  matchLabel: string;
  leagueName: string;
  kickoff: string;
  pick: TotoMarketOption;
  probabilityPct: number;
  riskLevel: RiskLevel;
  confidencePct: number;
}

export interface SavedAnalysisRecord {
  id: string;
  createdAt: string;
  matchId: string;
  leagueSlug: string;
  homeTeam: string;
  awayTeam: string;
  leagueName: string;
  dateText: string;
  predictedPick: string;
  homeXg: number;
  awayXg: number;
  summary: string;
}

export interface SavedCouponRecord {
  id: string;
  createdAt: string;
  name: string;
  riskLevel: RiskLevel;
  system: string;
  budgetTl: number;
  selections: TotoSelection[];
  avgConfidencePct: number;
  notes: string;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  source?: 'gemini' | 'rule-based';
  timestamp: string;
}

export type ViewMode = 'desktop' | 'mobile';

export interface AppPreferences {
  autoRefreshLive: boolean;
  refreshIntervalSec: number;
  showOnlyImportantOnHome: boolean;
  viewMode: ViewMode;
  liveNotifications: boolean;
  soundAlerts: boolean;
  notifyOnlyFavorites: boolean;
}

import dotenv from 'dotenv';
import express, {type NextFunction, type Request, type Response} from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {GoogleGenAI} from '@google/genai';
import {ALL_LEAGUE_SLUGS, FEATURED_LEAGUE_SLUGS, LEAGUE_BY_SLUG} from './src/data/leagues.ts';
import {generateRuleBasedAssistantReply} from './src/services/reportEngine.ts';
import type {
  H2HMatch,
  H2HSummary,
  InjuryEntry,
  KeyEvent,
  LineupPlayer,
  MatchDetail,
  MatchStatRow,
  MatchStatus,
  MatchSummary,
  PoissonPrediction,
  StandingEntry,
  TeamFormSummary,
  TeamLineup,
  TeamRecentMatch,
} from './src/types/match.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const ESPN_BASE = 'https://site.api.espn.com/apis';
const FETCH_TIMEOUT_MS = 8500;

const ALLOWED_LEAGUES = new Set(ALL_LEAGUE_SLUGS);
const DATE_RE = /^\d{8}$/;
const EVENT_ID_RE = /^\d{1,12}$/;

// --- Gemini Client (lazy, server-only) ---
let geminiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
    });
  }
  return geminiClient;
}

// --- In-memory TTL Cache ---
interface CacheEntry {
  expiresAt: number;
  data: unknown;
}
const cache = new Map<string, CacheEntry>();

function getCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCached(key: string, data: unknown, ttlMs: number): void {
  if (cache.size > 400) {
    const now = Date.now();
    for (const [k, v] of cache.entries()) {
      if (now > v.expiresAt) cache.delete(k);
    }
    if (cache.size > 400) {
      const firstKey = cache.keys().next().value;
      if (firstKey) cache.delete(firstKey);
    }
  }
  cache.set(key, {expiresAt: Date.now() + ttlMs, data});
}

// --- Simple per-IP Rate Limiter ---
const rateBuckets = new Map<string, {count: number; resetAt: number}>();
function rateLimit(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const bucket = rateBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(ip, {count: 1, resetAt: now + 60_000});
    next();
    return;
  }
  bucket.count += 1;
  if (bucket.count > 160) {
    res.status(429).json({error: 'Çok fazla istek gönderildi. Lütfen kısa süre bekleyin.'});
    return;
  }
  next();
}

// --- Safe fetch with timeout ---
async function fetchJsonWithTimeout(url: string, retries = 1): Promise<any> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json, text/plain, */*',
          'Accept-Language': 'en-US,en;q=0.9,tr;q=0.8',
        },
      });
      if (!response.ok) {
        const err = new Error(`ESPN HTTP ${response.status} (${url})`);
        if (response.status >= 500 && attempt < retries) {
          lastError = err;
          await new Promise((r) => setTimeout(r, 350));
          continue;
        }
        throw err;
      }
      return await response.json();
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 350));
        continue;
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError instanceof Error ? lastError : new Error('ESPN veri isteği başarısız oldu.');
}

function getTodayCompact(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

function mapStatus(
  state?: string,
  detail?: string,
  statusName?: string,
  displayClock?: string,
): {status: MatchStatus; text: string; minute?: string; isHalftime?: boolean; isStoppage?: boolean} {
  const s = (state || '').toLowerCase();
  const d = (detail || '').trim();
  const n = (statusName || '').toUpperCase();
  const dc = (displayClock || '').trim();
  if (s === 'in') {
    const isHalftime =
      n === 'STATUS_HALFTIME' ||
      d.toUpperCase() === 'HT' ||
      d.toLowerCase().includes('halftime') ||
      d.toLowerCase().includes('half time');
    if (isHalftime) {
      return {status: 'live', text: 'İY', isHalftime: true};
    }
    const clockSource = dc || d;
    const minMatch = clockSource.match(/\d{1,3}(?:\+\d+)?'/);
    const minute = minMatch ? minMatch[0] : undefined;
    const isStoppage = Boolean(minute && minute.includes('+'));
    const shortText = minute || 'CANLI';
    return {status: 'live', text: shortText, minute, isHalftime: false, isStoppage};
  }
  if (s === 'post') {
    if (d.toLowerCase().includes('postponed') || d.toLowerCase().includes('canceled')) {
      return {status: 'postponed', text: 'ERT'};
    }
    return {status: 'finished', text: 'MS'};
  }
  return {status: 'upcoming', text: 'Planlandı'};
}

function formatTrTime(iso?: string): {displayTime: string; displayDate: string} {
  if (!iso) return {displayTime: '--:--', displayDate: ''};
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return {displayTime: '--:--', displayDate: ''};
  const displayTime = new Intl.DateTimeFormat('tr-TR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Istanbul',
  }).format(d);
  const displayDate = new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Europe/Istanbul',
  }).format(d);
  return {displayTime, displayDate};
}

function normalizeEvent(ev: any, leagueSlug: string): MatchSummary | null {
  try {
    const comp = ev?.competitions?.[0];
    if (!comp) return null;
    const competitors: any[] = comp.competitors || [];
    const home = competitors.find((c) => c.homeAway === 'home') || competitors[0];
    const away = competitors.find((c) => c.homeAway === 'away') || competitors[1];
    if (!home || !away) return null;

    const leagueInfo = LEAGUE_BY_SLUG.get(leagueSlug);
    const statusObj = ev?.status || comp?.status;
    const mapped = mapStatus(
      statusObj?.type?.state,
      statusObj?.type?.shortDetail || statusObj?.type?.detail,
      statusObj?.type?.name,
      statusObj?.displayClock,
    );
    const {displayTime, displayDate} = formatTrTime(ev?.date);

    const homeScore = home.score !== undefined && home.score !== '' ? Number(home.score) : null;
    const awayScore = away.score !== undefined && away.score !== '' ? Number(away.score) : null;

    const showScores = mapped.status === 'live' || mapped.status === 'finished';
    const rawClock = typeof statusObj?.clock === 'number' && Number.isFinite(statusObj.clock) ? statusObj.clock : undefined;
    const rawPeriod = typeof statusObj?.period === 'number' && Number.isFinite(statusObj.period) ? statusObj.period : undefined;

    return {
      id: String(ev.id),
      leagueSlug,
      leagueName: leagueInfo?.name || leagueSlug,
      date: ev.date || '',
      displayTime,
      displayDate,
      status: mapped.status,
      statusText: mapped.status === 'upcoming' ? displayTime : mapped.text,
      minute: mapped.minute,
      clockSeconds: mapped.status === 'live' ? rawClock : undefined,
      clockPeriod: mapped.status === 'live' ? rawPeriod : undefined,
      clockCapturedAt: mapped.status === 'live' ? Date.now() : undefined,
      isHalftime: mapped.isHalftime,
      isStoppage: mapped.isStoppage,
      homeTeam: {
        id: String(home.team?.id || home.id || ''),
        name: home.team?.displayName || home.team?.name || 'Ev Sahibi',
        shortName: home.team?.shortDisplayName || home.team?.name || 'Ev',
        abbreviation: home.team?.abbreviation || '',
        logo: home.team?.logo || home.team?.logos?.[0]?.href || undefined,
        color: home.team?.color ? `#${home.team.color}` : undefined,
        form: home.form || undefined,
        rank: home.curatedRank?.current || undefined,
        record: home.records?.[0]?.summary || undefined,
      },
      awayTeam: {
        id: String(away.team?.id || away.id || ''),
        name: away.team?.displayName || away.team?.name || 'Deplasman',
        shortName: away.team?.shortDisplayName || away.team?.name || 'Dep',
        abbreviation: away.team?.abbreviation || '',
        logo: away.team?.logo || away.team?.logos?.[0]?.href || undefined,
        color: away.team?.color ? `#${away.team.color}` : undefined,
        form: away.form || undefined,
        rank: away.curatedRank?.current || undefined,
        record: away.records?.[0]?.summary || undefined,
      },
      homeScore: showScores && Number.isFinite(homeScore) ? homeScore : null,
      awayScore: showScores && Number.isFinite(awayScore) ? awayScore : null,
      venue: comp.venue?.fullName || undefined,
      important: Boolean(leagueInfo?.featured),
      source: 'espn',
    };
  } catch {
    return null;
  }
}

async function fetchLeagueScoreboard(leagueSlug: string, date: string): Promise<MatchSummary[]> {
  const cacheKey = `sb:${leagueSlug}:${date}`;
  const cached = getCached<MatchSummary[]>(cacheKey);
  if (cached) return cached;

  const url = `${ESPN_BASE}/site/v2/sports/soccer/${leagueSlug}/scoreboard?dates=${date}`;
  const data = await fetchJsonWithTimeout(url);
  const events: any[] = data?.events || [];
  const matches = events
    .map((ev) => normalizeEvent(ev, leagueSlug))
    .filter((m): m is MatchSummary => m !== null);

  const hasLive = matches.some((m) => m.status === 'live');
  const ttlMs = hasLive ? 12_000 : date === getTodayCompact() ? 90_000 : 300_000;
  setCached(cacheKey, matches, ttlMs);
  return matches;
}

async function fetchLeagueStandings(leagueSlug: string): Promise<{season?: string; standings: StandingEntry[]}> {
  const cacheKey = `st:${leagueSlug}`;
  const cached = getCached<{season?: string; standings: StandingEntry[]}>(cacheKey);
  if (cached) return cached;

  const url = `${ESPN_BASE}/v2/sports/soccer/${leagueSlug}/standings`;
  const data = await fetchJsonWithTimeout(url);
  const children: any[] = Array.isArray(data?.children) ? data.children : [];
  let entries: any[] = [];
  if (children.length > 1) {
    for (const child of children) {
      if (Array.isArray(child?.standings?.entries)) {
        entries.push(...child.standings.entries);
      }
    }
  } else {
    entries = children[0]?.standings?.entries || data?.standings?.entries || [];
  }

  const standings: StandingEntry[] = entries.map((entry: any, idx: number) => {
    const statsArr: any[] = entry?.stats || [];
    const getStat = (name: string): number => {
      const s = statsArr.find((x) => x.name === name);
      return Number(s?.value ?? 0);
    };
    const team = entry?.team || {};
    const rank = children.length > 1 ? idx + 1 : getStat('rank') || idx + 1;
    const played = getStat('gamesPlayed');
    const won = getStat('wins');
    const drawn = getStat('ties');
    const lost = getStat('losses');
    const goalsFor = getStat('pointsFor');
    const goalsAgainst = getStat('pointsAgainst');
    const goalDiff = getStat('pointDifferential') || goalsFor - goalsAgainst;
    const points = getStat('points');

    return {
      rank,
      teamId: String(team.id || ''),
      teamName: team.displayName || team.name || '-',
      shortName: team.shortDisplayName || team.abbreviation || team.name || '-',
      logo: team.logos?.[0]?.href || undefined,
      played,
      won,
      drawn,
      lost,
      goalsFor,
      goalsAgainst,
      goalDiff,
      points,
    };
  });

  if (children.length > 1) {
    standings.sort((a, b) => b.points - a.points || b.goalDiff - a.goalDiff || b.goalsFor - a.goalsFor);
    standings.forEach((s, i) => {
      s.rank = i + 1;
    });
  } else {
    standings.sort((a, b) => a.rank - b.rank || b.points - a.points || b.goalDiff - a.goalDiff);
  }

  const payload = {
    season: data?.children?.[0]?.standings?.seasonDisplayName || data?.season?.displayName,
    standings,
  };
  setCached(cacheKey, payload, 300_000);
  return payload;
}

const STAT_LABEL_TR: Record<string, {label: string; isPct?: boolean}> = {
  possessionPct: {label: 'Topla Oynama', isPct: true},
  totalShots: {label: 'Toplam Şut'},
  shotsOnTarget: {label: 'İsabetli Şut'},
  wonCorners: {label: 'Korner'},
  foulsCommitted: {label: 'Faul'},
  offsides: {label: 'Ofsayt'},
  yellowCards: {label: 'Sarı Kart'},
  redCards: {label: 'Kırmızı Kart'},
  saves: {label: 'Kurtarış'},
  accuratePasses: {label: 'İsabetli Pas'},
  passPct: {label: 'Pas İsabeti', isPct: true},
};

function parseBoxscoreStats(boxscoreTeams: any[], homeId: string): MatchStatRow[] {
  if (!Array.isArray(boxscoreTeams) || boxscoreTeams.length < 2) return [];
  const homeTeam = boxscoreTeams.find((t) => String(t?.team?.id) === homeId) || boxscoreTeams[0];
  const awayTeam = boxscoreTeams.find((t) => t !== homeTeam) || boxscoreTeams[1];

  const homeMap = new Map<string, string>();
  const awayMap = new Map<string, string>();
  for (const s of homeTeam?.statistics || []) {
    homeMap.set(s.name, String(s.displayValue ?? s.value ?? '0'));
  }
  for (const s of awayTeam?.statistics || []) {
    awayMap.set(s.name, String(s.displayValue ?? s.value ?? '0'));
  }

  const rows: MatchStatRow[] = [];
  for (const [key, meta] of Object.entries(STAT_LABEL_TR)) {
    const hVal = homeMap.get(key);
    const aVal = awayMap.get(key);
    if (hVal === undefined && aVal === undefined) continue;
    const hRaw = hVal ?? '0';
    const aRaw = aVal ?? '0';
    const hNum = parseFloat(hRaw.replace('%', '')) || 0;
    const aNum = parseFloat(aRaw.replace('%', '')) || 0;
    rows.push({
      key,
      label: meta.label,
      home: meta.isPct && !hRaw.includes('%') ? `%${Math.round(hNum)}` : hRaw,
      away: meta.isPct && !aRaw.includes('%') ? `%${Math.round(aNum)}` : aRaw,
      homeNum: hNum,
      awayNum: aNum,
      isPercentage: meta.isPct,
    });
  }
  return rows;
}

function parseTeamLineup(rosterEntry: any): TeamLineup | null {
  if (!rosterEntry) return null;
  const players: any[] = rosterEntry.roster || [];
  if (players.length === 0) return null;
  const starters: LineupPlayer[] = [];
  const substitutes: LineupPlayer[] = [];

  for (const p of players) {
    const athlete = p.athlete || {};
    const statsParts: string[] = [];
    for (const s of p.stats || []) {
      if (s.abbreviation && s.value !== undefined && Number(s.value) > 0) {
        statsParts.push(`${s.abbreviation}: ${s.value}`);
      }
    }
    const item: LineupPlayer = {
      id: String(athlete.id || Math.random()),
      name: athlete.displayName || athlete.shortName || 'Oyuncu',
      jersey: p.jersey || undefined,
      position: p.position?.abbreviation || p.position?.name || '-',
      starter: Boolean(p.starter),
      statsText: statsParts.slice(0, 3).join(' · ') || undefined,
    };
    if (item.starter) starters.push(item);
    else substitutes.push(item);
  }

  return {
    teamId: String(rosterEntry.team?.id || ''),
    teamName: rosterEntry.team?.displayName || '',
    formation: rosterEntry.formation || undefined,
    coach: rosterEntry.coach?.[0]?.displayName || undefined,
    starters,
    substitutes,
  };
}

function parseInjuries(injuryList: any[]): InjuryEntry[] {
  if (!Array.isArray(injuryList)) return [];
  return injuryList.map((item: any) => {
    const status = String(item.status || 'Şüpheli');
    const lower = status.toLowerCase();
    const impact: InjuryEntry['impact'] =
      lower.includes('out') || lower.includes('suspend') ? 'Yüksek' : lower.includes('doubt') ? 'Orta' : 'Düşük';
    return {
      playerName: item.athlete?.displayName || item.name || 'Oyuncu',
      position: item.athlete?.position?.abbreviation || undefined,
      status:
        lower.includes('out')
          ? 'Oynayamayacak'
          : lower.includes('suspend')
            ? 'Cezalı'
            : lower.includes('doubt')
              ? 'Şüpheli'
              : status,
      reason: item.details?.type || item.longComment || item.shortComment || undefined,
      expectedReturn: item.details?.returnDate || undefined,
      impact,
    };
  });
}

function parseFormFromSummary(teamEntry: any): TeamFormSummary | null {
  const events: any[] = teamEntry?.events || [];
  if (!events.length) return null;
  const teamId = String(teamEntry?.team?.id || '');
  const teamName = teamEntry?.team?.displayName || '';
  const recent: TeamRecentMatch[] = [];
  let wins = 0;
  let draws = 0;
  let losses = 0;
  let gf = 0;
  let ga = 0;
  const homeRec = {played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0};
  const awayRec = {played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0};

  for (const ev of events.slice(0, 8)) {
    const isHome = ev.homeTeamId ? String(ev.homeTeamId) === teamId : ev.atVs === 'vs';
    let goalsFor: number;
    let goalsAgainst: number;

    if (ev.homeTeamScore !== undefined && ev.awayTeamScore !== undefined) {
      const hScore = Number(ev.homeTeamScore);
      const aScore = Number(ev.awayTeamScore);
      if (!Number.isFinite(hScore) || !Number.isFinite(aScore)) continue;
      goalsFor = isHome ? hScore : aScore;
      goalsAgainst = isHome ? aScore : hScore;
    } else {
      const scoreStr: string = ev.score || '';
      const matchScores = scoreStr.match(/(\d+)\s*-\s*(\d+)/);
      if (!matchScores) continue;
      const g1 = Number(matchScores[1]);
      const g2 = Number(matchScores[2]);
      goalsFor = g1;
      goalsAgainst = g2;
    }

    const gr = String(ev.gameResult || '').toUpperCase();
    const result: 'G' | 'B' | 'M' =
      gr === 'W' ? 'G' : gr === 'D' ? 'B' : gr === 'L' ? 'M' : goalsFor > goalsAgainst ? 'G' : goalsFor === goalsAgainst ? 'B' : 'M';

    if (result === 'G') wins += 1;
    else if (result === 'B') draws += 1;
    else losses += 1;
    gf += goalsFor;
    ga += goalsAgainst;

    const bucket = isHome ? homeRec : awayRec;
    bucket.played += 1;
    bucket.gf += goalsFor;
    bucket.ga += goalsAgainst;
    if (result === 'G') bucket.won += 1;
    else if (result === 'B') bucket.drawn += 1;
    else bucket.lost += 1;

    recent.push({
      id: String(ev.id || recent.length),
      date: ev.gameDate ? new Date(ev.gameDate).toLocaleDateString('tr-TR') : '',
      opponent: ev.opponent?.displayName || ev.opponent?.shortDisplayName || 'Rakip',
      opponentLogo: ev.opponentLogo || ev.opponent?.logo || undefined,
      isHome,
      goalsFor,
      goalsAgainst,
      result,
      scoreText: `${goalsFor}-${goalsAgainst}`,
      leagueName: ev.leagueName || ev.leagueAbbreviation || undefined,
    });
  }

  if (recent.length === 0) return null;

  let streakCount = 1;
  const firstRes = recent[0].result;
  for (let i = 1; i < recent.length; i++) {
    if (recent[i].result === firstRes) streakCount += 1;
    else break;
  }
  const streakLabel =
    firstRes === 'G' ? `${streakCount} Galibiyet` : firstRes === 'B' ? `${streakCount} Beraberlik` : `${streakCount} Mağlubiyet`;

  return {
    teamId,
    teamName,
    matches: recent,
    wins,
    draws,
    losses,
    goalsFor: gf,
    goalsAgainst: ga,
    avgScored: Math.round((gf / recent.length) * 100) / 100,
    avgConceded: Math.round((ga / recent.length) * 100) / 100,
    homeRecord: homeRec,
    awayRecord: awayRec,
    streakLabel,
  };
}

function parseH2H(data: any, homeId: string): H2HSummary | null {
  const seriesObj = Array.isArray(data?.seasonseries)
    ? data.seasonseries.find((s: any) => s?.type === 'head-to-head') || data.seasonseries[0]
    : null;
  const games: any[] =
    seriesObj?.events ||
    data?.headToHeadGames?.[0]?.events ||
    data?.h2h?.events ||
    [];
  if (!Array.isArray(games) || games.length === 0) return null;
  let homeWins = 0;
  let draws = 0;
  let awayWins = 0;
  let totalGoals = 0;
  let bttsCount = 0;
  const matches: H2HMatch[] = [];

  for (const g of games.slice(0, 10)) {
    const comp = g.competitions?.[0] || g;
    const comps: any[] = comp?.competitors || [];
    const hComp = comps.find((c) => c.homeAway === 'home') || comps[0];
    const aComp = comps.find((c) => c.homeAway === 'away') || comps[1];

    const hScore = Number(g.homeTeamScore ?? hComp?.score);
    const aScore = Number(g.awayTeamScore ?? aComp?.score);
    if (!Number.isFinite(hScore) || !Number.isFinite(aScore)) continue;

    const hTeamId = String(g.homeTeamId || hComp?.team?.id || hComp?.id || '');
    const isOrigHome = hTeamId === homeId;
    if (hScore === aScore) draws += 1;
    else if ((hScore > aScore && isOrigHome) || (aScore > hScore && !isOrigHome)) homeWins += 1;
    else awayWins += 1;

    totalGoals += hScore + aScore;
    if (hScore > 0 && aScore > 0) bttsCount += 1;

    matches.push({
      id: String(g.id || matches.length),
      date: g.gameDate || g.date ? new Date(g.gameDate || g.date).toLocaleDateString('tr-TR') : '',
      competition: g.leagueName || comp?.notes?.[0]?.headline || seriesObj?.title || '',
      homeTeam: g.homeTeamName || hComp?.team?.shortDisplayName || hComp?.team?.displayName || 'Ev',
      awayTeam: g.awayTeamName || aComp?.team?.shortDisplayName || aComp?.team?.displayName || 'Dep',
      homeScore: hScore,
      awayScore: aScore,
    });
  }

  if (matches.length === 0) return null;
  return {
    matches,
    homeWins,
    draws,
    awayWins,
    avgGoals: Math.round((totalGoals / matches.length) * 100) / 100,
    bttsPct: Math.round((bttsCount / matches.length) * 100),
  };
}

// --- Express App ---
const app = express();
app.use(express.json({limit: '1mb'}));
app.use('/api', rateLimit);

// Security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    aiEnabled: Boolean(getGeminiClient()),
    cacheEntries: cache.size,
    leaguesCount: ALL_LEAGUE_SLUGS.length,
  });
});

app.get('/api/espn/scoreboard', async (req, res) => {
  const dateParam = typeof req.query.date === 'string' && DATE_RE.test(req.query.date)
    ? req.query.date
    : getTodayCompact();
  const leagueParam = typeof req.query.league === 'string' ? req.query.league : 'all';

  if (leagueParam !== 'all' && !ALLOWED_LEAGUES.has(leagueParam)) {
    res.status(400).json({error: 'Geçersiz lig kodu.'});
    return;
  }

  try {
    const targetLeagues =
      leagueParam === 'all'
        ? [...FEATURED_LEAGUE_SLUGS, ...ALL_LEAGUE_SLUGS.filter((s) => !FEATURED_LEAGUE_SLUGS.includes(s))]
        : [leagueParam];

    const matches: MatchSummary[] = [];
    const leagueErrors: string[] = [];

    // Fetch in controlled batches of 5 to respect upstream API limits
    for (let i = 0; i < targetLeagues.length; i += 5) {
      const batch = targetLeagues.slice(i, i + 5);
      const results = await Promise.allSettled(batch.map((slug) => fetchLeagueScoreboard(slug, dateParam)));
      results.forEach((r, idx) => {
        if (r.status === 'fulfilled') {
          matches.push(...r.value);
        } else {
          leagueErrors.push(batch[idx]);
          console.warn(
            `[scoreboard league warning] ${batch[idx]}:`,
            r.reason instanceof Error ? r.reason.message : r.reason,
          );
        }
      });
    }

    // Sort: live first, then upcoming by kickoff, then finished
    const orderRank: Record<MatchStatus, number> = {
      live: 0,
      upcoming: 1,
      finished: 2,
      postponed: 3,
    };
    matches.sort((a, b) => {
      const diff = orderRank[a.status] - orderRank[b.status];
      if (diff !== 0) return diff;
      if (Boolean(a.important) !== Boolean(b.important)) return a.important ? -1 : 1;
      return a.date.localeCompare(b.date);
    });

    if (matches.length === 0 && leagueErrors.length === targetLeagues.length) {
      res.status(502).json({
        error: 'ESPN canlı veri kaynağına şu anda ulaşılamıyor. Lütfen biraz sonra tekrar deneyin.',
      });
      return;
    }

    res.json({
      matches,
      date: dateParam,
      league: leagueParam,
      fetchedAt: new Date().toISOString(),
      leagueErrors,
    });
  } catch (err) {
    console.error('[scoreboard error]', err instanceof Error ? err.message : err);
    res.status(502).json({
      error: 'Maç verileri alınırken bir hata oluştu. Lütfen tekrar deneyin.',
    });
  }
});

app.get('/api/espn/standings/:league', async (req, res) => {
  const {league} = req.params;
  if (!ALLOWED_LEAGUES.has(league)) {
    res.status(400).json({error: 'Geçersiz lig kodu.'});
    return;
  }

  try {
    const payload = await fetchLeagueStandings(league);
    const info = LEAGUE_BY_SLUG.get(league);
    res.json({
      league,
      leagueName: info?.name || league,
      season: payload.season,
      standings: payload.standings,
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[standings error]', league, err instanceof Error ? err.message : err);
    res.status(502).json({
      error: 'Puan durumu verisi ESPN üzerinden alınamadı.',
    });
  }
});

app.get('/api/espn/match/:league/:eventId', async (req, res) => {
  const {league, eventId} = req.params;
  if (!ALLOWED_LEAGUES.has(league) || !EVENT_ID_RE.test(eventId)) {
    res.status(400).json({error: 'Geçersiz lig veya maç kimliği.'});
    return;
  }

  const cacheKey = `match:${league}:${eventId}`;
  const cached = getCached<MatchDetail>(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  try {
    const summaryUrl = `${ESPN_BASE}/site/v2/sports/soccer/${league}/summary?event=${eventId}`;
    const [summaryRes, standingsRes] = await Promise.allSettled([
      fetchJsonWithTimeout(summaryUrl),
      fetchLeagueStandings(league),
    ]);

    if (summaryRes.status !== 'fulfilled') {
      res.status(502).json({error: 'Maç detay verisi ESPN üzerinden alınamadı.'});
      return;
    }

    const summary = summaryRes.value;
    const comp = summary?.header?.competitions?.[0];
    const competitors: any[] = comp?.competitors || [];
    const homeComp = competitors.find((c) => c.homeAway === 'home') || competitors[0];
    const awayComp = competitors.find((c) => c.homeAway === 'away') || competitors[1];

    const statusObj = comp?.status;
    const mapped = mapStatus(
      statusObj?.type?.state,
      statusObj?.type?.shortDetail || statusObj?.type?.detail,
      statusObj?.type?.name,
      statusObj?.displayClock,
    );
    const {displayTime, displayDate} = formatTrTime(comp?.date);
    const leagueInfo = LEAGUE_BY_SLUG.get(league);

    const homeId = String(homeComp?.team?.id || '');
    const awayId = String(awayComp?.team?.id || '');
    const rawClock = typeof statusObj?.clock === 'number' && Number.isFinite(statusObj.clock) ? statusObj.clock : undefined;
    const rawPeriod = typeof statusObj?.period === 'number' && Number.isFinite(statusObj.period) ? statusObj.period : undefined;

    const match: MatchSummary = {
      id: eventId,
      leagueSlug: league,
      leagueName: leagueInfo?.name || summary?.header?.league?.name || league,
      date: comp?.date || '',
      displayTime,
      displayDate,
      status: mapped.status,
      statusText: mapped.status === 'upcoming' ? displayTime : mapped.text,
      minute: mapped.minute,
      clockSeconds: mapped.status === 'live' ? rawClock : undefined,
      clockPeriod: mapped.status === 'live' ? rawPeriod : undefined,
      clockCapturedAt: mapped.status === 'live' ? Date.now() : undefined,
      isHalftime: mapped.isHalftime,
      isStoppage: mapped.isStoppage,
      homeTeam: {
        id: homeId,
        name: homeComp?.team?.displayName || homeComp?.team?.name || 'Ev Sahibi',
        shortName: homeComp?.team?.shortDisplayName || homeComp?.team?.name || 'Ev',
        abbreviation: homeComp?.team?.abbreviation || '',
        logo: homeComp?.team?.logos?.[0]?.href || homeComp?.team?.logo || undefined,
        color: homeComp?.team?.color ? `#${homeComp.team.color}` : undefined,
        rank: homeComp?.rank || undefined,
        record: homeComp?.record?.[0]?.summary || undefined,
      },
      awayTeam: {
        id: awayId,
        name: awayComp?.team?.displayName || awayComp?.team?.name || 'Deplasman',
        shortName: awayComp?.team?.shortDisplayName || awayComp?.team?.name || 'Dep',
        abbreviation: awayComp?.team?.abbreviation || '',
        logo: awayComp?.team?.logos?.[0]?.href || awayComp?.team?.logo || undefined,
        color: awayComp?.team?.color ? `#${awayComp.team.color}` : undefined,
        rank: awayComp?.rank || undefined,
        record: awayComp?.record?.[0]?.summary || undefined,
      },
      homeScore:
        mapped.status === 'live' || mapped.status === 'finished'
          ? Number(homeComp?.score ?? 0)
          : null,
      awayScore:
        mapped.status === 'live' || mapped.status === 'finished'
          ? Number(awayComp?.score ?? 0)
          : null,
      venue: summary?.gameInfo?.venue?.fullName || comp?.venue?.fullName || undefined,
      important: Boolean(leagueInfo?.featured),
      source: 'espn',
    };

    const stats = parseBoxscoreStats(summary?.boxscore?.teams || [], homeId);
    const rosters: any[] = summary?.rosters || [];
    const homeRoster = rosters.find((r) => String(r?.team?.id) === homeId) || rosters[0];
    const awayRoster = rosters.find((r) => r !== homeRoster) || rosters[1];

    const injuriesArr: any[] = summary?.injuries || [];
    const homeInjRaw = injuriesArr.find((x) => String(x?.team?.id) === homeId)?.injuries || [];
    const awayInjRaw = injuriesArr.find((x) => String(x?.team?.id) === awayId)?.injuries || [];

    const formsArr: any[] = summary?.header?.competitions?.[0]?.competitors || [];
    const teamForms: any[] = summary?.lastFiveGames || [];
    const homeFormRaw = teamForms.find((t) => String(t?.team?.id) === homeId) || null;
    const awayFormRaw = teamForms.find((t) => String(t?.team?.id) === awayId) || null;

    const homeForm = parseFormFromSummary(homeFormRaw);
    const awayForm = parseFormFromSummary(awayFormRaw);
    const h2h = parseH2H(summary, homeId);

    // If ESPN provides compact form string on competitors
    if (formsArr.length >= 2) {
      if (homeComp?.form && !match.homeTeam.form) match.homeTeam.form = homeComp.form;
      if (awayComp?.form && !match.awayTeam.form) match.awayTeam.form = awayComp.form;
    }

    const standings = standingsRes.status === 'fulfilled' ? standingsRes.value.standings : [];
    const homeStanding = standings.find((s) => s.teamId === homeId) || null;
    const awayStanding = standings.find((s) => s.teamId === awayId) || null;

    const keyEventsRaw: any[] = summary?.keyEvents || [];
    const keyEvents: KeyEvent[] = keyEventsRaw.slice(0, 20).map((ev: any) => ({
      minute: ev.clock?.displayValue || '',
      type: ev.type?.text || 'Olay',
      text: ev.text || ev.shortText || ev.type?.text || '',
      teamSide:
        String(ev.team?.id) === homeId ? 'home' : String(ev.team?.id) === awayId ? 'away' : undefined,
    }));

    const officials: string[] = (summary?.gameInfo?.officials || [])
      .map((o: any) => o.displayName || o.fullName)
      .filter(Boolean);

    const dataNotes: string[] = [];
    if (stats.length === 0) dataNotes.push('Canlı maç istatistikleri henüz yayınlanmadı.');
    if (!homeRoster && !awayRoster) dataNotes.push('Resmi ilk 11 kadrosu henüz açıklanmadı.');
    if (!h2h) dataNotes.push('İkili rekabet geçmişi bu etkinlik için ESPN yanıtında bulunmuyor.');
    if (homeInjRaw.length === 0 && awayInjRaw.length === 0) {
      dataNotes.push('Sakatlık/ceza listesi ESPN tarafından paylaşılmadı.');
    }

    const detail: MatchDetail = {
      match,
      stats,
      firstHalfStats: [],
      secondHalfStats: [],
      homeForm,
      awayForm,
      h2h,
      homeLineup: parseTeamLineup(homeRoster),
      awayLineup: parseTeamLineup(awayRoster),
      homeInjuries: parseInjuries(homeInjRaw),
      awayInjuries: parseInjuries(awayInjRaw),
      homeStanding,
      awayStanding,
      officials,
      attendance: summary?.gameInfo?.attendance || undefined,
      keyEvents,
      dataNotes,
      fetchedAt: new Date().toISOString(),
    };

    const ttlMs = match.status === 'live' ? 15_000 : match.status === 'finished' ? 600_000 : 180_000;
    setCached(cacheKey, detail, ttlMs);
    res.json(detail);
  } catch (err) {
    console.error('[match detail error]', league, eventId, err instanceof Error ? err.message : err);
    res.status(502).json({error: 'Maç detayları yüklenirken bir sorun oluştu.'});
  }
});

app.post('/api/assistant', async (req, res) => {
  const {question, match, prediction, detail} = req.body as {
    question?: string;
    match?: MatchSummary | null;
    prediction?: PoissonPrediction | null;
    detail?: MatchDetail | null;
  };

  if (!question || typeof question !== 'string' || question.trim().length < 2) {
    res.status(400).json({error: 'Lütfen geçerli bir analiz sorusu yazın.'});
    return;
  }

  const cleanQuestion = question.trim().slice(0, 4000);
  const ai = getGeminiClient();

  if (!ai) {
    const reply = generateRuleBasedAssistantReply({
      question: cleanQuestion,
      match: match || null,
      prediction: prediction || null,
      detail: detail || null,
    });
    res.json({
      reply,
      source: 'rule-based',
      note: 'Sunucuda yapay zekâ anahtarı tanımlı olmadığından kural tabanlı Türkçe analiz motoru kullanıldı.',
    });
    return;
  }

  try {
    const contextParts: string[] = [];
    if (match) {
      contextParts.push(
        `Seçili maç: ${match.homeTeam.name} - ${match.awayTeam.name} (${match.leagueName}), Durum: ${match.statusText}, Skor: ${match.homeScore ?? '-'}-${match.awayScore ?? '-'}`,
      );
    }
    if (prediction) {
      contextParts.push(
        `Poisson Verileri: Ev xG=${prediction.homeLambda}, Dep xG=${prediction.awayLambda}, 1X2=(%${prediction.homeWinPct} / %${prediction.drawPct} / %${prediction.awayWinPct}), 2.5 Üst=%${prediction.over25Pct}, 1.5 Üst=%${prediction.over15Pct}, KG Var=%${prediction.bttsYesPct}, En olası skorlar=${prediction.topScores.slice(0, 3).map((s) => `${s.home}-${s.away}(%${s.probability})`).join(', ')}, Güven=%${prediction.confidencePct}(${prediction.confidenceLabel}), Risk=${prediction.riskLevel}`,
      );
    }
    if (detail?.homeInjuries?.length || detail?.awayInjuries?.length) {
      contextParts.push(
        `Sakatlıklar: Ev=${detail.homeInjuries.length}, Dep=${detail.awayInjuries.length}`,
      );
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'Sen TaktikAnaliz platformunun kıdemli Türkçe futbol veri analisti ve istatistik uzmanısın. Yanıtlarını net, okunaklı, abartısız ve Türkçe ver. Asla kesin sonuç, oran veya kazanç garantisi uydurma. Verilmeyen kadro/sakatlık/istatistik bilgilerini uydurma. İstatistiksel belirsizliği ve risk seviyesini her zaman dürüstçe belirt. Kısa maddeler kullan.',
      input:
        contextParts.length > 0
          ? `${contextParts.join('\n')}\n\nKullanıcı sorusu: ${cleanQuestion}`
          : cleanQuestion,
      store: false,
    });

    const text = interaction.output_text?.trim();
    if (!text) {
      throw new Error('Boş yanıt');
    }
    res.json({reply: text, source: 'gemini'});
  } catch (err) {
    console.error('[assistant gemini fallback]', err instanceof Error ? err.message : err);
    const reply = generateRuleBasedAssistantReply({
      question: cleanQuestion,
      match: match || null,
      prediction: prediction || null,
      detail: detail || null,
    });
    res.json({
      reply,
      source: 'rule-based',
      note: 'Yapay zekâ servisine şu an ulaşılamadı; yanıt kural tabanlı istatistik motoruyla üretildi.',
    });
  }
});

// Mount Vite in dev, static dist/ in production
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    process.env.DISABLE_HMR = process.env.DISABLE_HMR || 'true';
    const {createServer} = await import('vite');
    const vite = await createServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });

    // Prevent Vite 8's injected @vite/client from opening a failing ws://:24678
    // connection behind the single-port preview proxy when HMR is disabled.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const patched = result.code.replace(
          'await wsTransport.connect(handlers);',
          'return;',
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(patched);
      } catch {
        next();
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.set('trust proxy', 1);

      // Serve /manifest.json as an alias to generated /manifest.webmanifest
      app.get('/manifest.json', (_req, res, next) => {
        const manifestPath = path.join(distDir, 'manifest.webmanifest');
        if (fs.existsSync(manifestPath)) {
          res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          res.sendFile(manifestPath);
          return;
        }
        next();
      });

      app.use(
        express.static(distDir, {
          setHeaders: (res, filePath) => {
            if (filePath.endsWith('.webmanifest') || filePath.endsWith('manifest.json')) {
              res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
              res.setHeader('Cache-Control', 'no-cache');
            } else if (filePath.endsWith('sw.js') || filePath.endsWith('registerSW.js')) {
              res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            } else if (filePath.endsWith('.png') || filePath.endsWith('.svg')) {
              res.setHeader('Cache-Control', 'public, max-age=86400');
            }
          },
        }),
      );

      app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api/')) {
          next();
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TaktikAnaliz server running on http://0.0.0.0:${PORT} (${isProd ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});

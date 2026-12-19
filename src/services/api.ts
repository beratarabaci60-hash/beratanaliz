import type {
  MatchDetail,
  MatchSummary,
  PoissonPrediction,
  StandingEntry,
} from '../types/match.ts';

export interface ScoreboardResponse {
  matches: MatchSummary[];
  date: string;
  league: string;
  fetchedAt: string;
  leagueErrors: string[];
}

export interface StandingsResponse {
  league: string;
  leagueName: string;
  season?: string;
  standings: StandingEntry[];
  fetchedAt: string;
}

export interface AssistantResponse {
  reply: string;
  source: 'gemini' | 'rule-based';
  note?: string;
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    let errMsg = `Sunucu hatası (${res.status})`;
    try {
      const data = (await res.json()) as {error?: string};
      if (data?.error) errMsg = data.error;
    } catch {
      // ignore json parse error
    }
    throw new Error(errMsg);
  }
  return (await res.json()) as T;
}

export function formatDateParam(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

export const api = {
  getHealth: () =>
    fetchJson<{status: string; aiEnabled: boolean; cacheEntries: number}>('/api/health'),

  getScoreboard: (date: string, league = 'all') =>
    fetchJson<ScoreboardResponse>(
      `/api/espn/scoreboard?date=${encodeURIComponent(date)}&league=${encodeURIComponent(league)}`,
    ),

  getStandings: (league: string) =>
    fetchJson<StandingsResponse>(`/api/espn/standings/${encodeURIComponent(league)}`),

  getMatchDetail: (league: string, eventId: string) =>
    fetchJson<MatchDetail>(
      `/api/espn/match/${encodeURIComponent(league)}/${encodeURIComponent(eventId)}`,
    ),

  askAssistant: (payload: {
    question: string;
    match?: MatchSummary | null;
    prediction?: PoissonPrediction | null;
    detail?: MatchDetail | null;
  }) =>
    fetchJson<AssistantResponse>('/api/assistant', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload),
    }),
};

import {ArrowLeft, ChevronRight, Search, Star} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {EmptyState, ErrorState, LoadingSkeleton, MatchCard} from '../components/MatchCard.tsx';
import {LeagueBadgeIcon, TeamLogo} from '../components/VisualPrimitives.tsx';
import {TOP_LEAGUES} from '../data/leagues.ts';
import {api, formatDateParam} from '../services/api.ts';
import type {LeagueInfo, LeagueRegion, MatchSummary, StandingEntry} from '../types/match.ts';

type LeagueViewTab = 'standings' | 'played' | 'upcoming';

export function LeaguesScreen({
  favoriteLeagues,
  favoriteMatchIds,
  onToggleFavoriteLeague,
  onToggleFavoriteMatch,
  onSelectMatch,
}: {
  favoriteLeagues: string[];
  favoriteMatchIds: string[];
  onToggleFavoriteLeague: (slug: string) => void;
  onToggleFavoriteMatch: (id: string) => void;
  onSelectMatch: (m: MatchSummary) => void;
}) {
  const [search, setSearch] = useState('');
  const [regionFilter, setRegionFilter] = useState<'all' | LeagueRegion>('all');
  const [selectedLeague, setSelectedLeague] = useState<LeagueInfo | null>(null);
  const [leagueTab, setLeagueTab] = useState<LeagueViewTab>('standings');

  const [standings, setStandings] = useState<StandingEntry[]>([]);
  const [season, setSeason] = useState<string | undefined>();
  const [leagueMatches, setLeagueMatches] = useState<MatchSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredLeagues = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr-TR');
    return TOP_LEAGUES.filter((l) => {
      if (regionFilter !== 'all' && l.region !== regionFilter) return false;
      if (!q) return true;
      return (
        l.name.toLocaleLowerCase('tr-TR').includes(q) ||
        l.country.toLocaleLowerCase('tr-TR').includes(q) ||
        l.slug.toLowerCase().includes(q)
      );
    });
  }, [search, regionFilter]);

  useEffect(() => {
    if (!selectedLeague) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);

    Promise.allSettled([
      api.getStandings(selectedLeague.slug),
      api.getScoreboard(formatDateParam(yesterday), selectedLeague.slug),
      api.getScoreboard(formatDateParam(today), selectedLeague.slug),
      api.getScoreboard(formatDateParam(tomorrow), selectedLeague.slug),
    ]).then(([stRes, yRes, tRes, tmRes]) => {
      if (cancelled) return;
      if (stRes.status === 'fulfilled') {
        setStandings(stRes.value.standings);
        setSeason(stRes.value.season);
      } else {
        setStandings([]);
        setError('Puan durumu verisi bu lig için şu anda alınamadı.');
      }

      const merged = new Map<string, MatchSummary>();
      for (const r of [yRes, tRes, tmRes]) {
        if (r.status === 'fulfilled') {
          for (const m of r.value.matches) merged.set(m.id, m);
        }
      }
      setLeagueMatches(
        Array.from(merged.values()).sort((a, b) => a.date.localeCompare(b.date)),
      );
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [selectedLeague]);

  if (selectedLeague) {
    const played = leagueMatches.filter((m) => m.status === 'finished' || m.status === 'live');
    const upcoming = leagueMatches.filter((m) => m.status === 'upcoming');
    const isFav = favoriteLeagues.includes(selectedLeague.slug);

    return (
      <div className="space-y-5 pb-8">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSelectedLeague(null)}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/[0.08] bg-[#0e1511] px-3.5 text-sm font-medium text-zinc-200 hover:border-emerald-500/35 hover:text-white transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Liglere Dön</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleFavoriteLeague(selectedLeague.slug)}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/[0.08] bg-[#0e1511] px-3.5 text-xs font-medium text-zinc-200 hover:border-amber-400/40 transition"
          >
            <Star className={`w-4 h-4 ${isFav ? 'fill-amber-400 text-amber-400' : 'text-zinc-400'}`} />
            <span>{isFav ? 'Favoride' : 'Favoriye Ekle'}</span>
          </button>
        </div>

        <div className="taktik-surface-accent rounded-2xl p-5 flex items-center gap-4">
          <LeagueBadgeIcon league={selectedLeague} />
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-xl sm:text-2xl font-bold text-white truncate">
              {selectedLeague.name}
            </h1>
            <p className="mt-0.5 text-xs text-zinc-400">
              {selectedLeague.country} · <span className="font-mono">{selectedLeague.slug}</span>
              {season ? ` · ${season}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-white/[0.06] bg-[#0b100d] p-1">
          {(
            [
              {key: 'standings', label: 'Puan Durumu'},
              {key: 'played', label: `Oynanan (${played.length})`},
              {key: 'upcoming', label: `Gelecek (${upcoming.length})`},
            ] as {key: LeagueViewTab; label: string}[]
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setLeagueTab(t.key)}
              className={`flex-1 rounded-lg py-2 px-3 text-xs font-medium transition whitespace-nowrap ${
                leagueTab === t.key
                  ? 'bg-emerald-500 text-zinc-950 font-semibold'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <LoadingSkeleton rows={8} />
        ) : leagueTab === 'standings' ? (
          error && standings.length === 0 ? (
            <ErrorState message={error} />
          ) : standings.length === 0 ? (
            <EmptyState
              title="Puan durumu bulunamadı"
              message="Veri sağlayıcı bu lig için güncel tablo döndürmedi."
            />
          ) : (
            <div className="taktik-surface overflow-x-auto rounded-2xl">
              <table className="w-full min-w-[540px] text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-white/[0.08] text-zinc-400">
                    <th className="py-3 px-3 font-medium w-10">#</th>
                    <th className="py-3 px-2 font-medium">Takım</th>
                    <th className="py-3 px-2 text-center font-medium">O</th>
                    <th className="py-3 px-2 text-center font-medium">G</th>
                    <th className="py-3 px-2 text-center font-medium">B</th>
                    <th className="py-3 px-2 text-center font-medium">M</th>
                    <th className="py-3 px-2 text-center font-medium">AG:YG</th>
                    <th className="py-3 px-2 text-center font-medium">AV</th>
                    <th className="py-3 px-3 text-center font-semibold text-emerald-400">P</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] tabular-nums font-mono">
                  {standings.map((row) => (
                    <tr key={row.teamId || row.rank} className="hover:bg-white/[0.03] transition">
                      <td className="py-2.5 px-3 text-zinc-400 font-semibold">{row.rank}</td>
                      <td className="py-2.5 px-2 font-sans">
                        <div className="flex items-center gap-2.5 min-w-[160px]">
                          <TeamLogo src={row.logo} name={row.teamName} size="xs" />
                          <span className="font-medium text-zinc-100 truncate">{row.teamName}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-center text-zinc-300">{row.played}</td>
                      <td className="py-2.5 px-2 text-center text-emerald-300">{row.won}</td>
                      <td className="py-2.5 px-2 text-center text-amber-300">{row.drawn}</td>
                      <td className="py-2.5 px-2 text-center text-red-300">{row.lost}</td>
                      <td className="py-2.5 px-2 text-center text-zinc-400">
                        {row.goalsFor}:{row.goalsAgainst}
                      </td>
                      <td className="py-2.5 px-2 text-center text-zinc-200">
                        {row.goalDiff > 0 ? `+${row.goalDiff}` : row.goalDiff}
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold text-white">{row.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : leagueTab === 'played' ? (
          played.length === 0 ? (
            <EmptyState
              title="Yakın tarihli oynanan maç yok"
              message="Dün veya bugün için bu ligde tamamlanan/canlı maç kaydı bulunamadı."
            />
          ) : (
            <div className="space-y-2.5">
              {played.map((m) => (
                <MatchCard
                  key={m.id}
                  match={m}
                  isFavorite={favoriteMatchIds.includes(m.id)}
                  onSelect={onSelectMatch}
                  onToggleFavorite={onToggleFavoriteMatch}
                />
              ))}
            </div>
          )
        ) : upcoming.length === 0 ? (
          <EmptyState
            title="Yakın tarihli gelecek maç yok"
            message="Bugün veya yarın için bu ligde planlanan maç kaydı bulunamadı."
          />
        ) : (
          <div className="space-y-2.5">
            {upcoming.map((m) => (
              <MatchCard
                key={m.id}
                match={m}
                isFavorite={favoriteMatchIds.includes(m.id)}
                onSelect={onSelectMatch}
                onToggleFavorite={onToggleFavoriteMatch}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">Ligler</h1>
        <p className="mt-1 text-sm text-zinc-400">
          20 seçkin dünya ve Avrupa liginin puan durumu, oynanan ve gelecek maçları.
        </p>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Lig veya ülke ara..."
          className="h-12 w-full rounded-2xl border border-white/[0.08] bg-[#0d1410] pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 focus:border-emerald-500/50 focus:outline-none"
        />
      </div>

      {/* Region Segmented Tabs */}
      <div className="flex items-center gap-1 rounded-xl border border-white/[0.06] bg-[#0b100d] p-1 w-full sm:w-fit">
        {(
          [
            {key: 'all', label: 'Tüm Ligler (20)'},
            {key: 'europe', label: 'Avrupa (15)'},
            {key: 'world', label: 'Dünya (5)'},
          ] as {key: 'all' | LeagueRegion; label: string}[]
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setRegionFilter(tab.key)}
            className={`flex-1 sm:flex-initial rounded-lg px-4 py-2 text-xs font-medium transition whitespace-nowrap ${
              regionFilter === tab.key
                ? 'bg-emerald-500 text-zinc-950 font-semibold'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {filteredLeagues.map((league) => {
          const isFav = favoriteLeagues.includes(league.slug);
          return (
            <div
              key={league.slug}
              role="button"
              tabIndex={0}
              onClick={() => {
                setSelectedLeague(league);
                setLeagueTab('standings');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedLeague(league);
                  setLeagueTab('standings');
                }
              }}
              className="group flex min-h-[68px] cursor-pointer items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-[#0d1410] p-3.5 transition hover:border-emerald-500/35 hover:bg-[#121c17]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <LeagueBadgeIcon league={league} />
                <div className="min-w-0">
                  <div className="truncate font-display text-sm font-semibold text-white">
                    {league.name}
                  </div>
                  <div className="mt-0.5 text-xs text-zinc-400">
                    {league.country} · <span className="font-mono text-zinc-500">{league.slug}</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleFavoriteLeague(league.slug);
                  }}
                  aria-label="Favori lig"
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-zinc-500 hover:bg-white/5 hover:text-amber-300"
                >
                  <Star className={`w-4 h-4 ${isFav ? 'fill-amber-400 text-amber-400' : ''}`} />
                </button>
                <ChevronRight className="w-4 h-4 text-zinc-600 transition group-hover:translate-x-0.5 group-hover:text-emerald-400" />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

import {Filter, Search} from 'lucide-react';
import {useMemo, useState} from 'react';
import {DateSelectorStrip} from '../components/DateSelectorStrip.tsx';
import {EmptyState, ErrorState, LoadingSkeleton, MatchCard} from '../components/MatchCard.tsx';
import {TOP_LEAGUES} from '../data/leagues.ts';
import type {MatchStatus, MatchSummary} from '../types/match.ts';

export function MatchesScreen({
  matches,
  loading,
  error,
  selectedDate,
  favoriteMatchIds,
  onSelectDate,
  onRefresh,
  onSelectMatch,
  onToggleFavoriteMatch,
}: {
  matches: MatchSummary[];
  loading: boolean;
  error: string | null;
  selectedDate: Date;
  favoriteMatchIds: string[];
  onSelectDate: (d: Date) => void;
  onRefresh: () => void;
  onSelectMatch: (m: MatchSummary) => void;
  onToggleFavoriteMatch: (id: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | MatchStatus>('all');
  const [leagueSlug, setLeagueSlug] = useState<string>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr-TR');
    return matches.filter((m) => {
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (leagueSlug !== 'all' && m.leagueSlug !== leagueSlug) return false;
      if (!q) return true;
      return (
        m.homeTeam.name.toLocaleLowerCase('tr-TR').includes(q) ||
        m.awayTeam.name.toLocaleLowerCase('tr-TR').includes(q) ||
        m.leagueName.toLocaleLowerCase('tr-TR').includes(q)
      );
    });
  }, [matches, search, statusFilter, leagueSlug]);

  return (
    <div className="space-y-5 pb-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">Maçlar</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Tarih, lig ve takım filtresiyle tüm karşılaşmaları tarayın.
        </p>
      </div>

      <DateSelectorStrip selectedDate={selectedDate} onSelectDate={onSelectDate} />

      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="relative md:col-span-6">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Takım veya lig ara..."
            className="h-11 w-full rounded-xl border border-white/[0.08] bg-[#0d1410] pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 focus:border-emerald-500/50 focus:outline-none"
          />
        </div>
        <div className="relative md:col-span-6">
          <Filter className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <select
            value={leagueSlug}
            onChange={(e) => setLeagueSlug(e.target.value)}
            className="h-11 w-full appearance-none rounded-xl border border-white/[0.08] bg-[#0d1410] pl-10 pr-4 text-sm text-zinc-100 focus:border-emerald-500/50 focus:outline-none"
          >
            <option value="all">Tüm Ligler (20 Lig)</option>
            {TOP_LEAGUES.map((l) => (
              <option key={l.slug} value={l.slug}>
                {l.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar rounded-xl border border-white/[0.06] bg-[#0b100d] p-1 w-full sm:w-fit">
        {(
          [
            {key: 'all', label: 'Tümü'},
            {key: 'live', label: 'Canlı'},
            {key: 'upcoming', label: 'Yaklaşan'},
            {key: 'finished', label: 'Bitti'},
          ] as {key: 'all' | MatchStatus; label: string}[]
        ).map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => setStatusFilter(s.key)}
            className={`rounded-lg px-4 py-1.5 text-xs font-medium transition whitespace-nowrap shrink-0 ${
              statusFilter === s.key
                ? 'bg-emerald-500 text-zinc-950 font-semibold'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="text-xs text-zinc-400 tabular-nums">
        Toplam <span className="font-semibold text-zinc-200">{filtered.length}</span> maç listeleniyor
      </div>

      {loading && matches.length === 0 ? (
        <LoadingSkeleton rows={6} />
      ) : error && matches.length === 0 ? (
        <ErrorState message={error} onRetry={onRefresh} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Eşleşen maç bulunamadı"
          message="Arama veya lig filtrelerini temizleyerek tekrar deneyin."
          actionLabel="Filtreleri Temizle"
          onAction={() => {
            setSearch('');
            setStatusFilter('all');
            setLeagueSlug('all');
          }}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {filtered.map((m) => (
            <MatchCard
              key={`${m.leagueSlug}-${m.id}`}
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

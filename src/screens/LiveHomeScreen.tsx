import {ChevronRight, Play, RefreshCw} from 'lucide-react';
import {useMemo, useState} from 'react';
import {DateSelectorStrip} from '../components/DateSelectorStrip.tsx';
import {EmptyState, ErrorState, LoadingSkeleton, MatchCard} from '../components/MatchCard.tsx';
import {PWAInstallButton} from '../components/PWAControls.tsx';
import type {MainTab, MatchSummary} from '../types/match.ts';
import {getLiveDisplayStatus, useLiveNow} from '../utils/liveClock.ts';

type HomeFilter = 'all' | 'live' | 'upcoming' | 'finished';

export function LiveHomeScreen({
  matches,
  loading,
  error,
  selectedDate,
  lastUpdated,
  favoriteMatchIds,
  onSelectDate,
  onRefresh,
  onSelectMatch,
  onToggleFavoriteMatch,
  onNavigate,
}: {
  matches: MatchSummary[];
  loading: boolean;
  error: string | null;
  selectedDate: Date;
  lastUpdated: Date | null;
  favoriteMatchIds: string[];
  onSelectDate: (d: Date) => void;
  onRefresh: () => void;
  onSelectMatch: (m: MatchSummary) => void;
  onToggleFavoriteMatch: (id: string) => void;
  onNavigate: (tab: MainTab) => void;
}) {
  const [filter, setFilter] = useState<HomeFilter>('all');

  const liveMatches = useMemo(() => matches.filter((m) => m.status === 'live'), [matches]);
  const featuredLive = useMemo(() => liveMatches.slice(0, 4), [liveMatches]);
  const nowMs = useLiveNow(liveMatches.length > 0, 5_000);

  const counts = useMemo(
    () => ({
      all: matches.length,
      live: liveMatches.length,
      upcoming: matches.filter((m) => m.status === 'upcoming').length,
      finished: matches.filter((m) => m.status === 'finished').length,
    }),
    [matches, liveMatches],
  );

  const filteredMatches = useMemo(() => {
    if (filter === 'all') return matches;
    return matches.filter((m) => m.status === filter);
  }, [matches, filter]);

  const importantUpcoming = useMemo(
    () =>
      matches
        .filter((m) => m.important && (m.status === 'upcoming' || m.status === 'live'))
        .slice(0, 4),
    [matches],
  );

  return (
    <div className="space-y-6 pb-8">
      {/* Hero Banner matching Screen 1 */}
      <section className="relative overflow-hidden rounded-3xl border border-emerald-500/25 bg-[#060c09] min-h-[250px] lg:min-h-[310px] flex items-end lg:items-center shadow-[0_14px_45px_-22px_rgba(16,185,129,0.35)]">
        <img
          src="/src/assets/images/hero_taktik_player_1797678836566.jpg"
          alt="TaktikAnaliz Futbol Veri Platformu"
          className="absolute inset-0 h-full w-full object-cover object-right opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#050706] via-[#050706]/82 to-emerald-950/20" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#050706] via-[#050706]/25 to-transparent" />

        <div className="relative z-10 w-full max-w-2xl p-6 sm:p-8 lg:p-10">
          <div className="inline-flex items-center gap-2 font-display text-lg sm:text-xl font-bold tracking-tight text-white">
            <img
              src="/pwa-192x192.png"
              alt="TaktikAnaliz"
              className="h-7 w-7 rounded-lg ring-1 ring-emerald-500/30"
            />
            <span>
              Taktik<span className="text-emerald-400">Analiz</span>
            </span>
          </div>
          <h1 className="mt-2 font-display text-3xl sm:text-4xl lg:text-5xl font-bold leading-tight text-white [text-wrap:balance]">
            Futbolun En Akıllı Analizi
          </h1>
          <div className="mt-1.5 text-xs sm:text-sm font-medium tracking-wide text-emerald-300/90">
            İstatistik · Tahmin · Strateji
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('matches')}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-emerald-500 to-green-400 px-6 py-3 text-sm font-bold text-zinc-950 shadow-[0_0_24px_-4px_rgba(34,197,94,0.65)] transition hover:brightness-110 active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              <span>Analizlere Başla</span>
              <Play className="w-3.5 h-3.5 fill-zinc-950" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('poisson')}
              className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-[#091510]/80 px-5 py-3 text-sm font-semibold text-emerald-200 backdrop-blur-sm transition hover:border-emerald-400 hover:bg-emerald-500/15 whitespace-nowrap shrink-0"
            >
              <span>Poisson Tahmin</span>
            </button>
            <PWAInstallButton compact />
          </div>
        </div>
      </section>

      {/* Date Selector + Refresh Row */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex-1 min-w-0">
          <DateSelectorStrip selectedDate={selectedDate} onSelectDate={onSelectDate} />
        </div>
        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
          {lastUpdated && (
            <span className="text-xs text-zinc-400 tabular-nums">
              Güncelleme:{' '}
              {lastUpdated.toLocaleTimeString('tr-TR', {hour: '2-digit', minute: '2-digit'})}
            </span>
          )}
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/[0.08] bg-[#0e1511] px-3.5 text-xs font-medium text-zinc-200 transition hover:border-emerald-500/40 hover:text-emerald-300 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-emerald-400' : ''}`} />
            <span>Yenile</span>
          </button>
        </div>
      </div>

      {/* Live Matches Spotlight */}
      {featuredLive.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <h2 className="font-display text-lg font-semibold text-white">Canlı Maçlar</h2>
              <span className="font-mono tabular-nums text-xs text-zinc-400">
                · {liveMatches.length} maç
              </span>
            </div>
            <button
              type="button"
              onClick={() => setFilter('live')}
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-300 whitespace-nowrap shrink-0"
            >
              <span>Tümünü Gör</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            {featuredLive.map((m) => (
              <MatchCard
                key={m.id}
                match={m}
                variant="featured"
                isFavorite={favoriteMatchIds.includes(m.id)}
                onSelect={onSelectMatch}
                onToggleFavorite={onToggleFavoriteMatch}
              />
            ))}
          </div>
        </section>
      )}

      {/* Main Content Split on Desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold text-white">Günün Maçları</h2>

            {/* Segmented Filter Tabs */}
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar rounded-xl border border-white/[0.06] bg-[#0b100d] p-1">
              {(
                [
                  {key: 'all', label: `Tümü (${counts.all})`},
                  {key: 'live', label: `Canlı (${counts.live})`},
                  {key: 'upcoming', label: `Yaklaşan (${counts.upcoming})`},
                  {key: 'finished', label: `Bitti (${counts.finished})`},
                ] as {key: HomeFilter; label: string}[]
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilter(tab.key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition whitespace-nowrap shrink-0 ${
                    filter === tab.key
                      ? 'bg-emerald-500 text-zinc-950 font-semibold'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {loading && matches.length === 0 ? (
            <LoadingSkeleton rows={6} />
          ) : error && matches.length === 0 ? (
            <ErrorState message={error} onRetry={onRefresh} />
          ) : filteredMatches.length === 0 ? (
            <EmptyState
              title="Bu filtrede maç bulunamadı"
              message="Seçili tarihte veya durum filtresinde karşılaşma yok. Başka bir gün seçebilir ya da tüm maçları görüntüleyebilirsiniz."
              actionLabel={filter !== 'all' ? 'Tümünü Göster' : undefined}
              onAction={filter !== 'all' ? () => setFilter('all') : undefined}
            />
          ) : (
            <div className="space-y-2.5">
              {filteredMatches.slice(0, 30).map((m) => (
                <MatchCard
                  key={`${m.leagueSlug}-${m.id}`}
                  match={m}
                  isFavorite={favoriteMatchIds.includes(m.id)}
                  onSelect={onSelectMatch}
                  onToggleFavorite={onToggleFavoriteMatch}
                />
              ))}
              {filteredMatches.length > 30 && (
                <button
                  type="button"
                  onClick={() => onNavigate('matches')}
                  className="w-full rounded-xl border border-emerald-500/25 bg-[#0d1511] py-3 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/10 transition"
                >
                  Kalan {filteredMatches.length - 30} maçı Maçlar ekranında görüntüle
                </button>
              )}
            </div>
          )}
        </section>

        {/* Side Column: Öne Çıkanlar + Hızlı Özet */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="taktik-surface rounded-2xl p-5">
            <h3 className="font-display text-base font-semibold text-white">Günün Veri Özeti</h3>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-white/[0.06] bg-[#080d0a] p-3">
                <div className="text-xs text-zinc-400">Canlı</div>
                <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-emerald-400">
                  {counts.live}
                </div>
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-[#080d0a] p-3">
                <div className="text-xs text-zinc-400">Yaklaşan</div>
                <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-white">
                  {counts.upcoming}
                </div>
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-[#080d0a] p-3">
                <div className="text-xs text-zinc-400">Tamamlanan</div>
                <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-zinc-300">
                  {counts.finished}
                </div>
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-[#080d0a] p-3">
                <div className="text-xs text-zinc-400">Takip Edilen Lig</div>
                <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-emerald-300">
                  20
                </div>
              </div>
            </div>
            <p className="mt-4 text-xs leading-relaxed text-zinc-400">
              Canlı karşılaşmalar varken veriler her 60 saniyede bir otomatik yenilenir. Tüm tahminler bağımsız Poisson dağılımıyla hesaplanır.
            </p>
          </div>

          {importantUpcoming.length > 0 && (
            <div className="taktik-surface rounded-2xl p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-base font-semibold text-white">Öne Çıkanlar</h3>
                <button
                  type="button"
                  onClick={() => onNavigate('leagues')}
                  className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
                >
                  20 Lig
                </button>
              </div>
              <div className="space-y-2">
                {importantUpcoming.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectMatch(m)}
                    className="w-full rounded-xl border border-white/[0.06] bg-[#080d0a] px-3 py-2.5 text-left transition hover:border-emerald-500/35"
                  >
                    <div className="flex items-center justify-between text-[11px] text-zinc-500">
                      <span className="truncate">{m.leagueName}</span>
                      <span className="font-mono text-emerald-400 shrink-0">
                        {m.status === 'live' ? getLiveDisplayStatus(m, nowMs) : m.statusText}
                      </span>
                    </div>
                    <div className="mt-1 text-sm font-medium text-zinc-100 truncate">
                      {m.homeTeam.shortName} - {m.awayTeam.shortName}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

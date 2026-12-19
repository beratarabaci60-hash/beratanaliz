import {BarChart2, Star, Trash2} from 'lucide-react';
import {useState} from 'react';
import {EmptyState, MatchCard} from '../components/MatchCard.tsx';
import {LeagueBadgeIcon, TeamLogo} from '../components/VisualPrimitives.tsx';
import {LEAGUE_BY_SLUG} from '../data/leagues.ts';
import type {FavoriteTeam} from '../services/storage.ts';
import type {
  MatchSummary,
  SavedAnalysisRecord,
  SavedCouponRecord,
} from '../types/match.ts';

type SavedSubTab = 'teams' | 'leagues' | 'matches' | 'analyses' | 'coupons';

export function SavedScreen({
  favoriteTeams,
  favoriteLeagues,
  favoriteMatchIds,
  allMatches,
  savedAnalyses,
  savedCoupons,
  onToggleFavoriteTeam,
  onToggleFavoriteLeague,
  onToggleFavoriteMatch,
  onDeleteAnalysis,
  onDeleteCoupon,
  onSelectMatch,
}: {
  favoriteTeams: FavoriteTeam[];
  favoriteLeagues: string[];
  favoriteMatchIds: string[];
  allMatches: MatchSummary[];
  savedAnalyses: SavedAnalysisRecord[];
  savedCoupons: SavedCouponRecord[];
  onToggleFavoriteTeam: (team: FavoriteTeam) => void;
  onToggleFavoriteLeague: (slug: string) => void;
  onToggleFavoriteMatch: (id: string) => void;
  onDeleteAnalysis: (id: string) => void;
  onDeleteCoupon: (id: string) => void;
  onSelectMatch: (m: MatchSummary) => void;
}) {
  const [tab, setTab] = useState<SavedSubTab>('analyses');

  const favMatches = allMatches.filter((m) => favoriteMatchIds.includes(m.id));

  return (
    <div className="space-y-5 pb-10">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">Kayıtlar ve Favoriler</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Kaydedilmiş analizleriniz, kuponlarınız, favori takımlarınız ve ligleriniz cihazınızda saklanır.
        </p>
      </div>

      {/* Sub-tabs */}
      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar rounded-xl border border-white/[0.06] bg-[#0b100d] p-1">
        {(
          [
            {key: 'analyses', label: `Analizler (${savedAnalyses.length})`},
            {key: 'coupons', label: `Kuponlar (${savedCoupons.length})`},
            {key: 'matches', label: `Maçlar (${favoriteMatchIds.length})`},
            {key: 'leagues', label: `Ligler (${favoriteLeagues.length})`},
            {key: 'teams', label: `Takımlar (${favoriteTeams.length})`},
          ] as {key: SavedSubTab; label: string}[]
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium transition whitespace-nowrap shrink-0 ${
              tab === t.key
                ? 'bg-emerald-500 text-zinc-950 font-semibold'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'analyses' && (
        savedAnalyses.length === 0 ? (
          <EmptyState
            title="Henüz kaydedilmiş analiz yok"
            message="Bir maç detayını açıp 'Kaydet' düğmesine dokunarak Poisson analiz raporunu buraya ekleyebilirsiniz."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {savedAnalyses.map((item) => (
              <div key={item.id} className="taktik-surface-accent rounded-2xl p-4 flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shrink-0">
                    <BarChart2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate font-display text-sm font-semibold text-white">
                      {item.homeTeam} - {item.awayTeam}
                    </div>
                    <div className="mt-0.5 text-xs text-zinc-400">
                      {item.leagueName} · {item.dateText}
                    </div>
                    <div className="mt-2 text-xs text-emerald-300 font-mono">
                      xG: {item.homeXg.toFixed(2)} - {item.awayXg.toFixed(2)} · {item.predictedPick}
                    </div>
                    <p className="mt-1 text-xs text-zinc-400 line-clamp-2">{item.summary}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteAnalysis(item.id)}
                  aria-label="Analizi sil"
                  className="p-2 text-zinc-500 hover:text-red-400 shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )
      )}

      {tab === 'coupons' && (
        savedCoupons.length === 0 ? (
          <EmptyState
            title="Henüz kaydedilmiş kupon yok"
            message="Toto Merkezinden strateji kuponu oluşturup kaydedebilirsiniz."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {savedCoupons.map((cpn) => (
              <div key={cpn.id} className="taktik-surface rounded-2xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-display text-sm font-semibold text-white">{cpn.name}</div>
                    <div className="text-xs text-zinc-400">
                      {cpn.riskLevel} Risk · {cpn.system}
                      {cpn.budgetTl > 0 ? ` · ${cpn.budgetTl} TL` : ''} · Ort. Olasılık %{cpn.avgConfidencePct}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteCoupon(cpn.id)}
                    aria-label="Kuponu sil"
                    className="p-2 text-zinc-500 hover:text-red-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="divide-y divide-white/[0.05] text-xs">
                  {cpn.selections.map((s) => (
                    <div key={s.matchId} className="flex items-center justify-between py-1.5">
                      <span className="text-zinc-200 truncate">{s.matchLabel}</span>
                      <span className="font-mono font-bold text-emerald-400 shrink-0">
                        {s.pick} (%{s.probabilityPct})
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {tab === 'matches' && (
        favMatches.length === 0 ? (
          <EmptyState
            title="Bugün için favori maç yok"
            message="Maç kartlarındaki yıldız simgesine dokunarak karşılaşmaları favorilere ekleyebilirsiniz."
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {favMatches.map((m) => (
              <MatchCard
                key={m.id}
                match={m}
                isFavorite
                onSelect={onSelectMatch}
                onToggleFavorite={onToggleFavoriteMatch}
              />
            ))}
          </div>
        )
      )}

      {tab === 'leagues' && (
        favoriteLeagues.length === 0 ? (
          <EmptyState
            title="Favori lig eklenmemiş"
            message="Ligler ekranından takip etmek istediğiniz ligleri yıldızlayın."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {favoriteLeagues.map((slug) => {
              const league = LEAGUE_BY_SLUG.get(slug);
              if (!league) return null;
              return (
                <div
                  key={slug}
                  className="taktik-surface rounded-2xl p-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <LeagueBadgeIcon league={league} size="sm" />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-white">{league.name}</div>
                      <div className="text-xs text-zinc-400">{league.country}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleFavoriteLeague(slug)}
                    aria-label="Favoriden çıkar"
                    className="p-2"
                  >
                    <Star className="w-4 h-4 fill-emerald-400 text-emerald-400" />
                  </button>
                </div>
              );
            })}
          </div>
        )
      )}

      {tab === 'teams' && (
        favoriteTeams.length === 0 ? (
          <EmptyState
            title="Favori takım henüz eklenmedi"
            message="Takip ettiğiniz takımlar eklendikçe burada listelenir."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {favoriteTeams.map((t) => (
              <div
                key={t.id}
                className="taktik-surface rounded-2xl p-4 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <TeamLogo src={t.logo} name={t.name} size="sm" />
                  <span className="truncate text-sm font-semibold text-white">{t.name}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleFavoriteTeam(t)}
                  className="p-2"
                  aria-label="Favoriden çıkar"
                >
                  <Star className="w-4 h-4 fill-emerald-400 text-emerald-400" />
                </button>
              </div>
            ))}
          </div>
        )
      )}
    </div>
  );
}

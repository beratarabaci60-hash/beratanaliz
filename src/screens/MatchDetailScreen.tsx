import {
  ArrowLeft,
  BookmarkPlus,
  Bot,
  Check,
  MapPin,
  Star,
  User,
} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {EmptyState, ErrorState, LoadingSkeleton} from '../components/MatchCard.tsx';
import {MatchPredictionDigest} from '../components/MatchPredictionDigest.tsx';
import {PoissonPanel} from '../components/PoissonPanel.tsx';
import {FormDots, TeamLogo} from '../components/VisualPrimitives.tsx';
import {api} from '../services/api.ts';
import {calculatePoissonPrediction} from '../services/poissonEngine.ts';
import {generateTurkishMatchReport} from '../services/reportEngine.ts';
import type {
  MatchDetail,
  MatchDetailTab,
  MatchSummary,
  PoissonPrediction,
  SavedAnalysisRecord,
} from '../types/match.ts';
import {getLiveDisplayStatus, useLiveNow} from '../utils/liveClock.ts';

const DETAIL_TABS: {key: MatchDetailTab; label: string}[] = [
  {key: 'overview', label: 'Genel Bakış'},
  {key: 'stats', label: 'İstatistikler'},
  {key: 'form', label: 'Takım Formu'},
  {key: 'h2h', label: 'İkili Rekabet'},
  {key: 'lineups', label: 'Kadrolar'},
  {key: 'injuries', label: 'Sakatlıklar'},
  {key: 'predictions', label: 'Tahminler'},
  {key: 'report', label: 'Analiz Raporu'},
];

export function MatchDetailScreen({
  initialMatch,
  isFavorite,
  onBack,
  onToggleFavorite,
  onSaveAnalysis,
  onOpenAssistant,
}: {
  initialMatch: MatchSummary;
  isFavorite: boolean;
  onBack: () => void;
  onToggleFavorite: (id: string) => void;
  onSaveAnalysis: (record: SavedAnalysisRecord) => void;
  onOpenAssistant: (match: MatchSummary, pred: PoissonPrediction, detail: MatchDetail | null) => void;
}) {
  const [activeTab, setActiveTab] = useState<MatchDetailTab>('overview');
  const [detail, setDetail] = useState<MatchDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savedFeedback, setSavedFeedback] = useState(false);

  const loadDetail = () => {
    setLoading(true);
    setError(null);
    api
      .getMatchDetail(initialMatch.leagueSlug, initialMatch.id)
      .then((res) => {
        setDetail(res);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Maç detayları yüklenemedi.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDetail();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMatch.leagueSlug, initialMatch.id]);

  const match = detail?.match || initialMatch;
  const nowMs = useLiveNow(match.status === 'live', 5_000);
  const liveStatusText = match.status === 'live' ? getLiveDisplayStatus(match, nowMs) : match.statusText;

  // Keep opened live match score & minute synchronized every 15 seconds
  useEffect(() => {
    if (match.status !== 'live') return;
    const id = window.setInterval(() => {
      api
        .getMatchDetail(initialMatch.leagueSlug, initialMatch.id)
        .then((res) => setDetail(res))
        .catch(() => {
          // Keep current detail visible on transient refresh failures
        });
    }, 15_000);
    return () => window.clearInterval(id);
  }, [match.status, initialMatch.leagueSlug, initialMatch.id]);

  const prediction = useMemo(
    () =>
      calculatePoissonPrediction({
        match,
        homeStanding: detail?.homeStanding,
        awayStanding: detail?.awayStanding,
        homeForm: detail?.homeForm,
        awayForm: detail?.awayForm,
        h2h: detail?.h2h,
        homeInjuries: detail?.homeInjuries,
        awayInjuries: detail?.awayInjuries,
        injuryDataChecked: detail !== null,
      }),
    [match, detail],
  );

  const report = useMemo(() => {
    if (!detail) return null;
    return generateTurkishMatchReport(detail, prediction);
  }, [detail, prediction]);

  const handleSaveAnalysis = () => {
    const record: SavedAnalysisRecord = {
      id: `${match.id}-${Date.now()}`,
      createdAt: new Date().toISOString(),
      matchId: match.id,
      leagueSlug: match.leagueSlug,
      homeTeam: match.homeTeam.name,
      awayTeam: match.awayTeam.name,
      leagueName: match.leagueName,
      dateText: `${match.displayDate} · ${match.displayTime}`,
      predictedPick: `${prediction.recommendedMarket}: ${prediction.recommendedPick}`,
      homeXg: prediction.homeLambda,
      awayXg: prediction.awayLambda,
      summary: report?.headline || `${match.homeTeam.name} vs ${match.awayTeam.name} Poisson analizi`,
    };
    onSaveAnalysis(record);
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 2200);
  };

  return (
    <div className="space-y-5 pb-10">
      {/* Top Action Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/[0.08] bg-[#0e1511] px-3.5 text-sm font-medium text-zinc-200 hover:border-emerald-500/35 hover:text-white transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Geri</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenAssistant(match, prediction, detail)}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 px-3 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 transition whitespace-nowrap"
          >
            <Bot className="w-4 h-4" />
            <span className="hidden sm:inline">Asistana Sor</span>
          </button>
          <button
            type="button"
            onClick={handleSaveAnalysis}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#0e1511] px-3 text-xs font-medium text-zinc-200 hover:border-emerald-500/35 transition whitespace-nowrap"
          >
            {savedFeedback ? (
              <>
                <Check className="w-4 h-4 text-emerald-400" />
                <span className="hidden sm:inline text-emerald-400">Kaydedildi</span>
              </>
            ) : (
              <>
                <BookmarkPlus className="w-4 h-4" />
                <span className="hidden sm:inline">Kaydet</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => onToggleFavorite(match.id)}
            aria-label="Favori maç"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.08] bg-[#0e1511] hover:border-amber-400/40 transition"
          >
            <Star
              className={`w-4 h-4 ${isFavorite ? 'fill-amber-400 text-amber-400' : 'text-zinc-400'}`}
            />
          </button>
        </div>
      </div>

      {/* Stadium Backdrop Hero matching Screen 3 */}
      <section className="relative overflow-hidden rounded-3xl border border-emerald-500/20 bg-[#080f0b] p-5 sm:p-8">
        <img
          src="/src/assets/images/match_stadium_header_1797678835664.jpg"
          alt="Stadyum görünümü"
          className="absolute inset-0 h-full w-full object-cover opacity-40"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#060907] via-[#060907]/75 to-[#060907]/60" />

        <div className="relative z-10 text-center">
          <div className="text-xs font-medium text-emerald-400">
            {match.leagueName} · {match.displayDate} · {match.displayTime}
          </div>

          <div className="mt-6 grid grid-cols-[1fr_auto_1fr] items-center gap-4 max-w-2xl mx-auto">
            <div className="flex flex-col items-center gap-2.5">
              <TeamLogo
                src={match.homeTeam.logo}
                name={match.homeTeam.name}
                color={match.homeTeam.color}
                size="xl"
              />
              <h2 className="font-display text-sm sm:text-lg font-bold text-white leading-tight">
                {match.homeTeam.name}
              </h2>
              {detail?.homeStanding && (
                <span className="text-[11px] text-zinc-400 font-mono">
                  {detail.homeStanding.rank}. sıra · {detail.homeStanding.points} P
                </span>
              )}
            </div>

            <div className="flex flex-col items-center px-2 sm:px-6">
              {match.homeScore !== null && match.awayScore !== null ? (
                <div className="font-mono tabular-nums text-4xl sm:text-5xl font-bold tracking-wider text-white">
                  {match.homeScore} <span className="text-zinc-500">-</span> {match.awayScore}
                </div>
              ) : (
                <div className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-emerald-300">
                  {match.displayTime}
                </div>
              )}
              <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold">
                {match.status === 'live' && (
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                )}
                <span className={match.status === 'live' ? 'text-emerald-400' : 'text-zinc-300'}>
                  {match.status === 'live'
                    ? `Canlı · ${liveStatusText}`
                    : match.status === 'finished'
                      ? 'Maç Sonucu'
                      : 'Yaklaşan Maç'}
                </span>
              </div>
            </div>

            <div className="flex flex-col items-center gap-2.5">
              <TeamLogo
                src={match.awayTeam.logo}
                name={match.awayTeam.name}
                color={match.awayTeam.color}
                size="xl"
              />
              <h2 className="font-display text-sm sm:text-lg font-bold text-white leading-tight">
                {match.awayTeam.name}
              </h2>
              {detail?.awayStanding && (
                <span className="text-[11px] text-zinc-400 font-mono">
                  {detail.awayStanding.rank}. sıra · {detail.awayStanding.points} P
                </span>
              )}
            </div>
          </div>

          {match.venue && (
            <div className="mt-5 inline-flex items-center gap-1.5 text-xs text-zinc-400">
              <MapPin className="w-3.5 h-3.5 text-emerald-400" />
              <span>{match.venue}</span>
            </div>
          )}
        </div>
      </section>

      {/* 8 Scrollable Tabs */}
      <div className="overflow-x-auto no-scrollbar border-b border-white/[0.08]">
        <div className="flex items-center gap-1 min-w-max pb-2">
          {DETAIL_TABS.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`rounded-xl px-3.5 py-2 text-xs font-medium transition whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-emerald-500 text-zinc-950 font-semibold'
                    : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Body */}
      {loading && activeTab !== 'predictions' && activeTab !== 'overview' ? (
        <LoadingSkeleton rows={5} />
      ) : error && activeTab !== 'predictions' && activeTab !== 'overview' ? (
        <ErrorState message={error} onRetry={loadDetail} />
      ) : (
        <>
          {/* 1. GENEL BAKIŞ */}
          {activeTab === 'overview' && (
            <div className="space-y-5">
              {/* Instant rich prediction & squad availability summary for EVERY match */}
              <MatchPredictionDigest
                match={match}
                detail={detail}
                prediction={prediction}
                loadingDetail={loading}
                onOpenTab={(t) => setActiveTab(t)}
              />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 space-y-5">
                {detail && detail.stats.length > 0 ? (
                  <div className="taktik-surface rounded-2xl p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-base font-semibold text-white">
                        Temel Maç İstatistikleri
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActiveTab('stats')}
                        className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
                      >
                        Tümü
                      </button>
                    </div>
                    <StatBars stats={detail.stats.slice(0, 6)} />
                  </div>
                ) : loading ? (
                  <LoadingSkeleton rows={3} />
                ) : (
                  <div className="taktik-surface rounded-2xl p-5">
                    <h3 className="font-display text-base font-semibold text-white">
                      Canlı Maç İstatistikleri
                    </h3>
                    <p className="mt-2 text-sm text-zinc-400">
                      Topla oynama, şut, korner ve kart istatistikleri maç başladığında veya veri sağlayıcı yayınladığında burada görüntülenecektir.
                    </p>
                  </div>
                )}

                {detail && detail.keyEvents.length > 0 && (
                  <div className="taktik-surface rounded-2xl p-5">
                    <h3 className="font-display text-base font-semibold text-white mb-3">
                      Önemli Olaylar
                    </h3>
                    <div className="space-y-2.5 text-sm">
                      {detail.keyEvents.slice(0, 8).map((ev, idx) => (
                        <div
                          key={idx}
                          className="flex items-start gap-3 border-b border-white/[0.05] pb-2 last:border-0"
                        >
                          <span className="font-mono text-xs font-bold text-emerald-400 w-10 shrink-0">
                            {ev.minute || '-'}
                          </span>
                          <span className="text-zinc-200">{ev.text}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 space-y-5">
                <div className="taktik-surface rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-semibold text-white">Takım Formu</h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('form')}
                      className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
                    >
                      Detay
                    </button>
                  </div>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm text-zinc-200">
                        {match.homeTeam.shortName}
                      </span>
                      <FormDots
                        form={
                          detail?.homeForm?.matches.map((m) => m.result).join('') ||
                          match.homeTeam.form
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm text-zinc-200">
                        {match.awayTeam.shortName}
                      </span>
                      <FormDots
                        form={
                          detail?.awayForm?.matches.map((m) => m.result).join('') ||
                          match.awayTeam.form
                        }
                      />
                    </div>
                    {!detail?.homeForm && !detail?.awayForm && !match.homeTeam.form && (
                      <p className="text-xs text-zinc-500">
                        Detaylı form dizisi bu maç için ESPN yanıtında sağlanmadı.
                      </p>
                    )}
                  </div>
                </div>

                {detail?.officials && detail.officials.length > 0 && (
                  <div className="taktik-surface rounded-2xl p-5">
                    <h3 className="font-display text-sm font-semibold text-white">Hakemler</h3>
                    <p className="mt-1.5 text-sm text-zinc-300">{detail.officials.join(' · ')}</p>
                  </div>
                )}
              </div>
              </div>
            </div>
          )}

          {/* 2. İSTATİSTİKLER */}
          {activeTab === 'stats' && (
            <div>
              {detail && detail.stats.length > 0 ? (
                <div className="taktik-surface rounded-2xl p-5 sm:p-6">
                  <h3 className="font-display text-base font-semibold text-white mb-5">
                    Karşılaştırmalı Maç İstatistikleri
                  </h3>
                  <StatBars stats={detail.stats} />
                </div>
              ) : (
                <EmptyState
                  title="Detaylı maç istatistiği henüz yok"
                  message="Veri sağlayıcı bu karşılaşma için topla oynama, şut, korner ve kart verilerini henüz yayınlamadı. Eksik istatistikler tahmini olarak doldurulmaz."
                />
              )}
            </div>
          )}

          {/* 3. TAKIM FORMU */}
          {activeTab === 'form' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {[
                {label: match.homeTeam.name, form: detail?.homeForm},
                {label: match.awayTeam.name, form: detail?.awayForm},
              ].map((side) => (
                <div key={side.label} className="taktik-surface rounded-2xl p-5 space-y-4">
                  <h3 className="font-display text-base font-semibold text-white">{side.label}</h3>
                  {!side.form ? (
                    <p className="text-sm text-zinc-400">
                      Bu takımın son maç formu ESPN tarafından bu karşılaşma için paylaşılmadı.
                    </p>
                  ) : (
                    <>
                      <div className="grid grid-cols-4 gap-2 text-center text-xs">
                        <div className="rounded-xl border border-white/[0.06] bg-[#080d0a] p-2.5">
                          <div className="text-zinc-400">Seri</div>
                          <div className="mt-0.5 font-semibold text-emerald-400 truncate">
                            {side.form.streakLabel}
                          </div>
                        </div>
                        <div className="rounded-xl border border-white/[0.06] bg-[#080d0a] p-2.5">
                          <div className="text-zinc-400">G / B / M</div>
                          <div className="mt-0.5 font-mono font-bold text-white">
                            {side.form.wins}/{side.form.draws}/{side.form.losses}
                          </div>
                        </div>
                        <div className="rounded-xl border border-white/[0.06] bg-[#080d0a] p-2.5">
                          <div className="text-zinc-400">Atılan Ort</div>
                          <div className="mt-0.5 font-mono font-bold text-emerald-300">
                            {side.form.avgScored}
                          </div>
                        </div>
                        <div className="rounded-xl border border-white/[0.06] bg-[#080d0a] p-2.5">
                          <div className="text-zinc-400">Yenilen Ort</div>
                          <div className="mt-0.5 font-mono font-bold text-red-300">
                            {side.form.avgConceded}
                          </div>
                        </div>
                      </div>

                      <div className="divide-y divide-white/[0.05]">
                        {side.form.matches.map((rm) => (
                          <div
                            key={rm.id}
                            className="flex items-center justify-between py-2.5 text-sm gap-2"
                          >
                            <div className="min-w-0">
                              <div className="truncate text-zinc-200">
                                {rm.isHome ? 'İç' : 'Dep'} · {rm.opponent}
                              </div>
                              <div className="text-[11px] text-zinc-500">{rm.date}</div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-mono tabular-nums text-zinc-100">
                                {rm.scoreText}
                              </span>
                              <span
                                className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold font-mono ${
                                  rm.result === 'G'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : rm.result === 'M'
                                      ? 'bg-red-500/20 text-red-300'
                                      : 'bg-amber-500/20 text-amber-300'
                                }`}
                              >
                                {rm.result}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* 4. İKİLİ REKABET */}
          {activeTab === 'h2h' && (
            <div>
              {!detail?.h2h ? (
                <EmptyState
                  title="İkili rekabet verisi bulunamadı"
                  message="Veri sağlayıcı bu iki takımın geçmiş karşılaşma kayıtlarını döndürmedi."
                />
              ) : (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
                    <div className="taktik-surface rounded-2xl p-4">
                      <div className="text-xs text-zinc-400">{match.homeTeam.shortName}</div>
                      <div className="mt-1 font-mono text-2xl font-bold text-emerald-400">
                        {detail.h2h.homeWins}
                      </div>
                    </div>
                    <div className="taktik-surface rounded-2xl p-4">
                      <div className="text-xs text-zinc-400">Beraberlik</div>
                      <div className="mt-1 font-mono text-2xl font-bold text-amber-300">
                        {detail.h2h.draws}
                      </div>
                    </div>
                    <div className="taktik-surface rounded-2xl p-4">
                      <div className="text-xs text-zinc-400">{match.awayTeam.shortName}</div>
                      <div className="mt-1 font-mono text-2xl font-bold text-sky-400">
                        {detail.h2h.awayWins}
                      </div>
                    </div>
                    <div className="taktik-surface rounded-2xl p-4">
                      <div className="text-xs text-zinc-400">Gol Ort.</div>
                      <div className="mt-1 font-mono text-2xl font-bold text-white">
                        {detail.h2h.avgGoals.toFixed(2)}
                      </div>
                    </div>
                    <div className="taktik-surface rounded-2xl p-4">
                      <div className="text-xs text-zinc-400">KG Var</div>
                      <div className="mt-1 font-mono text-2xl font-bold text-emerald-300">
                        %{detail.h2h.bttsPct}
                      </div>
                    </div>
                  </div>

                  <div className="taktik-surface rounded-2xl divide-y divide-white/[0.06]">
                    {detail.h2h.matches.map((h) => (
                      <div
                        key={h.id}
                        className="flex items-center justify-between gap-3 p-4 text-sm"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-white">
                            {h.homeTeam} - {h.awayTeam}
                          </div>
                          <div className="text-xs text-zinc-500">
                            {h.date} {h.competition ? `· ${h.competition}` : ''}
                          </div>
                        </div>
                        <span className="font-mono tabular-nums text-base font-bold text-emerald-300 shrink-0">
                          {h.homeScore} - {h.awayScore}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 5. KADROLAR */}
          {activeTab === 'lineups' && (
            <div>
              {!detail?.homeLineup && !detail?.awayLineup ? (
                <EmptyState
                  title="Kadrolar henüz açıklanmadı"
                  message="İlk 11 ve yedek oyuncu listeleri resmi kaynakta yayınlandığında burada görüntülenecektir. Eksik kadro verisi tahminle doldurulmaz."
                />
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {[detail?.homeLineup, detail?.awayLineup].map((lu, i) =>
                    lu ? (
                      <div key={lu.teamId || i} className="taktik-surface rounded-2xl p-5 space-y-4">
                        <div className="flex items-center justify-between">
                          <h3 className="font-display text-base font-semibold text-white">
                            {lu.teamName}
                          </h3>
                          {lu.formation && (
                            <span className="font-mono text-xs text-emerald-400">
                              {lu.formation}
                            </span>
                          )}
                        </div>
                        {lu.coach && (
                          <div className="flex items-center gap-2 text-xs text-zinc-400">
                            <User className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Teknik Direktör: {lu.coach}</span>
                          </div>
                        )}
                        <div>
                          <div className="text-xs font-semibold text-emerald-400 mb-2">İlk 11</div>
                          <div className="divide-y divide-white/[0.05]">
                            {lu.starters.map((p) => (
                              <div
                                key={p.id}
                                className="flex items-center justify-between py-2 text-sm gap-2"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="w-6 font-mono text-xs text-zinc-500">
                                    {p.jersey || '-'}
                                  </span>
                                  <span className="truncate text-zinc-100">{p.name}</span>
                                </div>
                                <span className="text-xs font-mono text-zinc-400 shrink-0">
                                  {p.position}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                        {lu.substitutes.length > 0 && (
                          <div>
                            <div className="text-xs font-semibold text-zinc-400 mb-2">Yedekler</div>
                            <div className="divide-y divide-white/[0.05]">
                              {lu.substitutes.map((p) => (
                                <div
                                  key={p.id}
                                  className="flex items-center justify-between py-2 text-sm gap-2"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span className="w-6 font-mono text-xs text-zinc-600">
                                      {p.jersey || '-'}
                                    </span>
                                    <span className="truncate text-zinc-300">{p.name}</span>
                                  </div>
                                  <span className="text-xs font-mono text-zinc-500 shrink-0">
                                    {p.position}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ) : null,
                  )}
                </div>
              )}
            </div>
          )}

          {/* 6. SAKATLIKLAR */}
          {activeTab === 'injuries' && (
            <div>
              {(!detail?.homeInjuries.length && !detail?.awayInjuries.length) ? (
                <EmptyState
                  title="Sakatlık ve ceza kaydı bulunamadı"
                  message="Veri sağlayıcı bu maç için resmi sakatlık veya cezalı listesi paylaşmadı."
                />
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {[
                    {name: match.homeTeam.name, items: detail?.homeInjuries || []},
                    {name: match.awayTeam.name, items: detail?.awayInjuries || []},
                  ].map((team) => (
                    <div key={team.name} className="taktik-surface rounded-2xl p-5 space-y-3">
                      <h3 className="font-display text-base font-semibold text-white">
                        {team.name}
                      </h3>
                      {team.items.length === 0 ? (
                        <p className="text-xs text-zinc-400">Bildirilen eksik oyuncu yok.</p>
                      ) : (
                        <div className="divide-y divide-white/[0.06]">
                          {team.items.map((inj, idx) => (
                            <div key={idx} className="py-3 space-y-1">
                              <div className="flex items-center justify-between gap-2 text-sm">
                                <span className="font-medium text-white">{inj.playerName}</span>
                                <span
                                  className={`text-xs font-semibold ${
                                    inj.impact === 'Yüksek'
                                      ? 'text-red-400'
                                      : inj.impact === 'Orta'
                                        ? 'text-amber-400'
                                        : 'text-zinc-400'
                                  }`}
                                >
                                  Etki: {inj.impact}
                                </span>
                              </div>
                              <div className="text-xs text-zinc-400">
                                {inj.status}
                                {inj.position ? ` · ${inj.position}` : ''}
                                {inj.reason ? ` · ${inj.reason}` : ''}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 7. POISSON TAHMİNLERİ */}
          {activeTab === 'predictions' && (
            <PoissonPanel
              homeName={match.homeTeam.shortName}
              awayName={match.awayTeam.shortName}
              prediction={prediction}
            />
          )}

          {/* 8. ANALİZ RAPORU */}
          {activeTab === 'report' && report && (
            <div className="space-y-4">
              <div className="taktik-surface-accent rounded-2xl p-5 sm:p-6">
                <div className="text-xs text-emerald-400 font-medium">
                  Türkçe İstatistiksel Değerlendirme
                </div>
                <h3 className="mt-1 font-display text-xl font-bold text-white">
                  {report.headline}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-zinc-200">{report.overview}</p>
                <div className="mt-5 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenAssistant(match, prediction, detail)}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 transition"
                  >
                    <Bot className="w-4 h-4" />
                    <span>Asistan ile Derin Analiz</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveAnalysis}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10 transition"
                  >
                    <BookmarkPlus className="w-4 h-4" />
                    <span>{savedFeedback ? 'Rapor Kaydedildi' : 'Raporu Kayıtlarıma Ekle'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="taktik-surface rounded-2xl p-5">
                  <h4 className="font-display text-sm font-semibold text-emerald-400">
                    {match.homeTeam.shortName} Güçlü Yönleri
                  </h4>
                  <ul className="mt-2.5 space-y-1.5 text-sm text-zinc-300">
                    {report.homeStrengths.map((s, i) => (
                      <li key={i}>• {s}</li>
                    ))}
                  </ul>
                </div>
                <div className="taktik-surface rounded-2xl p-5">
                  <h4 className="font-display text-sm font-semibold text-sky-400">
                    {match.awayTeam.shortName} Güçlü Yönleri
                  </h4>
                  <ul className="mt-2.5 space-y-1.5 text-sm text-zinc-300">
                    {report.awayStrengths.map((s, i) => (
                      <li key={i}>• {s}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="taktik-surface rounded-2xl p-5 space-y-4 text-sm text-zinc-300 leading-relaxed">
                <div>
                  <h4 className="font-display font-semibold text-white mb-1">Poisson Yorumu</h4>
                  <p>{report.poissonCommentary}</p>
                </div>
                <div className="border-t border-white/[0.06] pt-3">
                  <h4 className="font-display font-semibold text-white mb-1">Taktiksel Öngörü</h4>
                  <p>{report.tacticalSummary}</p>
                </div>
                <div className="border-t border-white/[0.06] pt-3">
                  <h4 className="font-display font-semibold text-white mb-1">
                    Sakatlık & Kadro Etkisi
                  </h4>
                  <p>{report.injuryCommentary}</p>
                </div>
                <div className="border-t border-white/[0.06] pt-3">
                  <h4 className="font-display font-semibold text-amber-300 mb-1">Risk Faktörleri</h4>
                  <ul className="space-y-1 text-zinc-300">
                    {report.riskFactors.map((r, i) => (
                      <li key={i}>• {r}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <p className="text-xs text-zinc-500">{report.disclaimer}</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function StatBars({stats}: {stats: MatchDetail['stats']}) {
  return (
    <div className="space-y-4">
      {stats.map((row) => {
        const total = row.homeNum + row.awayNum;
        const homePct = total > 0 ? (row.homeNum / total) * 100 : 50;
        return (
          <div key={row.key} className="space-y-1.5">
            <div className="grid grid-cols-[56px_1fr_56px] items-center text-xs sm:text-sm">
              <span className="font-mono tabular-nums font-bold text-white">{row.home}</span>
              <span className="text-center text-zinc-400">{row.label}</span>
              <span className="font-mono tabular-nums font-bold text-white text-right">
                {row.away}
              </span>
            </div>
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-white/[0.08] gap-0.5">
              <div
                className="h-full rounded-l-full bg-emerald-500 transition-all duration-300"
                style={{width: `${homePct}%`}}
              />
              <div
                className="h-full rounded-r-full bg-zinc-500 transition-all duration-300"
                style={{width: `${100 - homePct}%`}}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

import {ArrowLeft, ChevronRight, RefreshCw} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {PoissonPanel} from '../components/PoissonPanel.tsx';
import {TeamLogo} from '../components/VisualPrimitives.tsx';
import {api} from '../services/api.ts';
import {calculatePoissonPrediction} from '../services/poissonEngine.ts';
import type {MatchDetail, MatchSummary} from '../types/match.ts';
import {getLiveDisplayStatus, useLiveNow} from '../utils/liveClock.ts';

export function PoissonPredictionScreen({
  matches,
  selectedMatch,
  onSelectMatch,
  onOpenMatchDetail,
  onBack,
}: {
  matches: MatchSummary[];
  selectedMatch: MatchSummary | null;
  onSelectMatch: (match: MatchSummary) => void;
  onOpenMatchDetail: (match: MatchSummary) => void;
  onBack: () => void;
}) {
  const activeMatch = selectedMatch || matches[0] || null;
  const hasLive = useMemo(() => matches.some((m) => m.status === 'live'), [matches]);
  const nowMs = useLiveNow(hasLive, 5_000);
  const [detail, setDetail] = useState<MatchDetail | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!activeMatch) return;
    let cancelled = false;
    setLoading(true);
    api
      .getMatchDetail(activeMatch.leagueSlug, activeMatch.id)
      .then((res) => {
        if (!cancelled) setDetail(res);
      })
      .catch(() => {
        if (!cancelled) setDetail(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeMatch?.leagueSlug, activeMatch?.id]);

  const prediction = useMemo(() => {
    if (!activeMatch) return null;
    return calculatePoissonPrediction({
      match: detail?.match || activeMatch,
      homeStanding: detail?.homeStanding,
      awayStanding: detail?.awayStanding,
      homeForm: detail?.homeForm,
      awayForm: detail?.awayForm,
      h2h: detail?.h2h,
      homeInjuries: detail?.homeInjuries,
      awayInjuries: detail?.awayInjuries,
      injuryDataChecked: detail !== null,
    });
  }, [activeMatch, detail]);

  return (
    <div className="space-y-5 pb-10">
      {/* Header matching Screen 4 */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.08] bg-[#0e1511] text-zinc-200 hover:border-emerald-500/40 hover:text-white transition"
          aria-label="Geri"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="font-display text-lg sm:text-xl font-bold text-white">Poisson Tahmin</h1>
        <div className="w-10" />
      </div>

      {/* Match Switcher Selector */}
      {matches.length > 0 && activeMatch && (
        <div className="taktik-surface rounded-2xl p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-emerald-400">Analiz Edilen Maç</span>
            <button
              type="button"
              onClick={() => onOpenMatchDetail(activeMatch)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-300 hover:text-emerald-300 transition"
            >
              <span>Maç Detayı</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <select
            value={activeMatch.id}
            onChange={(e) => {
              const found = matches.find((m) => m.id === e.target.value);
              if (found) onSelectMatch(found);
            }}
            className="h-11 w-full rounded-xl border border-emerald-500/25 bg-[#080e0b] px-3 text-sm font-medium text-white focus:border-emerald-400 focus:outline-none"
          >
            {matches.slice(0, 40).map((m) => (
              <option key={m.id} value={m.id}>
                {m.homeTeam.shortName} - {m.awayTeam.shortName} ({m.leagueName} ·{' '}
                {m.status === 'live' ? getLiveDisplayStatus(m, nowMs) : m.statusText})
              </option>
            ))}
          </select>

          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2 min-w-0">
              <TeamLogo src={activeMatch.homeTeam.logo} name={activeMatch.homeTeam.name} size="sm" />
              <span className="truncate text-sm font-semibold text-white">
                {activeMatch.homeTeam.shortName}
              </span>
            </div>
            <span className="font-mono text-xs text-emerald-400 shrink-0 flex items-center gap-1.5">
              {loading && <RefreshCw className="w-3 h-3 animate-spin" />}
              {activeMatch.homeScore !== null && activeMatch.awayScore !== null
                ? `${activeMatch.homeScore} - ${activeMatch.awayScore}`
                : activeMatch.displayTime}
            </span>
            <div className="flex items-center gap-2 min-w-0 justify-end">
              <span className="truncate text-sm font-semibold text-white">
                {activeMatch.awayTeam.shortName}
              </span>
              <TeamLogo src={activeMatch.awayTeam.logo} name={activeMatch.awayTeam.name} size="sm" />
            </div>
          </div>
        </div>
      )}

      {!activeMatch || !prediction ? (
        <div className="taktik-surface rounded-2xl p-8 text-center">
          <p className="text-sm text-zinc-400">
            Poisson olasılıklarını hesaplamak için önce güncel maç verilerinin yüklenmesini bekleyin.
          </p>
        </div>
      ) : (
        <PoissonPanel
          homeName={activeMatch.homeTeam.shortName}
          awayName={activeMatch.awayTeam.shortName}
          prediction={prediction}
        />
      )}
    </div>
  );
}

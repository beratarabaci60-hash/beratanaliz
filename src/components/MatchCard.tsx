import {AlertTriangle, ChevronRight, RefreshCw, Star} from 'lucide-react';
import type {MatchSummary} from '../types/match.ts';
import {getLiveDisplayStatus, useLiveNow} from '../utils/liveClock.ts';
import {TeamLogo} from './VisualPrimitives.tsx';

export function MatchCard({
  match,
  isFavorite,
  onSelect,
  onToggleFavorite,
  variant = 'row',
}: {
  match: MatchSummary;
  isFavorite: boolean;
  onSelect: (match: MatchSummary) => void;
  onToggleFavorite: (matchId: string) => void;
  variant?: 'row' | 'featured';
}) {
  const isLive = match.status === 'live';
  const isFinished = match.status === 'finished';
  const nowMs = useLiveNow(isLive, 5_000);
  const liveLabel = isLive ? getLiveDisplayStatus(match, nowMs) : match.statusText;

  if (variant === 'featured') {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelect(match)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect(match);
          }
        }}
        className="taktik-surface-accent group cursor-pointer rounded-2xl p-4 transition hover:border-emerald-400/50 active:scale-[0.99]"
      >
        <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
          <span className="truncate font-medium text-zinc-300">{match.leagueName}</span>
          <div className="flex items-center gap-2 shrink-0">
            {isLive && (
              <span className="flex items-center gap-1.5 font-mono font-semibold text-emerald-400">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                {liveLabel}
              </span>
            )}
            {!isLive && (
              <span className="font-mono text-zinc-400">
                {isFinished ? 'MS' : match.displayTime}
              </span>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(match.id);
              }}
              aria-label={isFavorite ? 'Favorilerden çıkar' : 'Favorilere ekle'}
              className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/5"
            >
              <Star
                className={`w-4 h-4 ${
                  isFavorite ? 'fill-amber-400 text-amber-400' : 'text-zinc-500 hover:text-zinc-300'
                }`}
              />
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="flex flex-col items-center gap-2 text-center">
            <TeamLogo
              src={match.homeTeam.logo}
              name={match.homeTeam.name}
              color={match.homeTeam.color}
              size="lg"
            />
            <span className="line-clamp-1 text-sm font-semibold text-white">
              {match.homeTeam.shortName}
            </span>
          </div>

          <div className="flex flex-col items-center px-2">
            {match.homeScore !== null && match.awayScore !== null ? (
              <div className="font-mono tabular-nums text-2xl font-bold tracking-wider text-white">
                {match.homeScore} <span className="text-zinc-500">-</span> {match.awayScore}
              </div>
            ) : (
              <div className="font-mono tabular-nums text-lg font-semibold text-emerald-300">
                {match.displayTime}
              </div>
            )}
            <span className="mt-1 text-[11px] text-zinc-400">
              {isLive ? 'Oynanıyor' : isFinished ? 'Maç Sonucu' : match.displayDate}
            </span>
          </div>

          <div className="flex flex-col items-center gap-2 text-center">
            <TeamLogo
              src={match.awayTeam.logo}
              name={match.awayTeam.name}
              color={match.awayTeam.color}
              size="lg"
            />
            <span className="line-clamp-1 text-sm font-semibold text-white">
              {match.awayTeam.shortName}
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(match)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(match);
        }
      }}
      className="group flex min-h-[68px] cursor-pointer items-center justify-between gap-3 rounded-2xl border border-white/[0.06] bg-[#0d1410] px-3.5 py-3 transition hover:border-emerald-500/30 hover:bg-[#121c17] active:scale-[0.99]"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {/* Time / Status column */}
        <div className="flex w-12 shrink-0 flex-col items-center justify-center text-center">
          {isLive ? (
            <>
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse mb-1" />
              <span className="font-mono tabular-nums text-[11px] font-bold text-emerald-400">
                {liveLabel}
              </span>
            </>
          ) : isFinished ? (
            <span className="font-mono text-[11px] font-semibold text-zinc-400">MS</span>
          ) : match.status === 'postponed' ? (
            <span className="font-mono text-[11px] font-semibold text-amber-400">ERT</span>
          ) : (
            <span className="font-mono tabular-nums text-xs font-semibold text-zinc-200">
              {match.displayTime}
            </span>
          )}
        </div>

        {/* Teams */}
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <TeamLogo
                src={match.homeTeam.logo}
                name={match.homeTeam.name}
                color={match.homeTeam.color}
                size="xs"
              />
              <span className="truncate text-sm font-medium text-zinc-100">
                {match.homeTeam.shortName}
              </span>
            </div>
            {match.homeScore !== null && (
              <span
                className={`font-mono tabular-nums text-sm font-bold ${
                  isLive ? 'text-emerald-300' : 'text-white'
                }`}
              >
                {match.homeScore}
              </span>
            )}
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <TeamLogo
                src={match.awayTeam.logo}
                name={match.awayTeam.name}
                color={match.awayTeam.color}
                size="xs"
              />
              <span className="truncate text-sm font-medium text-zinc-100">
                {match.awayTeam.shortName}
              </span>
            </div>
            {match.awayScore !== null && (
              <span
                className={`font-mono tabular-nums text-sm font-bold ${
                  isLive ? 'text-emerald-300' : 'text-white'
                }`}
              >
                {match.awayScore}
              </span>
            )}
          </div>
          <p className="truncate text-[11px] text-zinc-500">
            {match.leagueName}
            {match.venue ? ` · ${match.venue}` : ''}
          </p>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(match.id);
          }}
          aria-label={isFavorite ? 'Favorilerden çıkar' : 'Favorilere ekle'}
          className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-500 hover:bg-white/5 hover:text-amber-300 transition"
        >
          <Star className={`w-4 h-4 ${isFavorite ? 'fill-amber-400 text-amber-400' : ''}`} />
        </button>
        <ChevronRight className="w-4 h-4 text-zinc-600 transition group-hover:translate-x-0.5 group-hover:text-emerald-400" />
      </div>
    </div>
  );
}

export function LoadingSkeleton({rows = 5}: {rows?: number}) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Veriler yükleniyor">
      {Array.from({length: rows}).map((_, idx) => (
        <div
          key={idx}
          className="h-[74px] animate-pulse rounded-2xl border border-white/[0.04] bg-[#0e1511]"
        />
      ))}
    </div>
  );
}

export function ErrorState({
  title = 'Veri alınamadı',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="rounded-2xl border border-red-500/25 bg-red-950/20 p-6 text-center">
      <AlertTriangle className="mx-auto h-8 w-8 text-red-400" />
      <h3 className="mt-3 font-display text-base font-semibold text-white">{title}</h3>
      <p className="mt-1.5 text-sm text-zinc-300">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 transition"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Tekrar Dene
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  message,
  actionLabel,
  onAction,
}: {
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="rounded-2xl border border-white/[0.07] bg-[#0c120f] p-8 text-center">
      <h3 className="font-display text-base font-semibold text-zinc-100">{title}</h3>
      <p className="mx-auto mt-1.5 max-w-md text-sm text-zinc-400">{message}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 transition"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

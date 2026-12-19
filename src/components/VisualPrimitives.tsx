import {useState} from 'react';
import {Shield} from 'lucide-react';
import type {LeagueInfo} from '../types/match.ts';

export function TeamLogo({
  src,
  name,
  color,
  size = 'md',
}: {
  src?: string;
  name: string;
  color?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
}) {
  const [failed, setFailed] = useState(false);
  const sizeClass =
    size === 'xs'
      ? 'w-5 h-5 text-[9px]'
      : size === 'sm'
        ? 'w-7 h-7 text-[10px]'
        : size === 'lg'
          ? 'w-12 h-12 text-xs'
          : size === 'xl'
            ? 'w-16 h-16 text-sm'
            : 'w-9 h-9 text-[11px]';

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${sizeClass} object-contain shrink-0 select-none`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-full flex items-center justify-center shrink-0 font-display font-bold text-white border border-white/10`}
      style={{backgroundColor: color || '#18261f'}}
      aria-label={name}
    >
      {initials || <Shield className="w-4 h-4 text-emerald-400" />}
    </div>
  );
}

export function LeagueBadgeIcon({league, size = 'md'}: {league: LeagueInfo; size?: 'sm' | 'md'}) {
  const cls = size === 'sm' ? 'w-7 h-7 text-[10px]' : 'w-10 h-10 text-xs';
  return (
    <div
      className={`${cls} rounded-xl flex items-center justify-center shrink-0 font-mono font-bold text-white border border-white/10`}
      style={{
        background: `linear-gradient(145deg, ${league.accentColor}38 0%, #0f1713 100%)`,
        borderColor: `${league.accentColor}45`,
      }}
      aria-hidden="true"
    >
      {league.flagCode}
    </div>
  );
}

export function RingGauge({
  value,
  label,
  color = '#22c55e',
  size = 104,
}: {
  value: number;
  label: string;
  color?: string;
  size?: number;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  const stroke = 7;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped / 100);

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative flex items-center justify-center" style={{width: size, height: size}}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="rgba(255,255,255,0.09)"
            strokeWidth={stroke}
            fill="none"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            style={{transition: 'stroke-dashoffset 450ms cubic-bezier(0.16, 1, 0.3, 1)'}}
          />
        </svg>
        <span className="absolute font-mono tabular-nums text-lg font-bold text-white">
          %{clamped.toFixed(1)}
        </span>
      </div>
      <span className="text-xs font-medium text-zinc-300">{label}</span>
    </div>
  );
}

export function FormDots({form}: {form?: string}) {
  if (!form) return null;
  const chars = form
    .toUpperCase()
    .replace(/[^WDLGBM]/g, '')
    .slice(-5)
    .split('');
  if (chars.length === 0) return null;
  return (
    <div className="flex items-center gap-1.5">
      {chars.map((ch, idx) => {
        const mapped = ch === 'W' ? 'G' : ch === 'D' ? 'B' : ch === 'L' ? 'M' : ch;
        const style =
          mapped === 'G'
            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
            : mapped === 'M'
              ? 'bg-red-500/20 text-red-300 border-red-500/40'
              : 'bg-amber-500/20 text-amber-300 border-amber-500/40';
        return (
          <span
            key={idx}
            className={`inline-flex h-6 w-6 items-center justify-center rounded-full border text-[11px] font-bold font-mono ${style}`}
          >
            {mapped}
          </span>
        );
      })}
    </div>
  );
}

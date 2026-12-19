import {useEffect, useState} from 'react';
import type {MatchSummary} from '../types/match.ts';

/**
 * Lightweight hook that returns current timestamp (ms) while live matches exist.
 */
export function useLiveNow(active: boolean, intervalMs = 5_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [active, intervalMs]);
  return now;
}

/**
 * Computes the accurate real-time display minute/status for a match using
 * ESPN's exact reported elapsed seconds + timestamp captured when fetched.
 * Respects Halftime (İY), stoppage time (45'+, 90'+), and period boundaries.
 */
export function getLiveDisplayStatus(match: MatchSummary, nowMs: number = Date.now()): string {
  if (match.status !== 'live') return match.statusText;

  if (
    match.isHalftime ||
    match.statusText === 'İY' ||
    match.statusText.toUpperCase() === 'HT'
  ) {
    return 'İY';
  }

  // Stoppage time reported directly by ESPN (e.g. "45'+2'", "90'+4'")
  if (match.isStoppage || (match.minute && match.minute.includes('+'))) {
    return match.minute || match.statusText;
  }

  // Exact clock interpolation from ESPN's clockSeconds + capture time
  if (
    typeof match.clockSeconds === 'number' &&
    Number.isFinite(match.clockSeconds) &&
    typeof match.clockCapturedAt === 'number'
  ) {
    const deltaSec = Math.max(0, Math.floor((nowMs - match.clockCapturedAt) / 1000));
    const totalSec = match.clockSeconds + deltaSec;
    const mins = Math.floor(totalSec / 60);
    const period = match.clockPeriod ?? (match.clockSeconds >= 2700 ? 2 : 1);

    if (period === 1) {
      if (mins >= 45 && totalSec > 2700) {
        return `45'+`;
      }
      return `${Math.max(1, mins)}'`;
    }
    if (period === 2) {
      if (mins >= 90 && totalSec > 5400) {
        return `90'+`;
      }
      return `${Math.max(46, mins)}'`;
    }
    // Extra time periods (3 = 1st ET 90-105, 4 = 2nd ET 105-120)
    if (period === 3 && mins > 105) return `105'+`;
    if (period === 4 && mins > 120) return `120'+`;
    return `${Math.max(1, mins)}'`;
  }

  // Fallback: interpolate from parsed minute string if clockSeconds was omitted
  if (match.minute && typeof match.clockCapturedAt === 'number') {
    const parsed = parseInt(match.minute, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      const addedMins = Math.max(0, Math.floor((nowMs - match.clockCapturedAt) / 60_000));
      const est = parsed + addedMins;
      if (parsed <= 45 && est > 45) return `45'+`;
      if (parsed <= 90 && est > 90) return `90'+`;
      return `${est}'`;
    }
  }

  return match.statusText;
}

/**
 * Formats exact MM:SS live clock for Match Detail header when clockSeconds is available.
 */
export function getLiveClockMmSs(match: MatchSummary, nowMs: number = Date.now()): string | null {
  if (match.status !== 'live' || match.isHalftime || match.isStoppage) return null;
  if (
    typeof match.clockSeconds !== 'number' ||
    !Number.isFinite(match.clockSeconds) ||
    typeof match.clockCapturedAt !== 'number'
  ) {
    return null;
  }
  const deltaSec = Math.max(0, Math.floor((nowMs - match.clockCapturedAt) / 1000));
  const totalSec = match.clockSeconds + deltaSec;
  const period = match.clockPeriod ?? (match.clockSeconds >= 2700 ? 2 : 1);
  if ((period === 1 && totalSec > 2700) || (period === 2 && totalSec > 5400)) {
    return null;
  }
  const mm = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const ss = String(totalSec % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

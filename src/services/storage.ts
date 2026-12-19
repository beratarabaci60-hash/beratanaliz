import type {
  AppPreferences,
  SavedAnalysisRecord,
  SavedCouponRecord,
} from '../types/match.ts';

const KEYS = {
  favTeams: 'taktikanaliz_fav_teams_v1',
  favLeagues: 'taktikanaliz_fav_leagues_v1',
  favMatches: 'taktikanaliz_fav_matches_v1',
  savedAnalyses: 'taktikanaliz_saved_analyses_v1',
  savedCoupons: 'taktikanaliz_saved_coupons_v1',
  preferences: 'taktikanaliz_preferences_v1',
};

export interface FavoriteTeam {
  id: string;
  name: string;
  logo?: string;
  leagueSlug: string;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export const storage = {
  getFavoriteTeams: (): FavoriteTeam[] => readJson<FavoriteTeam[]>(KEYS.favTeams, []),
  saveFavoriteTeams: (items: FavoriteTeam[]) => writeJson(KEYS.favTeams, items),

  getFavoriteLeagues: (): string[] => readJson<string[]>(KEYS.favLeagues, ['tur.1', 'uefa.champions', 'eng.1']),
  saveFavoriteLeagues: (items: string[]) => writeJson(KEYS.favLeagues, items),

  getFavoriteMatches: (): string[] => readJson<string[]>(KEYS.favMatches, []),
  saveFavoriteMatches: (items: string[]) => writeJson(KEYS.favMatches, items),

  getSavedAnalyses: (): SavedAnalysisRecord[] => readJson<SavedAnalysisRecord[]>(KEYS.savedAnalyses, []),
  saveSavedAnalyses: (items: SavedAnalysisRecord[]) => writeJson(KEYS.savedAnalyses, items),

  getSavedCoupons: (): SavedCouponRecord[] => readJson<SavedCouponRecord[]>(KEYS.savedCoupons, []),
  saveSavedCoupons: (items: SavedCouponRecord[]) => writeJson(KEYS.savedCoupons, items),

  getPreferences: (): AppPreferences => {
    const defaultMode: AppPreferences['viewMode'] =
      typeof window !== 'undefined' && window.innerWidth < 1024 ? 'mobile' : 'desktop';
    const saved = readJson<Partial<AppPreferences>>(KEYS.preferences, {});
    return {
      autoRefreshLive: saved.autoRefreshLive ?? true,
      refreshIntervalSec: saved.refreshIntervalSec ?? 60,
      showOnlyImportantOnHome: saved.showOnlyImportantOnHome ?? false,
      viewMode: saved.viewMode === 'mobile' || saved.viewMode === 'desktop' ? saved.viewMode : defaultMode,
      liveNotifications: saved.liveNotifications ?? true,
      soundAlerts: saved.soundAlerts ?? true,
      notifyOnlyFavorites: saved.notifyOnlyFavorites ?? false,
    };
  },
  savePreferences: (prefs: AppPreferences) => writeJson(KEYS.preferences, prefs),
};

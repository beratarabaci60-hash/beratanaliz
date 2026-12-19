import {
  BellRing,
  Bookmark,
  Bot,
  CalendarDays,
  Layers,
  Monitor,
  Radio,
  Settings,
  Smartphone,
  Trophy,
  X,
} from 'lucide-react';
import {useCallback, useEffect, useRef, useState} from 'react';
import {OfflineBanner} from './components/PWAControls.tsx';
import {AssistantScreen} from './screens/AssistantScreen.tsx';
import {LeaguesScreen} from './screens/LeaguesScreen.tsx';
import {LiveHomeScreen} from './screens/LiveHomeScreen.tsx';
import {MatchDetailScreen} from './screens/MatchDetailScreen.tsx';
import {MatchesScreen} from './screens/MatchesScreen.tsx';
import {PoissonPredictionScreen} from './screens/PoissonPredictionScreen.tsx';
import {SavedScreen} from './screens/SavedScreen.tsx';
import {SettingsScreen} from './screens/SettingsScreen.tsx';
import {TotoScreen} from './screens/TotoScreen.tsx';
import {api, formatDateParam} from './services/api.ts';
import {
  type LiveAlertEvent,
  playAlertChime,
  sendBrowserNotification,
} from './services/notifications.ts';
import {type FavoriteTeam, storage} from './services/storage.ts';
import {getLiveDisplayStatus} from './utils/liveClock.ts';
import type {
  AppPreferences,
  MainTab,
  MatchDetail,
  MatchSummary,
  PoissonPrediction,
  SavedAnalysisRecord,
  SavedCouponRecord,
  ViewMode,
} from './types/match.ts';

const NAV_ITEMS: {key: MainTab; label: string; icon: typeof Radio}[] = [
  {key: 'live', label: 'Canlı', icon: Radio},
  {key: 'leagues', label: 'Ligler', icon: Trophy},
  {key: 'matches', label: 'Maçlar', icon: CalendarDays},
  {key: 'toto', label: 'Toto', icon: Layers},
  {key: 'saved', label: 'Kayıtlar', icon: Bookmark},
];

export default function App() {
  const [activeTab, setActiveTab] = useState<MainTab>('live');
  const [previousTab, setPreviousTab] = useState<MainTab>('live');
  const [selectedMatch, setSelectedMatch] = useState<MatchSummary | null>(null);

  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [aiEnabled, setAiEnabled] = useState(false);

  // Assistant context
  const [assistantMatch, setAssistantMatch] = useState<MatchSummary | null>(null);
  const [assistantPrediction, setAssistantPrediction] = useState<PoissonPrediction | null>(null);
  const [assistantDetail, setAssistantDetail] = useState<MatchDetail | null>(null);

  // Persistent state
  const [favoriteTeams, setFavoriteTeams] = useState<FavoriteTeam[]>(() =>
    storage.getFavoriteTeams(),
  );
  const [favoriteLeagues, setFavoriteLeagues] = useState<string[]>(() =>
    storage.getFavoriteLeagues(),
  );
  const [favoriteMatchIds, setFavoriteMatchIds] = useState<string[]>(() =>
    storage.getFavoriteMatches(),
  );
  const [savedAnalyses, setSavedAnalyses] = useState<SavedAnalysisRecord[]>(() =>
    storage.getSavedAnalyses(),
  );
  const [savedCoupons, setSavedCoupons] = useState<SavedCouponRecord[]>(() =>
    storage.getSavedCoupons(),
  );
  const [preferences, setPreferences] = useState<AppPreferences>(() =>
    storage.getPreferences(),
  );

  // Live goal / penalty / red-card notifications
  const [activeToast, setActiveToast] = useState<LiveAlertEvent | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const prevScoresRef = useRef<Map<string, {home: number; away: number; status: string}>>(new Map());
  const seenEventKeysRef = useRef<Set<string>>(new Set());
  const seededEventMatchesRef = useRef<Set<string>>(new Set());
  const snapshotDateRef = useRef<string>('');
  const lastEventPollRef = useRef<number>(0);
  const prefsRef = useRef(preferences);
  const favMatchIdsRef = useRef(favoriteMatchIds);
  const matchesRef = useRef(matches);

  useEffect(() => {
    prefsRef.current = preferences;
  }, [preferences]);
  useEffect(() => {
    favMatchIdsRef.current = favoriteMatchIds;
  }, [favoriteMatchIds]);
  useEffect(() => {
    matchesRef.current = matches;
  }, [matches]);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setActiveToast(null);
  }, []);

  const emitAlert = useCallback((event: LiveAlertEvent) => {
    setActiveToast(event);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setActiveToast(null);
      toastTimerRef.current = null;
    }, 7000);
    if (prefsRef.current.soundAlerts) {
      playAlertChime(event.kind);
    }
    sendBrowserNotification(event);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Health check for AI status
  useEffect(() => {
    api
      .getHealth()
      .then((res) => setAiEnabled(res.aiEnabled))
      .catch(() => setAiEnabled(false));
  }, []);

  const inspectLiveEvents = useCallback(
    async (liveList: MatchSummary[]) => {
      const prefs = prefsRef.current;
      if (!prefs.liveNotifications || liveList.length === 0) return;
      const favSet = new Set(favMatchIdsRef.current);
      const candidates = liveList
        .filter((m) => !prefs.notifyOnlyFavorites || favSet.has(m.id))
        .sort((a, b) => Number(favSet.has(b.id)) - Number(favSet.has(a.id)))
        .slice(0, 5);

      for (const m of candidates) {
        try {
          const detail = await api.getMatchDetail(m.leagueSlug, m.id);
          const alreadySeeded = seededEventMatchesRef.current.has(m.id);
          for (const ev of detail.keyEvents || []) {
            const key = `${m.id}|${ev.minute}|${ev.type}|${ev.text}`;
            if (seenEventKeysRef.current.has(key)) continue;
            seenEventKeysRef.current.add(key);
            if (!alreadySeeded) continue;

            const hay = `${ev.type} ${ev.text}`.toLocaleLowerCase('tr');
            const isPenalty = hay.includes('penalt') || hay.includes('pen.');
            const isRedCard =
              hay.includes('red card') ||
              hay.includes('kırmızı') ||
              hay.includes('ihraç') ||
              hay.includes('second yellow');

            if (isPenalty) {
              emitAlert({
                id: key,
                title: `PENALTI! ${m.homeTeam.shortName} - ${m.awayTeam.shortName}`,
                body: `${ev.minute || m.minute || ''} ${ev.text}`.trim(),
                kind: 'penalty',
                matchId: m.id,
                leagueSlug: m.leagueSlug,
                timestamp: new Date().toISOString(),
              });
            } else if (isRedCard) {
              emitAlert({
                id: key,
                title: `KIRMIZI KART! ${m.homeTeam.shortName} - ${m.awayTeam.shortName}`,
                body: `${ev.minute || m.minute || ''} ${ev.text}`.trim(),
                kind: 'redcard',
                matchId: m.id,
                leagueSlug: m.leagueSlug,
                timestamp: new Date().toISOString(),
              });
            }
          }
          seededEventMatchesRef.current.add(m.id);
        } catch {
          // Skip transient detail errors during background event polling
        }
      }
    },
    [emitAlert],
  );

  const fetchMatches = useCallback(
    async (date: Date, silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      const dateKey = formatDateParam(date);
      try {
        const res = await api.getScoreboard(dateKey, 'all');
        const nextMatches = res.matches;

        // Compare scores against previous snapshot for the same date
        if (snapshotDateRef.current !== dateKey) {
          snapshotDateRef.current = dateKey;
          prevScoresRef.current = new Map();
          seenEventKeysRef.current = new Set();
          seededEventMatchesRef.current = new Set();
        } else if (prefsRef.current.liveNotifications) {
          const favSet = new Set(favMatchIdsRef.current);
          for (const m of nextMatches) {
            const prev = prevScoresRef.current.get(m.id);
            const h = m.homeScore ?? 0;
            const a = m.awayScore ?? 0;
            if (!prev) continue;
            if (prefsRef.current.notifyOnlyFavorites && !favSet.has(m.id)) continue;

            if ((h > prev.home || a > prev.away) && (m.status === 'live' || prev.status === 'live')) {
              const scorer = h > prev.home ? m.homeTeam.shortName : m.awayTeam.shortName;
              emitAlert({
                id: `goal-${m.id}-${h}-${a}`,
                title: `GOL! ${scorer}`,
                body: `${m.homeTeam.shortName} ${h} - ${a} ${m.awayTeam.shortName} (${getLiveDisplayStatus(m)})`,
                kind: 'goal',
                matchId: m.id,
                leagueSlug: m.leagueSlug,
                timestamp: new Date().toISOString(),
              });
            }
          }
        }

        // Update snapshot map
        const nextMap = new Map<string, {home: number; away: number; status: string}>();
        for (const m of nextMatches) {
          nextMap.set(m.id, {
            home: m.homeScore ?? 0,
            away: m.awayScore ?? 0,
            status: m.status,
          });
        }
        prevScoresRef.current = nextMap;

        setMatches(nextMatches);
        setLastUpdated(new Date(res.fetchedAt));

        // Background penalty & red-card detection on live matches (throttled ~45s)
        const liveNow = nextMatches.filter((m) => m.status === 'live');
        if (
          liveNow.length > 0 &&
          prefsRef.current.liveNotifications &&
          Date.now() - lastEventPollRef.current >= 45_000
        ) {
          lastEventPollRef.current = Date.now();
          inspectLiveEvents(liveNow);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Canlı maç verileri alınırken bir hata oluştu.',
        );
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [emitAlert, inspectLiveEvents],
  );

  useEffect(() => {
    fetchMatches(selectedDate, false);
  }, [selectedDate, fetchMatches]);

  // 15-second auto refresh when live matches exist so minutes and scores stay real-time
  useEffect(() => {
    if (!preferences.autoRefreshLive) return;
    const hasLive = matches.some((m) => m.status === 'live');
    if (!hasLive) return;
    const timer = window.setInterval(() => {
      fetchMatches(selectedDate, true);
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [matches, preferences.autoRefreshLive, selectedDate, fetchMatches]);

  const navigate = (tab: MainTab) => {
    if (tab !== activeTab) setPreviousTab(activeTab);
    setSelectedMatch(null);
    setActiveTab(tab);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const openMatch = (match: MatchSummary) => {
    setSelectedMatch(match);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const toggleFavoriteMatch = (id: string) => {
    setFavoriteMatchIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      storage.saveFavoriteMatches(next);
      return next;
    });
  };

  const toggleFavoriteLeague = (slug: string) => {
    setFavoriteLeagues((prev) => {
      const next = prev.includes(slug) ? prev.filter((x) => x !== slug) : [...prev, slug];
      storage.saveFavoriteLeagues(next);
      return next;
    });
  };

  const toggleFavoriteTeam = (team: FavoriteTeam) => {
    setFavoriteTeams((prev) => {
      const exists = prev.some((t) => t.id === team.id);
      const next = exists ? prev.filter((t) => t.id !== team.id) : [...prev, team];
      storage.saveFavoriteTeams(next);
      return next;
    });
  };

  const saveAnalysis = (record: SavedAnalysisRecord) => {
    setSavedAnalyses((prev) => {
      const next = [record, ...prev];
      storage.saveSavedAnalyses(next);
      return next;
    });
  };

  const deleteAnalysis = (id: string) => {
    setSavedAnalyses((prev) => {
      const next = prev.filter((a) => a.id !== id);
      storage.saveSavedAnalyses(next);
      return next;
    });
  };

  const saveCoupon = (coupon: SavedCouponRecord) => {
    setSavedCoupons((prev) => {
      const next = [coupon, ...prev];
      storage.saveSavedCoupons(next);
      return next;
    });
  };

  const deleteCoupon = (id: string) => {
    setSavedCoupons((prev) => {
      const next = prev.filter((c) => c.id !== id);
      storage.saveSavedCoupons(next);
      return next;
    });
  };

  const updatePreferences = (next: AppPreferences) => {
    setPreferences(next);
    storage.savePreferences(next);
  };

  const setViewMode = (mode: ViewMode) => {
    updatePreferences({...preferences, viewMode: mode});
  };

  const clearAllData = () => {
    setFavoriteTeams([]);
    setFavoriteLeagues([]);
    setFavoriteMatchIds([]);
    setSavedAnalyses([]);
    setSavedCoupons([]);
    storage.saveFavoriteTeams([]);
    storage.saveFavoriteLeagues([]);
    storage.saveFavoriteMatches([]);
    storage.saveSavedAnalyses([]);
    storage.saveSavedCoupons([]);
  };

  const openAssistantWithContext = (
    match: MatchSummary,
    pred: PoissonPrediction,
    detail: MatchDetail | null,
  ) => {
    setAssistantMatch(match);
    setAssistantPrediction(pred);
    setAssistantDetail(detail);
    setSelectedMatch(null);
    setPreviousTab(activeTab);
    setActiveTab('assistant');
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const isPhoneMode = preferences.viewMode === 'mobile';
  const isBottomNavTab = !selectedMatch && activeTab !== 'assistant';

  const screenContent = selectedMatch ? (
    <MatchDetailScreen
      initialMatch={selectedMatch}
      isFavorite={favoriteMatchIds.includes(selectedMatch.id)}
      onBack={() => setSelectedMatch(null)}
      onToggleFavorite={toggleFavoriteMatch}
      onSaveAnalysis={saveAnalysis}
      onOpenAssistant={openAssistantWithContext}
    />
  ) : activeTab === 'live' ? (
    <LiveHomeScreen
      matches={matches}
      loading={loading}
      error={error}
      selectedDate={selectedDate}
      lastUpdated={lastUpdated}
      favoriteMatchIds={favoriteMatchIds}
      onSelectDate={setSelectedDate}
      onRefresh={() => fetchMatches(selectedDate, false)}
      onSelectMatch={openMatch}
      onToggleFavoriteMatch={toggleFavoriteMatch}
      onNavigate={navigate}
    />
  ) : activeTab === 'leagues' ? (
    <LeaguesScreen
      favoriteLeagues={favoriteLeagues}
      favoriteMatchIds={favoriteMatchIds}
      onToggleFavoriteLeague={toggleFavoriteLeague}
      onToggleFavoriteMatch={toggleFavoriteMatch}
      onSelectMatch={openMatch}
    />
  ) : activeTab === 'matches' ? (
    <MatchesScreen
      matches={matches}
      loading={loading}
      error={error}
      selectedDate={selectedDate}
      favoriteMatchIds={favoriteMatchIds}
      onSelectDate={setSelectedDate}
      onRefresh={() => fetchMatches(selectedDate, false)}
      onSelectMatch={openMatch}
      onToggleFavoriteMatch={toggleFavoriteMatch}
    />
  ) : activeTab === 'poisson' ? (
    <PoissonPredictionScreen
      matches={matches}
      selectedMatch={assistantMatch || matches[0] || null}
      onSelectMatch={(m) => setAssistantMatch(m)}
      onOpenMatchDetail={openMatch}
      onBack={() => navigate(previousTab === 'poisson' ? 'live' : previousTab)}
    />
  ) : activeTab === 'toto' ? (
    <TotoScreen matches={matches} onSaveCoupon={saveCoupon} onSelectMatch={openMatch} />
  ) : activeTab === 'saved' ? (
    <SavedScreen
      favoriteTeams={favoriteTeams}
      favoriteLeagues={favoriteLeagues}
      favoriteMatchIds={favoriteMatchIds}
      allMatches={matches}
      savedAnalyses={savedAnalyses}
      savedCoupons={savedCoupons}
      onToggleFavoriteTeam={toggleFavoriteTeam}
      onToggleFavoriteLeague={toggleFavoriteLeague}
      onToggleFavoriteMatch={toggleFavoriteMatch}
      onDeleteAnalysis={deleteAnalysis}
      onDeleteCoupon={deleteCoupon}
      onSelectMatch={openMatch}
    />
  ) : activeTab === 'assistant' ? (
    <AssistantScreen
      contextMatch={assistantMatch}
      contextPrediction={assistantPrediction}
      contextDetail={assistantDetail}
      onClearContext={() => {
        setAssistantMatch(null);
        setAssistantPrediction(null);
        setAssistantDetail(null);
      }}
      onBack={() => navigate(previousTab === 'assistant' ? 'live' : previousTab)}
    />
  ) : (
    <SettingsScreen
      preferences={preferences}
      aiEnabled={aiEnabled}
      onUpdatePreferences={updatePreferences}
      onBack={() => navigate(previousTab === 'settings' ? 'live' : previousTab)}
      onClearAllData={clearAllData}
      onTestAlert={emitAlert}
    />
  );

  const ViewModeSwitch = (
    <div
      className="flex items-center gap-0.5 rounded-xl border border-white/[0.1] bg-[#0b110e] p-1"
      role="group"
      aria-label="Görünüm modu"
    >
      <button
        type="button"
        onClick={() => setViewMode('desktop')}
        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition whitespace-nowrap ${
          !isPhoneMode
            ? 'bg-emerald-500 text-zinc-950 font-semibold'
            : 'text-zinc-400 hover:text-white'
        }`}
      >
        <Monitor className="w-3.5 h-3.5" />
        <span>Bilgisayar</span>
      </button>
      <button
        type="button"
        onClick={() => setViewMode('mobile')}
        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition whitespace-nowrap ${
          isPhoneMode
            ? 'bg-emerald-500 text-zinc-950 font-semibold'
            : 'text-zinc-400 hover:text-white'
        }`}
      >
        <Smartphone className="w-3.5 h-3.5" />
        <span>Telefon</span>
      </button>
    </div>
  );

  const LiveToastBanner = activeToast ? (
    <div
      role="status"
      aria-live="assertive"
      className="fixed top-4 left-1/2 -translate-x-1/2 z-[100] w-[calc(100%-24px)] max-w-[400px]"
    >
      <div
        className={`flex items-start gap-3 rounded-2xl border p-3.5 shadow-2xl backdrop-blur-lg ${
          activeToast.kind === 'redcard'
            ? 'border-red-400/50 bg-[#1a0b0b]/95 text-red-100'
            : activeToast.kind === 'penalty'
              ? 'border-amber-400/50 bg-[#181307]/95 text-amber-100'
              : 'border-emerald-400/50 bg-[#08150f]/95 text-emerald-50'
        }`}
      >
        <BellRing
          className={`w-5 h-5 shrink-0 mt-0.5 ${
            activeToast.kind === 'redcard'
              ? 'text-red-400'
              : activeToast.kind === 'penalty'
                ? 'text-amber-400'
                : 'text-emerald-400'
          }`}
        />
        <button
          type="button"
          onClick={() => {
            if (activeToast.matchId) {
              const target = matchesRef.current.find((m) => m.id === activeToast.matchId);
              if (target) openMatch(target);
            }
            dismissToast();
          }}
          className="flex-1 min-w-0 text-left"
        >
          <div className="font-display text-sm font-bold leading-tight">{activeToast.title}</div>
          <div className="mt-0.5 text-xs opacity-85 line-clamp-2">{activeToast.body}</div>
        </button>
        <button
          type="button"
          onClick={dismissToast}
          aria-label="Bildirimi kapat"
          className="p-1 opacity-70 hover:opacity-100"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  ) : null;

  // PHONE VIEW (Simulated iPhone Frame on desktop, seamless full width on real phone screens)
  if (isPhoneMode) {
    return (
      <div className="min-h-dvh taktik-ambient-bg text-zinc-100 flex flex-col items-center lg:py-5 lg:px-4">
        {/* Desktop top switcher strip outside phone frame */}
        <div className="hidden lg:flex w-full max-w-[430px] items-center justify-between mb-3 px-1">
          <span className="text-xs font-medium text-zinc-400">
            Telefon Önizlemesi · <span className="text-emerald-400">TaktikAnaliz</span>
          </span>
          {ViewModeSwitch}
        </div>

        <div className="relative flex w-full max-w-[430px] flex-1 lg:flex-initial lg:h-[852px] flex-col berat-phone-inner-bg lg:rounded-[44px] lg:border-[8px] lg:border-[#1c2620] lg:shadow-[0_24px_80px_-20px_rgba(0,0,0,0.95),0_0_40px_-15px_rgba(16,185,129,0.28)] overflow-hidden">
          {/* iPhone Dynamic Island notch on desktop preview */}
          <div className="hidden lg:flex justify-center pt-2.5 pb-1 bg-[#050706] shrink-0">
            <div className="h-6 w-28 rounded-full bg-black border border-white/[0.06]" />
          </div>

          {/* Mobile App Header */}
          <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#050706]/95 backdrop-blur-md pt-safe shrink-0">
            <div className="flex h-[52px] items-center justify-between px-4">
              <button
                type="button"
                onClick={() => navigate('live')}
                className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight text-white whitespace-nowrap"
              >
                <img
                  src="/pwa-192x192.png"
                  alt="TaktikAnaliz"
                  className="h-7 w-7 rounded-lg ring-1 ring-emerald-500/35"
                />
                <span>
                  Taktik<span className="text-emerald-400">Analiz</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => navigate('settings')}
                aria-label="Profil ve Ayarlar"
                className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-300 hover:bg-white/5 hover:text-white transition"
              >
                <Settings className="w-5 h-5" />
              </button>
            </div>
          </header>

          {/* Scrollable phone body */}
          <main className="phone-preview-body flex-1 overflow-y-auto px-3.5 pt-4 pb-24 no-scrollbar">
            {screenContent}
          </main>

          {/* Floating AI Assistant Robot Button inside phone frame */}
          {isBottomNavTab && activeTab !== 'settings' && (
            <button
              type="button"
              onClick={() => navigate('assistant')}
              aria-label="Analiz Asistanını Aç"
              className="absolute bottom-[78px] right-4 z-40 flex h-12 w-12 items-center justify-center rounded-full border border-emerald-300/50 bg-emerald-500 text-zinc-950 shadow-lg shadow-emerald-500/30 transition active:scale-95"
            >
              <Bot className="w-6 h-6" />
            </button>
          )}

          {/* Fixed Bottom 5-Tab Bar inside phone frame */}
          <nav
            aria-label="Ana navigasyon"
            className="absolute bottom-0 left-0 right-0 z-40 border-t border-white/[0.08] bg-[#060907]/95 backdrop-blur-lg pb-safe"
          >
            <div className="grid grid-cols-5 h-16 items-center">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = !selectedMatch && activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => navigate(item.key)}
                    className={`flex min-h-[44px] flex-col items-center justify-center gap-1 transition ${
                      active ? 'text-emerald-400' : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.8} />
                    <span className="text-[10px] font-medium tracking-tight">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        </div>

        {LiveToastBanner}
        <OfflineBanner />
      </div>
    );
  }

  // DESKTOP VIEW (Full expansive widescreen layout)
  return (
    <div className="min-h-dvh taktik-ambient-bg text-zinc-100 flex flex-col">
      {/* Desktop Top Bar — clean 3 zones */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#050706]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1380px] items-center justify-between gap-8 px-6">
          {/* Zone 1: Wordmark */}
          <button
            type="button"
            onClick={() => navigate('live')}
            className="inline-flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            <img
              src="/pwa-192x192.png"
              alt="TaktikAnaliz"
              className="h-8 w-8 rounded-lg ring-1 ring-emerald-500/35"
            />
            <span>
              Taktik<span className="text-emerald-400">Analiz</span>
            </span>
          </button>

          {/* Zone 2: Nav Links */}
          <nav className="flex items-center gap-5 lg:gap-7 text-sm font-medium overflow-x-auto no-scrollbar">
            {NAV_ITEMS.map((item) => {
              const active = !selectedMatch && activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => navigate(item.key)}
                  className={`relative py-2 transition whitespace-nowrap shrink-0 ${
                    active ? 'text-emerald-400' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-emerald-400" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate('assistant')}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 whitespace-nowrap shrink-0"
            >
              <Bot className="w-4 h-4" />
              <span>Asistan</span>
            </button>
          </div>
        </div>
      </header>

      {/* Secondary Workspace Toolbar (View Switcher + Settings) */}
      <div className="border-b border-white/[0.05] bg-[#070b09]/70">
        <div className="mx-auto max-w-[1380px] px-6 py-2 flex items-center justify-between gap-4">
          <div className="text-xs text-zinc-400">
            Görünüm seçimi: <span className="text-zinc-200 font-medium">Bilgisayar</span> veya <span className="text-zinc-200 font-medium">Telefon</span> düzenine tek tıkla geçin
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {ViewModeSwitch}
            <button
              type="button"
              onClick={() => navigate('settings')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#0b110e] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-emerald-500/35 hover:text-white transition whitespace-nowrap"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Ayarlar</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Desktop Content */}
      <main className="mx-auto w-full max-w-[1380px] flex-1 px-6 pt-6 pb-12">
        {screenContent}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-white/[0.06] py-5">
        <div className="mx-auto max-w-[1380px] px-6 flex items-center justify-between text-xs text-zinc-500">
          <span>TaktikAnaliz · İstatistiksel Futbol Analiz Platformu</span>
          <span>Canlı veriler ESPN üzerinden aktarılır · Tahminler kesin sonuç değildir.</span>
        </div>
      </footer>

      {LiveToastBanner}
      <OfflineBanner />
    </div>
  );
}

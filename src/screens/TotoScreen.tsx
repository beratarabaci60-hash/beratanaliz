import {
  BookmarkPlus,
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Compass,
  Database,
  Info,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {EmptyState} from '../components/MatchCard.tsx';
import {TeamLogo} from '../components/VisualPrimitives.tsx';
import {api} from '../services/api.ts';
import {
  buildRealSporTotoSheet,
  buildTotoSummaryText,
  formatTotoPickLabel,
  getCombinedProbability,
  getTurkishDirection,
  type SporTotoRow,
  type TotoMatchContext,
  type TotoOutcome,
} from '../services/totoEngine.ts';
import type {
  MatchSummary,
  RiskLevel,
  SavedCouponRecord,
  StandingEntry,
} from '../types/match.ts';
import {getLiveDisplayStatus, useLiveNow} from '../utils/liveClock.ts';

type TotoTab = 'direction' | 'sheet' | 'summary';
type DirectionFilter = 'all' | 'banko' | 'double' | 'surprise';
const OUTCOMES: TotoOutcome[] = ['1', 'X', '2'];

const CATEGORY_META: Record<
  'banko' | 'double' | 'surprise',
  {label: string; badgeClass: string; borderClass: string}
> = {
  banko: {
    label: 'Öne Çıkan',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    borderClass: 'border-emerald-500/25',
  },
  double: {
    label: 'Çifte Şans',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    borderClass: 'border-amber-500/20',
  },
  surprise: {
    label: 'Dengeli / Sürpriz',
    badgeClass: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
    borderClass: 'border-white/[0.08]',
  },
};

function normalizeTeamKey(value: string): string {
  return value.toLocaleLowerCase('tr').replace(/[^a-zçğıöşü0-9]/g, '');
}

function findStandingForTeam(
  standings: StandingEntry[],
  teamId: string,
  teamName: string,
  shortName: string,
): StandingEntry | null {
  if (!standings.length) return null;
  const byId = standings.find((s) => s.teamId === teamId);
  if (byId) return byId;
  const fullKey = normalizeTeamKey(teamName);
  const shortKey = normalizeTeamKey(shortName);
  return (
    standings.find((s) => {
      const sk = normalizeTeamKey(s.teamName);
      const ssk = normalizeTeamKey(s.shortName);
      return (
        sk === fullKey ||
        ssk === shortKey ||
        (shortKey.length >= 4 && (sk.includes(shortKey) || shortKey.includes(ssk)))
      );
    }) || null
  );
}

export function TotoScreen({
  matches,
  onSaveCoupon,
  onSelectMatch,
}: {
  matches: MatchSummary[];
  onSaveCoupon: (coupon: SavedCouponRecord) => void;
  onSelectMatch?: (match: MatchSummary) => void;
}) {
  const [tab, setTab] = useState<TotoTab>('direction');
  const [riskLevel, setRiskLevel] = useState<RiskLevel>('Dengeli');
  const hasLiveMatches = useMemo(() => matches.some((m) => m.status === 'live'), [matches]);
  const nowMs = useLiveNow(hasLiveMatches, 5_000);
  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [couponName, setCouponName] = useState('');
  const [savedOk, setSavedOk] = useState(false);
  const [expandedEvidenceIds, setExpandedEvidenceIds] = useState<Set<string>>(() => new Set());
  const [userOverrides, setUserOverrides] = useState<Map<string, TotoOutcome[]>>(() => new Map());

  // Real ESPN enrichment state (standings + per-match deep detail: last-5 form, H2H, injuries)
  const [contextMap, setContextMap] = useState<Map<string, TotoMatchContext>>(() => new Map());
  const [standingsLoading, setStandingsLoading] = useState(false);
  const [deepRunning, setDeepRunning] = useState(false);
  const [deepProgress, setDeepProgress] = useState({done: 0, total: 0});
  const [singleLoadingIds, setSingleLoadingIds] = useState<Set<string>>(() => new Set());
  const cancelDeepRef = useRef(false);

  // AI Toto Commentary state
  const [aiAnalysis, setAiAnalysis] = useState<string | null>(null);
  const [aiSource, setAiSource] = useState<'gemini' | 'rule-based' | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  // Reset overrides when match set changes substantially
  const matchSignature = useMemo(
    () => matches.map((m) => m.id).sort().join(','),
    [matches],
  );

  useEffect(() => {
    setUserOverrides(new Map());
  }, [matchSignature]);

  // Step 1: Automatically fetch REAL league standings for all unique leagues in the bulletin
  useEffect(() => {
    if (matches.length === 0) {
      setContextMap(new Map());
      return;
    }
    let cancelled = false;
    cancelDeepRef.current = false;

    const uniqueLeagues = [...new Set(matches.map((m) => m.leagueSlug))];
    setStandingsLoading(true);

    Promise.all(
      uniqueLeagues.map(async (slug) => {
        try {
          const res = await api.getStandings(slug);
          return {slug, standings: res.standings || []};
        } catch {
          return {slug, standings: [] as StandingEntry[]};
        }
      }),
    )
      .then((results) => {
        if (cancelled) return;
        const byLeague = new Map<string, StandingEntry[]>();
        for (const r of results) byLeague.set(r.slug, r.standings);

        setContextMap((prev) => {
          const next = new Map(prev);
          for (const m of matches) {
            const existing = next.get(m.id);
            const leagueStandings = byLeague.get(m.leagueSlug) || [];
            next.set(m.id, {
              ...existing,
              homeStanding:
                existing?.homeStanding ??
                findStandingForTeam(
                  leagueStandings,
                  m.homeTeam.id,
                  m.homeTeam.name,
                  m.homeTeam.shortName,
                ),
              awayStanding:
                existing?.awayStanding ??
                findStandingForTeam(
                  leagueStandings,
                  m.awayTeam.id,
                  m.awayTeam.name,
                  m.awayTeam.shortName,
                ),
            });
          }
          return next;
        });
      })
      .finally(() => {
        if (!cancelled) setStandingsLoading(false);
      });

    return () => {
      cancelled = true;
      cancelDeepRef.current = true;
    };
  }, [matches]);

  // Compute full Spor Toto rows with REAL ESPN context + any manual user pick overrides
  const rows = useMemo<SporTotoRow[]>(() => {
    if (matches.length === 0) return [];
    const base = buildRealSporTotoSheet(matches, riskLevel, contextMap);
    if (userOverrides.size === 0) return base;
    return base.map((row) => {
      const override = userOverrides.get(row.match.id);
      if (!override || override.length === 0) return row;
      const dir = getTurkishDirection(row.match, row.prediction, override);
      return {
        ...row,
        picks: override,
        directionTitle: dir.title,
        directionCategory: dir.category,
        rationale: dir.rationale,
      };
    });
  }, [matches, riskLevel, contextMap, userOverrides]);

  // Keep summary text synced with real data unless user triggered a custom Gemini reply
  useEffect(() => {
    if (rows.length === 0) {
      setAiAnalysis(null);
      setAiSource(null);
      return;
    }
    if (aiSource !== 'gemini') {
      setAiAnalysis(buildTotoSummaryText(rows, riskLevel));
      setAiSource('rule-based');
    }
  }, [rows, riskLevel, aiSource]);

  const enrichSingleMatch = useCallback(async (match: MatchSummary) => {
    setSingleLoadingIds((prev) => new Set(prev).add(match.id));
    try {
      const detail = await api.getMatchDetail(match.leagueSlug, match.id);
      setContextMap((prev) => {
        const next = new Map(prev);
        const existing = next.get(match.id);
        next.set(match.id, {
          homeStanding: detail.homeStanding ?? existing?.homeStanding ?? null,
          awayStanding: detail.awayStanding ?? existing?.awayStanding ?? null,
          homeForm: detail.homeForm ?? null,
          awayForm: detail.awayForm ?? null,
          h2h: detail.h2h ?? null,
          homeInjuries: detail.homeInjuries || [],
          awayInjuries: detail.awayInjuries || [],
          injuryDataChecked: true,
          detailLoaded: true,
        });
        return next;
      });
    } catch {
      // Leave existing standings context untouched on transient failure
    } finally {
      setSingleLoadingIds((prev) => {
        const next = new Set(prev);
        next.delete(match.id);
        return next;
      });
    }
  }, []);

  // Run deep ESPN analysis (last-5 form + H2H + injuries) across ALL matches with polite concurrency
  const runDeepAnalysisForAll = useCallback(async () => {
    if (deepRunning || rows.length === 0) return;
    cancelDeepRef.current = false;
    setDeepRunning(true);

    const targets = rows.filter((r) => !contextMap.get(r.match.id)?.detailLoaded).map((r) => r.match);
    const total = rows.length;
    let done = total - targets.length;
    setDeepProgress({done, total});

    const concurrency = 3;
    let cursor = 0;

    async function worker() {
      while (cursor < targets.length && !cancelDeepRef.current) {
        const current = targets[cursor++];
        if (!current) break;
        await enrichSingleMatch(current);
        done += 1;
        setDeepProgress({done, total});
      }
    }

    await Promise.all(Array.from({length: concurrency}, () => worker()));
    setDeepRunning(false);
  }, [deepRunning, rows, contextMap, enrichSingleMatch]);

  const counts = useMemo(() => {
    const deep = rows.filter((r) => r.prediction.sourcesUsed.coveragePct >= 75).length;
    const withStandings = rows.filter((r) => r.prediction.sourcesUsed.standings).length;
    return {
      total: rows.length,
      deep,
      withStandings,
      banko: rows.filter((r) => r.directionCategory === 'banko').length,
      double: rows.filter((r) => r.directionCategory === 'double').length,
      surprise: rows.filter((r) => r.directionCategory === 'surprise').length,
      avgCoverage:
        rows.length > 0
          ? Math.round(
              rows.reduce((sum, r) => sum + r.prediction.sourcesUsed.coveragePct, 0) / rows.length,
            )
          : 0,
      avgProb:
        rows.length > 0
          ? Math.round(
              rows.reduce((sum, r) => sum + getCombinedProbability(r.prediction, r.picks), 0) /
                rows.length,
            )
          : 0,
    };
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('tr');
    return rows.filter((row) => {
      if (directionFilter !== 'all' && row.directionCategory !== directionFilter) return false;
      if (!q) return true;
      const haystack = `${row.match.homeTeam.name} ${row.match.awayTeam.name} ${row.match.leagueName} ${row.directionTitle}`.toLocaleLowerCase(
        'tr',
      );
      return haystack.includes(q);
    });
  }, [rows, directionFilter, searchQuery]);

  const toggleOutcome = (matchId: string, outcome: TotoOutcome) => {
    const row = rows.find((r) => r.match.id === matchId);
    if (!row) return;
    const exists = row.picks.includes(outcome);
    let nextPicks: TotoOutcome[];
    if (exists) {
      nextPicks = row.picks.filter((p) => p !== outcome);
      if (nextPicks.length === 0) nextPicks = [outcome];
    } else {
      nextPicks = [...row.picks, outcome].sort((a, b) => {
        const ord: Record<TotoOutcome, number> = {'1': 0, X: 1, '2': 2};
        return ord[a] - ord[b];
      });
    }
    setUserOverrides((prev) => {
      const next = new Map(prev);
      next.set(matchId, nextPicks);
      return next;
    });
    setSavedOk(false);
  };

  const toggleEvidence = (matchId: string) => {
    setExpandedEvidenceIds((prev) => {
      const next = new Set(prev);
      if (next.has(matchId)) next.delete(matchId);
      else next.add(matchId);
      return next;
    });
  };

  const applyAiSuggestions = () => {
    setUserOverrides(new Map());
    setAiSource('rule-based');
    setSavedOk(false);
  };

  const askAiForSlip = async () => {
    if (rows.length === 0 || aiLoading) return;
    setAiLoading(true);
    try {
      const sample = rows.slice(0, 22);
      const sheetLines = sample
        .map(
          (r, i) =>
            `${i + 1}. ${r.match.homeTeam.shortName}-${r.match.awayTeam.shortName}: ${r.picks.join('')} | ${r.directionTitle} | Veri:%${r.prediction.sourcesUsed.coveragePct} (1:%${r.prediction.homeWinPct} X:%${r.prediction.drawPct} 2:%${r.prediction.awayWinPct}, xG ${r.prediction.homeLambda}-${r.prediction.awayLambda})`,
        )
        .join('\n');

      const extraNote =
        rows.length > sample.length
          ? `\n(Toplam ${rows.length} maç analiz edildi; en öncelikli ${sample.length} maç özetlendi.)`
          : '';

      const question = `Sadece verilen gerçek ESPN ve Poisson sayılarını kullanarak (hiçbir bilgi uydurmadan), bütçe hesabı OLMADAN gerçek Spor Toto (1-X-2) yönlendirmesi yap. Hangi takımlar kazanabilir, hangileri kazanır veya berabere biter, hangileri sınırlı verili/sürprize açık belirt. Strateji: ${riskLevel}.\n\n${sheetLines}${extraNote}`;

      const res = await api.askAssistant({question: question.slice(0, 3850)});
      setAiAnalysis(res.reply);
      setAiSource(res.source);
    } catch {
      setAiAnalysis(buildTotoSummaryText(rows, riskLevel));
      setAiSource('rule-based');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSave = () => {
    if (rows.length === 0) return;
    const record: SavedCouponRecord = {
      id: `toto-${Date.now()}`,
      createdAt: new Date().toISOString(),
      name: couponName.trim() || `Spor Toto Yönlendirme · ${riskLevel} (${rows.length} maç)`,
      riskLevel,
      system: `${rows.length} maç · Ort. Veri %${counts.avgCoverage}`,
      budgetTl: 0,
      avgConfidencePct: counts.avgProb,
      selections: rows.map((r) => ({
        matchId: r.match.id,
        leagueSlug: r.match.leagueSlug,
        matchLabel: `${r.match.homeTeam.shortName} - ${r.match.awayTeam.shortName}`,
        leagueName: r.match.leagueName,
        kickoff: r.match.displayTime,
        pick: formatTotoPickLabel(r.picks),
        probabilityPct: getCombinedProbability(r.prediction, r.picks),
        riskLevel: r.prediction.riskLevel,
        confidencePct: r.prediction.confidencePct,
      })),
      notes: 'Tüm maçlar için gerçek ESPN verilerine dayalı, bütçesiz 1-X-2 yönlendirme listesidir.',
    };
    onSaveCoupon(record);
    setSavedOk(true);
    setTimeout(() => setSavedOk(false), 2500);
  };

  const allDeepDone = rows.length > 0 && counts.deep === rows.length;

  const DataEnrichmentBar = (
    <div className="taktik-surface rounded-2xl p-4 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <Database className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white">
              Gerçek Veri Doğrulama Durumu (ESPN)
            </div>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              {standingsLoading
                ? 'Tüm liglerin güncel puan durumları çekiliyor...'
                : `${counts.withStandings}/${counts.total} maçta puan durumu · ${counts.deep}/${counts.total} maçta derin analiz (form + H2H + sakatlık)`}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={deepRunning ? () => { cancelDeepRef.current = true; } : runDeepAnalysisForAll}
          disabled={rows.length === 0 || (!deepRunning && allDeepDone)}
          className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition whitespace-nowrap shrink-0 disabled:opacity-50 ${
            deepRunning
              ? 'border border-amber-400/50 bg-amber-500/15 text-amber-200'
              : allDeepDone
                ? 'border border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                : 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
          }`}
        >
          {deepRunning ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>
                Durdur ({deepProgress.done}/{deepProgress.total})
              </span>
            </>
          ) : allDeepDone ? (
            <>
              <Check className="w-3.5 h-3.5" />
              <span>Tüm Maçlar Derin Analizli</span>
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              <span>Tüm Maçları Derin Analiz Et</span>
            </>
          )}
        </button>
      </div>

      {deepRunning && deepProgress.total > 0 && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
          <div
            className="h-full bg-emerald-500 transition-all duration-300"
            style={{width: `${Math.round((deepProgress.done / deepProgress.total) * 100)}%`}}
          />
        </div>
      )}
    </div>
  );

  const RiskToolbar = (
    <div className="taktik-surface rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
      <div className="grid grid-cols-3 gap-1.5 w-full sm:w-auto">
        {(['Düşük', 'Dengeli', 'Yüksek'] as RiskLevel[]).map((lvl) => (
          <button
            key={lvl}
            type="button"
            onClick={() => setRiskLevel(lvl)}
            className={`rounded-xl px-3 py-2 text-xs font-semibold transition border whitespace-nowrap ${
              riskLevel === lvl
                ? lvl === 'Düşük'
                  ? 'border-emerald-400 bg-emerald-500 text-zinc-950'
                  : lvl === 'Dengeli'
                    ? 'border-amber-400 bg-amber-400 text-zinc-950'
                    : 'border-red-400 bg-red-500 text-white'
                : 'border-white/10 bg-[#0b120e] text-zinc-300 hover:border-white/25'
            }`}
          >
            {lvl} Risk
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={applyAiSuggestions}
        disabled={matches.length === 0}
        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 transition whitespace-nowrap disabled:opacity-40"
      >
        <RefreshCw className="w-3.5 h-3.5" />
        <span>Otomatik Seçime Dön</span>
      </button>
    </div>
  );

  const AiSidePanel = (
    <div className="space-y-4 lg:sticky lg:top-20">
      <div className="taktik-surface-accent rounded-2xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-xs font-medium text-emerald-400">
              Gerçek Veri · Bütçesiz · Tüm Bülten
            </div>
            <h2 className="font-display text-lg font-bold text-white">Genel Analiz Özeti</h2>
          </div>
          <ShieldCheck className="w-6 h-6 text-emerald-400 shrink-0" />
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-xl border border-white/[0.06] bg-[#080d0a] p-3">
            <div className="text-zinc-400">Toplam Maç</div>
            <div className="mt-0.5 font-mono text-xl font-bold text-white">{counts.total}</div>
          </div>
          <div className="rounded-xl border border-white/[0.06] bg-[#080d0a] p-3">
            <div className="text-zinc-400">Ort. Veri Kapsamı</div>
            <div
              className={`mt-0.5 font-mono text-xl font-bold ${
                counts.avgCoverage >= 70
                  ? 'text-emerald-400'
                  : counts.avgCoverage >= 38
                    ? 'text-amber-300'
                    : 'text-orange-300'
              }`}
            >
              %{counts.avgCoverage}
            </div>
          </div>
          <div className="rounded-xl border border-white/[0.06] bg-[#080d0a] p-3">
            <div className="text-zinc-400">Derin Analizli</div>
            <div className="mt-0.5 font-mono text-base font-bold text-emerald-300">
              {counts.deep} / {counts.total}
            </div>
          </div>
          <div className="rounded-xl border border-white/[0.06] bg-[#080d0a] p-3">
            <div className="text-zinc-400">Onaylı Banko</div>
            <div className="mt-0.5 font-mono text-base font-bold text-zinc-100">{counts.banko}</div>
          </div>
        </div>

        <input
          type="text"
          value={couponName}
          onChange={(e) => setCouponName(e.target.value)}
          placeholder="Liste adı (isteğe bağlı)"
          className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#080d0a] px-3 text-xs text-white placeholder:text-zinc-500 focus:border-emerald-500/40 focus:outline-none"
        />

        <button
          type="button"
          onClick={handleSave}
          disabled={rows.length === 0}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-green-400 px-4 text-sm font-bold text-zinc-950 shadow-[0_0_22px_-6px_rgba(34,197,94,0.65)] transition hover:brightness-110 active:scale-[0.98] disabled:opacity-40"
        >
          {savedOk ? (
            <>
              <Check className="w-4 h-4" />
              <span>Kayıtlarıma Eklendi</span>
            </>
          ) : (
            <>
              <BookmarkPlus className="w-4 h-4" />
              <span>Listeyi Kaydet</span>
            </>
          )}
        </button>
      </div>

      {/* Yapay Zekâ Toto Analizi */}
      <div className="taktik-surface rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bot className="w-5 h-5 text-emerald-400" />
            <h3 className="font-display text-base font-semibold text-white">
              Yapay Zekâ Toto Analizi
            </h3>
          </div>
          {aiSource && (
            <span className="text-[10px] font-medium text-emerald-400">
              {aiSource === 'gemini' ? 'Yapay Zekâ' : 'İstatistiksel Motor'}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={askAiForSlip}
          disabled={rows.length === 0 || aiLoading}
          className="inline-flex w-full h-10 items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 transition disabled:opacity-40"
        >
          {aiLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Tüm maçlar analiz ediliyor...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              <span>Gerçek Verilerle Yorumla</span>
            </>
          )}
        </button>

        {aiAnalysis && (
          <div className="rounded-xl border border-white/[0.06] bg-[#080d0a] p-3.5 text-xs leading-relaxed text-zinc-200 whitespace-pre-wrap">
            {aiAnalysis}
          </div>
        )}
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-white/[0.06] bg-[#0a0f0c] p-3 text-xs text-zinc-400">
        <Info className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
        <span>
          Hiçbir tahmin uydurma değildir: tüm oranlar gerçek ESPN puan durumu, son 5 maç formu, H2H ve sakatlık verileriyle Poisson modelinden hesaplanır. Eksik veri bulunan maçlar açıkça işaretlenir.
        </span>
      </div>
    </div>
  );

  return (
    <div className="space-y-5 pb-10">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
          Spor Toto &amp; Yönlendirme
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Günün <strong className="text-zinc-200">tüm {rows.length} maçı</strong> için gerçek ESPN verilerine dayalı detaylı analiz, veri kaynağı doğrulaması ve <strong className="text-zinc-200">1 · X · 2</strong> yönlendirme.
        </p>
      </div>

      {/* Sub-tabs */}
      <div className="flex items-center gap-1 rounded-xl border border-white/[0.06] bg-[#0b100d] p-1 w-full sm:w-fit overflow-x-auto no-scrollbar">
        {(
          [
            {key: 'direction', label: 'Yönlendirme', icon: Compass},
            {key: 'sheet', label: 'Spor Toto Bülteni', icon: ShieldCheck},
            {key: 'summary', label: 'Özet Liste', icon: BookmarkPlus},
          ] as {key: TotoTab; label: string; icon: typeof Compass}[]
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition whitespace-nowrap ${
                tab === t.key
                  ? 'bg-emerald-500 text-zinc-950 font-semibold'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Dedicated Turkish Directional Guidance with Real Evidence */}
      {tab === 'direction' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-3">
            {DataEnrichmentBar}
            {RiskToolbar}

            {/* Search + Category Filter */}
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Takım veya lig ara..."
                  className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#0a100c] pl-9 pr-3 text-xs text-white placeholder:text-zinc-500 focus:border-emerald-500/40 focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {(
                  [
                    {key: 'all', label: `Tümü (${counts.total})`},
                    {key: 'banko', label: `Banko (${counts.banko})`},
                    {key: 'double', label: `Çifte (${counts.double})`},
                    {key: 'surprise', label: `Sürpriz (${counts.surprise})`},
                  ] as {key: DirectionFilter; label: string}[]
                ).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setDirectionFilter(f.key)}
                    className={`rounded-xl border px-3 py-2 text-[11px] font-medium whitespace-nowrap transition ${
                      directionFilter === f.key
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                        : 'border-white/[0.08] bg-[#0a100c] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredRows.length === 0 ? (
              <EmptyState
                title="Eşleşen maç bulunamadı"
                message={
                  rows.length === 0
                    ? 'Önce güncel karşılaşma verilerinin yüklenmesini bekleyin.'
                    : 'Arama veya filtre ölçütlerini temizleyerek tüm maçları görebilirsiniz.'
                }
              />
            ) : (
              <div className="space-y-3">
                {filteredRows.map((row) => {
                  const meta = CATEGORY_META[row.directionCategory];
                  const combined = getCombinedProbability(row.prediction, row.picks);
                  const src = row.prediction.sourcesUsed;
                  const expanded = expandedEvidenceIds.has(row.match.id);
                  const isSingleLoading = singleLoadingIds.has(row.match.id);

                  return (
                    <div
                      key={row.match.id}
                      className={`taktik-surface rounded-2xl p-4 space-y-2.5 border ${meta.borderClass}`}
                    >
                      {/* Match Header */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <TeamLogo
                            src={row.match.homeTeam.logo}
                            name={row.match.homeTeam.name}
                            size="xs"
                          />
                          <span className="truncate text-sm font-semibold text-white">
                            {row.match.homeTeam.shortName} - {row.match.awayTeam.shortName}
                          </span>
                          <TeamLogo
                            src={row.match.awayTeam.logo}
                            name={row.match.awayTeam.name}
                            size="xs"
                          />
                        </div>
                        <span
                          className={`rounded-lg border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </div>

                      {/* Real Data Source Status Strip */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                        <div className="flex flex-wrap items-center gap-1">
                          {[
                            {label: 'Puan', ok: src.standings},
                            {label: 'Form', ok: src.homeForm && src.awayForm},
                            {label: 'H2H', ok: src.h2h},
                            {label: 'Eksik', ok: src.injuriesChecked},
                          ].map((s) => (
                            <span
                              key={s.label}
                              className={`rounded px-1.5 py-0.5 border ${
                                s.ok
                                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                  : 'border-white/[0.06] bg-white/[0.02] text-zinc-500'
                              }`}
                            >
                              {s.ok ? '✓' : '○'} {s.label}
                            </span>
                          ))}
                        </div>
                        <span
                          className={`font-mono font-semibold ${
                            src.coveragePct >= 75
                              ? 'text-emerald-400'
                              : src.coveragePct >= 38
                                ? 'text-amber-300'
                                : 'text-orange-300'
                          }`}
                        >
                          {src.tierLabel} %{src.coveragePct}
                        </span>
                      </div>

                      {/* Clear Natural Turkish Directional Guidance */}
                      <div className="rounded-xl border border-emerald-500/20 bg-[#07110c] px-3.5 py-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-sm font-bold text-emerald-300">
                            {row.directionTitle}
                          </span>
                          <span className="rounded-md bg-emerald-500 px-2 py-0.5 font-mono text-xs font-bold text-zinc-950 shrink-0">
                            {row.picks.join('')}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-zinc-300 leading-relaxed">{row.rationale}</p>
                      </div>

                      {/* 1-X-2 Probability Strip */}
                      <div className="space-y-1.5">
                        <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                          <div
                            className="bg-emerald-500"
                            style={{width: `${row.prediction.homeWinPct}%`}}
                          />
                          <div
                            className="bg-amber-400"
                            style={{width: `${row.prediction.drawPct}%`}}
                          />
                          <div
                            className="bg-sky-400"
                            style={{width: `${row.prediction.awayWinPct}%`}}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-zinc-400 gap-2">
                          <span className="font-mono">
                            <span className="text-emerald-300">1: %{row.prediction.homeWinPct}</span>
                            {' · '}
                            <span className="text-amber-300">X: %{row.prediction.drawPct}</span>
                            {' · '}
                            <span className="text-sky-300">2: %{row.prediction.awayWinPct}</span>
                          </span>
                          <span className="text-zinc-200 font-mono font-semibold">%{combined}</span>
                        </div>
                      </div>

                      {/* Expandable Real Evidence + Actions */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => toggleEvidence(row.match.id)}
                          className="inline-flex items-center gap-1 text-zinc-300 hover:text-emerald-300 font-medium"
                        >
                          {expanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                          <span>Neden bu tahmin? ({row.prediction.evidenceLines.length} veri)</span>
                        </button>

                        <div className="flex items-center gap-2.5 shrink-0">
                          {!row.detailLoaded && (
                            <button
                              type="button"
                              disabled={isSingleLoading}
                              onClick={() => enrichSingleMatch(row.match)}
                              className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200 font-medium disabled:opacity-50"
                            >
                              {isSingleLoading ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Sparkles className="w-3 h-3" />
                              )}
                              <span>Derin Analiz</span>
                            </button>
                          )}
                          {onSelectMatch && (
                            <button
                              type="button"
                              onClick={() => onSelectMatch(row.match)}
                              className="inline-flex items-center gap-0.5 text-emerald-400 hover:text-emerald-300 font-medium"
                            >
                              <span>Detay</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {expanded && (
                        <ul className="rounded-xl border border-white/[0.06] bg-[#060b08] p-3 space-y-1 text-xs text-zinc-300 leading-relaxed">
                          {row.prediction.evidenceLines.map((line, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <span className="text-emerald-400 mt-0.5">•</span>
                              <span>{line}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      <div className="flex items-center justify-between text-[11px] text-zinc-500">
                        <span className="truncate">{row.match.leagueName}</span>
                        <span className="shrink-0 font-mono">
                          {row.match.status === 'live'
                            ? getLiveDisplayStatus(row.match, nowMs)
                            : row.match.statusText}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-5">{AiSidePanel}</div>
        </div>
      )}

      {/* TAB 2: Authentic Spor Toto 1-X-2 Toggles for ALL matches */}
      {tab === 'sheet' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-3">
            {DataEnrichmentBar}
            {RiskToolbar}

            {rows.length === 0 ? (
              <EmptyState
                title="Bülten için maç bekleniyor"
                message="Önce Canlı veya Maçlar ekranından güncel karşılaşma verilerinin yüklenmesini bekleyin."
              />
            ) : (
              <div className="space-y-2.5">
                {rows.map((row, idx) => {
                  const combinedProb = getCombinedProbability(row.prediction, row.picks);
                  return (
                    <div
                      key={row.match.id}
                      className="taktik-surface rounded-2xl p-3.5 space-y-2.5 hover:border-emerald-500/30 transition"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <span className="font-mono text-[11px] font-bold text-zinc-500 w-6 shrink-0">
                            {idx + 1}.
                          </span>
                          <TeamLogo
                            src={row.match.homeTeam.logo}
                            name={row.match.homeTeam.name}
                            size="xs"
                          />
                          <span className="truncate text-sm font-semibold text-white">
                            {row.match.homeTeam.shortName} - {row.match.awayTeam.shortName}
                          </span>
                          <TeamLogo
                            src={row.match.awayTeam.logo}
                            name={row.match.awayTeam.name}
                            size="xs"
                          />
                        </div>

                        {/* Authentic 1 - X - 2 Buttons */}
                        <div className="flex items-center gap-1 shrink-0">
                          {OUTCOMES.map((out) => {
                            const selected = row.picks.includes(out);
                            const isAiPick = row.aiPicks.includes(out);
                            return (
                              <button
                                key={out}
                                type="button"
                                onClick={() => toggleOutcome(row.match.id, out)}
                                title={
                                  isAiPick ? `Uygulama tahmini: ${out}` : `${out} seçeneğini işaretle`
                                }
                                className={`h-9 w-9 rounded-lg font-mono text-xs font-bold border transition ${
                                  selected
                                    ? 'border-emerald-400 bg-emerald-500 text-zinc-950 shadow-[0_0_12px_-4px_rgba(34,197,94,0.65)]'
                                    : isAiPick
                                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                                      : 'border-white/[0.08] bg-[#080d0a] text-zinc-400 hover:border-white/25 hover:text-white'
                                }`}
                              >
                                {out}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pl-8 text-[11px]">
                        <span className="font-medium text-emerald-300">{row.directionTitle}</span>
                        <span className="font-mono text-zinc-400">
                          1:%{row.prediction.homeWinPct} · X:%{row.prediction.drawPct} · 2:%
                          {row.prediction.awayWinPct}{' '}
                          <span className="text-zinc-200">(%{combinedProb})</span>
                        </span>
                      </div>

                      <div className="pl-8 flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                        <span className="truncate">
                          {row.match.leagueName} · Veri %{row.prediction.sourcesUsed.coveragePct}
                        </span>
                        <span className="shrink-0 font-mono">
                          {row.match.status === 'live'
                            ? getLiveDisplayStatus(row.match, nowMs)
                            : row.match.statusText}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-5">{AiSidePanel}</div>
        </div>
      )}

      {/* TAB 3: Summary List */}
      {tab === 'summary' && (
        <div className="taktik-surface rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-display text-lg font-semibold text-white">
              Tüm Maçların Yönlendirme Özeti ({rows.length} Maç)
            </h3>
            <span className="text-xs text-emerald-400 font-medium">
              Ort. Veri %{counts.avgCoverage} · {riskLevel} Risk
            </span>
          </div>
          {rows.length === 0 ? (
            <p className="text-sm text-zinc-400">Henüz bülten maçı yüklenmedi.</p>
          ) : (
            <div className="divide-y divide-white/[0.06] text-sm">
              {rows.map((r, i) => (
                <div
                  key={r.match.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between py-2.5 gap-2"
                >
                  <div className="min-w-0">
                    <span className="font-mono text-zinc-500 mr-2 text-xs">{i + 1}.</span>
                    <span className="text-white font-medium">
                      {r.match.homeTeam.shortName} - {r.match.awayTeam.shortName}
                    </span>
                    <div className="text-xs text-emerald-300/90 pl-5 sm:pl-6">
                      {r.directionTitle}{' '}
                      <span className="text-zinc-500">
                        (Veri %{r.prediction.sourcesUsed.coveragePct})
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 pl-5 sm:pl-0">
                    <span className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-xs font-bold text-emerald-300">
                      {r.picks.join(' - ')}
                    </span>
                    <span className="font-mono text-xs text-zinc-400 w-12 text-right">
                      %{getCombinedProbability(r.prediction, r.picks)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Flame,
  ShieldCheck,
  Target,
  Users,
} from 'lucide-react';
import type {MatchDetail, MatchSummary, PoissonPrediction} from '../types/match.ts';

export function MatchPredictionDigest({
  match,
  detail,
  prediction,
  loadingDetail,
  onOpenTab,
}: {
  match: MatchSummary;
  detail: MatchDetail | null;
  prediction: PoissonPrediction;
  loadingDetail: boolean;
  onOpenTab: (tab: 'predictions' | 'injuries' | 'lineups' | 'report') => void;
}) {
  const home = match.homeTeam.shortName;
  const away = match.awayTeam.shortName;

  // Favorite determination
  const isBalanced = Math.abs(prediction.homeWinPct - prediction.awayWinPct) < 9;
  const favoriteLabel = isBalanced
    ? 'Dengeli Maç'
    : prediction.homeWinPct > prediction.awayWinPct
      ? `${home} Favori`
      : `${away} Favori`;
  const favoriteProb = isBalanced
    ? Math.max(prediction.homeWinPct, prediction.awayWinPct, prediction.drawPct)
    : Math.max(prediction.homeWinPct, prediction.awayWinPct);
  const favoriteSub = isBalanced
    ? `Çifte şans daha güvenli: ${prediction.doubleChance1X >= prediction.doubleChanceX2 ? `1X (%${prediction.doubleChance1X})` : `X2 (%${prediction.doubleChanceX2})`}`
    : `Beraberlik %${prediction.drawPct} · Çifte şans ${prediction.homeWinPct > prediction.awayWinPct ? `1X (%${prediction.doubleChance1X})` : `X2 (%${prediction.doubleChanceX2})`}`;

  // 2.5 Goals verdict
  const isOver25 = prediction.over25Pct >= 52;
  const overVerdict = isOver25
    ? prediction.over25Pct >= 62
      ? '2.5 Üst Yüksek İhtimal'
      : '2.5 Üst Olabilir'
    : prediction.under25Pct >= 60
      ? '2.5 Alt Yüksek İhtimal'
      : '2.5 Alt Olabilir';
  const overProb = isOver25 ? prediction.over25Pct : prediction.under25Pct;

  // BTTS (Karşılıklı Gol) verdict
  const isBttsYes = prediction.bttsYesPct >= 52;
  const bttsVerdict = isBttsYes
    ? prediction.bttsYesPct >= 62
      ? 'KG Var Güçlü Aday'
      : 'Karşılıklı Gol Olabilir'
    : prediction.bttsNoPct >= 60
      ? 'KG Yok Daha Güçlü'
      : 'Tek Taraflı Skor Olabilir';
  const bttsProb = isBttsYes ? prediction.bttsYesPct : prediction.bttsNoPct;

  // Squad / Missing players status
  const homeInj = detail?.homeInjuries || [];
  const awayInj = detail?.awayInjuries || [];
  const totalInj = homeInj.length + awayInj.length;
  const hasLineups = Boolean(
    (detail?.homeLineup?.starters?.length || 0) > 0 ||
      (detail?.awayLineup?.starters?.length || 0) > 0,
  );

  // Executive natural Turkish verdict sentences
  const sentences: string[] = [];
  if (isBalanced) {
    sentences.push(
      `${home} - ${away} eşleşmesi oldukça dengeli görünüyor (${prediction.homeLambda.toFixed(2)} - ${prediction.awayLambda.toFixed(2)} xG); tekil taraf yerine çifte şans daha kontrollü olabilir.`,
    );
  } else {
    const favName = prediction.homeWinPct > prediction.awayWinPct ? home : away;
    sentences.push(
      `Model verilerine göre ${favName} maçta bir adım önde (%${favoriteProb.toFixed(1)}); beklenen gol değeri ${prediction.homeLambda.toFixed(2)} - ${prediction.awayLambda.toFixed(2)} xG.`,
    );
  }
  sentences.push(
    `Gol tarafında ${isOver25 ? '2.5 Üst' : '2.5 Alt'} (%${overProb.toFixed(1)}) ve ${isBttsYes ? 'Karşılıklı Gol Var' : 'Karşılıklı Gol Yok'} (%${bttsProb.toFixed(1)}) öne çıkıyor.`,
  );
  if (totalInj > 0) {
    sentences.push(
      `Kadroda toplam ${totalInj} sakat/cezalı kaydı var (${home}: ${homeInj.length}, ${away}: ${awayInj.length}) ve bu etki tahmine yansıtıldı.`,
    );
  }

  return (
    <section className="taktik-surface-accent rounded-3xl p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
            <Target className="w-3.5 h-3.5" />
            <span>Maç Önü Detaylı Tahmin Özeti</span>
          </div>
          <h3 className="mt-1 font-display text-lg sm:text-xl font-bold text-white">
            {prediction.recommendedMarket}:{' '}
            <span className="text-emerald-400">{prediction.recommendedPick}</span>
          </h3>
        </div>
        <div className="text-right">
          <div className="text-[11px] text-zinc-400">Model Güveni</div>
          <div className="font-mono tabular-nums text-sm font-bold text-white">
            %{prediction.confidencePct}{' '}
            <span
              className={
                prediction.riskLevel === 'Düşük'
                  ? 'text-emerald-400'
                  : prediction.riskLevel === 'Dengeli'
                    ? 'text-amber-400'
                    : 'text-red-400'
              }
            >
              · {prediction.riskLevel} Risk
            </span>
          </div>
        </div>
      </div>

      {/* 3 Signal Cards: Favori · 2.5 Üst/Alt · KG Var/Yok */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {/* Favorite */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#080f0b]/90 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Favori Tahmini</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="font-display text-base font-bold text-white">{favoriteLabel}</div>
          <div className="font-mono tabular-nums text-lg font-bold text-emerald-400">
            %{favoriteProb.toFixed(1)}
          </div>
          <div className="text-[11px] text-zinc-400 leading-snug">{favoriteSub}</div>
        </div>

        {/* 2.5 Goals */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#080f0b]/90 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Gol Beklentisi (2.5)</span>
            <Flame className={`w-4 h-4 ${isOver25 ? 'text-emerald-400' : 'text-amber-400'}`} />
          </div>
          <div className="font-display text-base font-bold text-white">{overVerdict}</div>
          <div className="flex items-baseline justify-between">
            <span
              className={`font-mono tabular-nums text-lg font-bold ${
                isOver25 ? 'text-emerald-400' : 'text-amber-300'
              }`}
            >
              %{overProb.toFixed(1)}
            </span>
            <span className="font-mono text-[11px] text-zinc-400">
              1.5 Üst %{prediction.over15Pct.toFixed(0)}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className={`h-full rounded-full ${isOver25 ? 'bg-emerald-500' : 'bg-amber-400'}`}
              style={{width: `${Math.min(100, overProb)}%`}}
            />
          </div>
        </div>

        {/* Karşılıklı Gol */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#080f0b]/90 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Karşılıklı Gol (KG)</span>
            <Target className={`w-4 h-4 ${isBttsYes ? 'text-emerald-400' : 'text-sky-400'}`} />
          </div>
          <div className="font-display text-base font-bold text-white">{bttsVerdict}</div>
          <div className="flex items-baseline justify-between">
            <span
              className={`font-mono tabular-nums text-lg font-bold ${
                isBttsYes ? 'text-emerald-400' : 'text-sky-300'
              }`}
            >
              %{bttsProb.toFixed(1)}
            </span>
            <span className="font-mono text-[11px] text-zinc-400">
              Top. {prediction.totalLambda.toFixed(2)} xG
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className={`h-full rounded-full ${isBttsYes ? 'bg-emerald-500' : 'bg-sky-400'}`}
              style={{width: `${Math.min(100, bttsProb)}%`}}
            />
          </div>
        </div>
      </div>

      {/* Top 3 Scores + Natural Verdict */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        <div className="lg:col-span-7 text-sm leading-relaxed text-zinc-200">
          {sentences.join(' ')}
        </div>
        <div className="lg:col-span-5 flex items-center justify-between gap-2">
          {prediction.topScores.slice(0, 3).map((s) => (
            <div
              key={`${s.home}-${s.away}`}
              className="flex-1 rounded-xl border border-emerald-500/20 bg-[#070d0a] py-2.5 px-2 text-center"
            >
              <div className="font-mono tabular-nums text-sm font-bold text-white">
                {s.home} - {s.away}
              </div>
              <div className="font-mono tabular-nums text-[11px] text-emerald-400">
                %{s.probability.toFixed(1)}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Squad / Missing Players Status Strip */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#070d0a]/90 p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <Users className="w-4 h-4 text-emerald-400" />
            <span>Kadro ve Eksik Oyuncu Durumu</span>
          </div>
          <span className="text-[11px] font-medium text-zinc-400">
            {loadingDetail
              ? 'Kontrol ediliyor...'
              : hasLineups
                ? 'Resmi ilk 11 açıklandı'
                : 'Resmi ilk 11 henüz açıklanmadı'}
          </span>
        </div>

        {loadingDetail ? (
          <p className="text-xs text-zinc-400">
            Takımların sakatlık ve kadro bilgileri ESPN üzerinden sorgulanıyor...
          </p>
        ) : totalInj === 0 ? (
          <div className="flex items-start gap-2 text-xs text-zinc-300">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400 mt-0.5" />
            <span>
              Bildirilen sakat veya cezalı oyuncu kaydı bulunmuyor. (Veri sağlayıcı bu maç için eksik listesi paylaşmadı; ekstra ceza puanı uygulanmadı.)
            </span>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-start gap-2 text-xs text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
              <span>
                <strong>{home}:</strong> {homeInj.length} eksik · <strong>{away}:</strong> {awayInj.length} eksik oyuncu tespit edildi.
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-zinc-300">
              {[
                {label: home, list: homeInj},
                {label: away, list: awayInj},
              ].map((side) =>
                side.list.length > 0 ? (
                  <div key={side.label} className="rounded-xl bg-white/[0.03] px-3 py-2">
                    <span className="font-semibold text-zinc-100">{side.label}: </span>
                    <span className="text-zinc-400">
                      {side.list
                        .slice(0, 3)
                        .map((i) => `${i.playerName} (${i.status})`)
                        .join(', ')}
                      {side.list.length > 3 ? ` +${side.list.length - 3}` : ''}
                    </span>
                  </div>
                ) : null,
              )}
            </div>
          </div>
        )}
      </div>

      {/* Real Data Sources & Evidence Transparency */}
      <div className="rounded-2xl border border-emerald-500/20 bg-[#060c09]/90 p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-white">
            Gerçek Veri Kaynakları &amp; Analiz Dayanakları
          </div>
          <span
            className={`text-[11px] font-mono font-bold ${
              prediction.sourcesUsed.coveragePct >= 75
                ? 'text-emerald-400'
                : prediction.sourcesUsed.coveragePct >= 38
                  ? 'text-amber-300'
                  : 'text-orange-300'
            }`}
          >
            {prediction.sourcesUsed.tierLabel} · %{prediction.sourcesUsed.coveragePct}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5 text-[11px]">
          {[
            {label: 'Puan Durumu', ok: prediction.sourcesUsed.standings},
            {label: 'Ev Form (Son 5)', ok: prediction.sourcesUsed.homeForm},
            {label: 'Dep. Form (Son 5)', ok: prediction.sourcesUsed.awayForm},
            {label: 'İkili Rekabet (H2H)', ok: prediction.sourcesUsed.h2h},
            {label: 'Kadro/Sakatlık', ok: prediction.sourcesUsed.injuriesChecked},
          ].map((s) => (
            <span
              key={s.label}
              className={`rounded-md border px-2 py-0.5 font-medium ${
                s.ok
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                  : 'border-white/[0.08] bg-white/[0.02] text-zinc-500'
              }`}
            >
              {s.ok ? '✓' : '○'} {s.label}
            </span>
          ))}
        </div>
        <ul className="space-y-1 text-xs text-zinc-300 leading-relaxed pt-0.5">
          {prediction.evidenceLines.map((line, i) => (
            <li key={i} className="flex items-start gap-2">
              <span className="text-emerald-400 mt-0.5">•</span>
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Quick Action Buttons */}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => onOpenTab('predictions')}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950 transition hover:bg-emerald-400"
        >
          <span>Detaylı Poisson Matrisi</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onOpenTab('injuries')}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-emerald-500/40 hover:text-white transition"
        >
          <span>Eksikler ({totalInj})</span>
        </button>
        <button
          type="button"
          onClick={() => onOpenTab('lineups')}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-emerald-500/40 hover:text-white transition"
        >
          <span>Kadrolar</span>
        </button>
        <button
          type="button"
          onClick={() => onOpenTab('report')}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-emerald-500/40 hover:text-white transition"
        >
          <span>Analiz Raporu</span>
        </button>
      </div>
    </section>
  );
}

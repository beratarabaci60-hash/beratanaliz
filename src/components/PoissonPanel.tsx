import {AlertCircle, Info, ShieldCheck} from 'lucide-react';
import {useState} from 'react';
import {RingGauge} from './VisualPrimitives.tsx';
import type {PoissonPrediction} from '../types/match.ts';

type PoissonSubTab = '1x2' | 'goals' | 'scores';

export function PoissonPanel({
  homeName,
  awayName,
  prediction,
}: {
  homeName: string;
  awayName: string;
  prediction: PoissonPrediction;
}) {
  const [subTab, setSubTab] = useState<PoissonSubTab>('1x2');

  const maxMatrixVal = Math.max(
    1,
    ...prediction.matrix.flatMap((row) => row),
  );

  const xgTotal = Math.max(0.01, prediction.homeLambda + prediction.awayLambda);
  const homeXgShare = (prediction.homeLambda / xgTotal) * 100;

  return (
    <div className="space-y-5">
      {/* Sub-tabs matching Screen 4 */}
      <div className="flex items-center gap-1 rounded-xl border border-white/[0.06] bg-[#0b100d] p-1 w-full sm:w-fit">
        {(
          [
            {key: '1x2', label: '1X2'},
            {key: 'goals', label: 'Gol'},
            {key: 'scores', label: 'Skorlar'},
          ] as {key: PoissonSubTab; label: string}[]
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setSubTab(t.key)}
            className={`flex-1 sm:flex-initial rounded-lg px-5 py-2 text-xs font-medium transition whitespace-nowrap ${
              subTab === t.key
                ? 'bg-emerald-500 text-zinc-950 font-semibold'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1X2 Ring Gauges */}
      {subTab === '1x2' && (
        <div className="space-y-5">
          <div className="taktik-surface rounded-2xl p-5 sm:p-6">
            <div className="grid grid-cols-3 gap-2 sm:gap-6 justify-items-center">
              <RingGauge
                value={prediction.homeWinPct}
                label="Ev Sahibi"
                color="#22c55e"
                size={96}
              />
              <RingGauge
                value={prediction.drawPct}
                label="Beraberlik"
                color="#f59e0b"
                size={96}
              />
              <RingGauge
                value={prediction.awayWinPct}
                label="Deplasman"
                color="#38bdf8"
                size={96}
              />
            </div>
            <div className="mt-5 pt-4 border-t border-white/[0.07] grid grid-cols-3 gap-3 text-center text-xs">
              <div>
                <div className="text-zinc-400">Çifte Şans 1X</div>
                <div className="mt-0.5 font-mono tabular-nums font-bold text-white">
                  %{prediction.doubleChance1X}
                </div>
              </div>
              <div>
                <div className="text-zinc-400">Çifte Şans 12</div>
                <div className="mt-0.5 font-mono tabular-nums font-bold text-white">
                  %{prediction.doubleChance12}
                </div>
              </div>
              <div>
                <div className="text-zinc-400">Çifte Şans X2</div>
                <div className="mt-0.5 font-mono tabular-nums font-bold text-white">
                  %{prediction.doubleChanceX2}
                </div>
              </div>
            </div>
          </div>

          {/* Diğer Tahminler list */}
          <div className="taktik-surface rounded-2xl p-5">
            <h3 className="font-display text-sm font-semibold text-white mb-3">Diğer Tahminler</h3>
            <div className="divide-y divide-white/[0.06] text-sm">
              {[
                {label: '2.5 Üst', val: prediction.over25Pct, hi: prediction.over25Pct >= 55},
                {label: '2.5 Alt', val: prediction.under25Pct, hi: prediction.under25Pct >= 55},
                {label: '1.5 Üst', val: prediction.over15Pct, hi: prediction.over15Pct >= 70},
                {label: '1.5 Alt', val: prediction.under15Pct, hi: false},
                {label: 'KG Var', val: prediction.bttsYesPct, hi: prediction.bttsYesPct >= 55},
                {label: 'KG Yok', val: prediction.bttsNoPct, hi: prediction.bttsNoPct >= 55},
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between py-2.5">
                  <span className="text-zinc-300">{item.label}</span>
                  <span
                    className={`font-mono tabular-nums font-bold ${
                      item.hi ? 'text-emerald-400' : 'text-zinc-100'
                    }`}
                  >
                    %{item.val.toFixed(1)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Gol & İlk Yarı Tab */}
      {subTab === 'goals' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="taktik-surface rounded-2xl p-5 space-y-4">
            <h3 className="font-display text-sm font-semibold text-white">Gol Piyasaları</h3>
            {[
              {label: '1.5 Üst', pct: prediction.over15Pct},
              {label: '2.5 Üst', pct: prediction.over25Pct},
              {label: '3.5 Üst', pct: prediction.over35Pct},
              {label: 'Karşılıklı Gol Var', pct: prediction.bttsYesPct},
              {label: 'Karşılıklı Gol Yok', pct: prediction.bttsNoPct},
            ].map((row) => (
              <div key={row.label} className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-zinc-300">{row.label}</span>
                  <span className="font-mono tabular-nums font-semibold text-emerald-400">
                    %{row.pct.toFixed(1)}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                    style={{width: `${Math.min(100, row.pct)}%`}}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="taktik-surface rounded-2xl p-5 space-y-4">
            <h3 className="font-display text-sm font-semibold text-white">
              İlk Yarı Tahminleri (0.44x Tempo)
            </h3>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-white/[0.06] bg-[#080d0a] p-3">
                <div className="text-[11px] text-zinc-400">İY 1</div>
                <div className="mt-1 font-mono tabular-nums text-lg font-bold text-emerald-400">
                  %{prediction.htHomeWinPct}
                </div>
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-[#080d0a] p-3">
                <div className="text-[11px] text-zinc-400">İY X</div>
                <div className="mt-1 font-mono tabular-nums text-lg font-bold text-amber-300">
                  %{prediction.htDrawPct}
                </div>
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-[#080d0a] p-3">
                <div className="text-[11px] text-zinc-400">İY 2</div>
                <div className="mt-1 font-mono tabular-nums text-lg font-bold text-sky-400">
                  %{prediction.htAwayWinPct}
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#080d0a] p-3.5 text-sm">
              <span className="text-zinc-300">İlk Yarı 0.5 Üst</span>
              <span className="font-mono tabular-nums font-bold text-emerald-400">
                %{prediction.htOver05Pct}
              </span>
            </div>
            <div className="text-xs text-zinc-400 leading-relaxed">
              Model Parametreleri: Baz gol ortalaması{' '}
              <span className="font-mono text-zinc-200">{prediction.factors.baseGoalAvg}</span> · İç
              saha <span className="font-mono text-zinc-200">×{prediction.factors.homeMultiplier}</span>{' '}
              · Deplasman{' '}
              <span className="font-mono text-zinc-200">×{prediction.factors.awayMultiplier}</span>
            </div>
          </div>
        </div>
      )}

      {/* 0-6 Score Matrix Heatmap */}
      {subTab === 'scores' && (
        <div className="taktik-surface rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-white">
              Skor Olasılık Matrisi (0–6 Gol)
            </h3>
            <span className="text-xs text-zinc-400">Satır: {homeName} · Sütun: {awayName}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] border-separate border-spacing-1 text-center font-mono tabular-nums text-[11px]">
              <thead>
                <tr>
                  <th className="p-1 text-zinc-500">E\D</th>
                  {[0, 1, 2, 3, 4, 5, 6].map((col) => (
                    <th key={col} className="p-1 text-zinc-300">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {prediction.matrix.map((row, h) => (
                  <tr key={h}>
                    <th className="p-1 text-zinc-300">{h}</th>
                    {row.map((prob, a) => {
                      const intensity = Math.min(1, prob / maxMatrixVal);
                      return (
                        <td
                          key={a}
                          className="rounded-lg py-2 px-1 transition"
                          style={{
                            backgroundColor: `rgba(16, 185, 129, ${(0.05 + intensity * 0.65).toFixed(2)})`,
                            color: intensity > 0.48 ? '#052e16' : '#d4d4d8',
                            fontWeight: intensity > 0.48 ? 700 : 500,
                          }}
                          title={`${homeName} ${h} - ${a} ${awayName}: %${prob.toFixed(1)}`}
                        >
                          {prob.toFixed(1)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Always visible: Top Scores + xG Comparison + Confidence Box */}
      <div className="taktik-surface rounded-2xl p-5 space-y-4">
        <h3 className="font-display text-sm font-semibold text-white">En Olası Skorlar</h3>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
          {prediction.topScores.map((s) => (
            <div
              key={`${s.home}-${s.away}`}
              className="rounded-xl border border-white/[0.08] bg-[#090e0b] p-3 text-center"
            >
              <div className="font-mono tabular-nums text-base font-bold text-white">
                {s.home} - {s.away}
              </div>
              <div className="mt-0.5 font-mono tabular-nums text-xs font-medium text-emerald-400">
                %{s.probability.toFixed(1)}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="taktik-surface rounded-2xl p-5">
          <h3 className="font-display text-sm font-semibold text-white">Gol Beklentisi (xG)</h3>
          <div className="mt-3 flex items-center justify-between text-sm">
            <span className="truncate font-medium text-zinc-200 max-w-[40%]">{homeName}</span>
            <span className="font-mono tabular-nums text-xs text-zinc-400">
              Toplam: {prediction.totalLambda.toFixed(2)}
            </span>
            <span className="truncate font-medium text-zinc-200 max-w-[40%] text-right">
              {awayName}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between font-mono tabular-nums text-xl font-bold">
            <span className="text-emerald-400">{prediction.homeLambda.toFixed(2)}</span>
            <span className="text-sky-400">{prediction.awayLambda.toFixed(2)}</span>
          </div>
          <div className="mt-2.5 flex h-2.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div className="bg-emerald-500 h-full" style={{width: `${homeXgShare}%`}} />
            <div className="bg-sky-400 h-full" style={{width: `${100 - homeXgShare}%`}} />
          </div>
        </div>

        <div className="taktik-surface-accent rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs text-zinc-400">Tahmin Güveni</div>
              <div className="mt-1 font-display text-xl font-bold text-white">
                {prediction.confidenceLabel}{' '}
                <span className="font-mono text-emerald-400">%{prediction.confidencePct}</span>
              </div>
            </div>
            <ShieldCheck className="w-6 h-6 text-emerald-400 shrink-0" />
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-zinc-300">
            <span>Önerilen Piyasa:</span>
            <span className="font-semibold text-emerald-300">
              {prediction.recommendedMarket} · {prediction.recommendedPick}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between text-xs text-zinc-300">
            <span>Risk Seviyesi:</span>
            <span
              className={`font-semibold ${
                prediction.riskLevel === 'Düşük'
                  ? 'text-emerald-400'
                  : prediction.riskLevel === 'Dengeli'
                    ? 'text-amber-400'
                    : 'text-red-400'
              }`}
            >
              {prediction.riskLevel}
            </span>
          </div>
        </div>
      </div>

      {/* Data Quality Warnings & Honest Disclaimer */}
      {prediction.dataQualityNotes.length > 0 && (
        <div className="rounded-2xl border border-amber-500/25 bg-amber-950/20 p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>Veri Kapsamı Notları</span>
          </div>
          {prediction.dataQualityNotes.map((n, i) => (
            <p key={i} className="text-xs text-amber-200/80 pl-6">
              • {n}
            </p>
          ))}
        </div>
      )}

      <div className="flex items-start gap-2 rounded-xl border border-white/[0.06] bg-[#0a0f0c] p-3.5 text-xs text-zinc-400">
        <Info className="w-4 h-4 shrink-0 text-emerald-400 mt-0.5" />
        <span>
          Poisson hesaplamaları istatistiksel olasılık dağılımıdır; kesin maç sonucu veya kazanç garantisi olarak yorumlanmamalıdır.
        </span>
      </div>
    </div>
  );
}

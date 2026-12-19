import type {
  H2HSummary,
  InjuryEntry,
  MatchSummary,
  PoissonPrediction,
  RiskLevel,
  StandingEntry,
  TeamFormSummary,
  TotoMarketOption,
} from '../types/match.ts';
import {calculatePoissonPrediction} from './poissonEngine.ts';

export type TotoOutcome = '1' | 'X' | '2';

export interface TotoMatchContext {
  homeStanding?: StandingEntry | null;
  awayStanding?: StandingEntry | null;
  homeForm?: TeamFormSummary | null;
  awayForm?: TeamFormSummary | null;
  h2h?: H2HSummary | null;
  homeInjuries?: InjuryEntry[];
  awayInjuries?: InjuryEntry[];
  injuryDataChecked?: boolean;
  detailLoaded?: boolean;
}

export interface SporTotoRow {
  match: MatchSummary;
  prediction: PoissonPrediction;
  picks: TotoOutcome[];
  aiPicks: TotoOutcome[];
  isBanko: boolean;
  directionTitle: string;
  directionCategory: 'banko' | 'double' | 'surprise';
  rationale: string;
  detailLoaded: boolean;
}

export function formatTotoPickLabel(picks: TotoOutcome[]): TotoMarketOption {
  const sorted = [...new Set(picks)].sort((a, b) => {
    const order: Record<TotoOutcome, number> = {'1': 0, X: 1, '2': 2};
    return order[a] - order[b];
  });
  const key = sorted.join('');
  if (key === '1X') return '1X';
  if (key === 'X2') return 'X2';
  if (key === '12') return '12';
  if (key === '1') return '1';
  if (key === 'X') return 'X';
  if (key === '2') return '2';
  return '1X';
}

export function getCombinedProbability(pred: PoissonPrediction, picks: TotoOutcome[]): number {
  let sum = 0;
  if (picks.includes('1')) sum += pred.homeWinPct;
  if (picks.includes('X')) sum += pred.drawPct;
  if (picks.includes('2')) sum += pred.awayWinPct;
  return Math.round(Math.min(100, sum) * 10) / 10;
}

export function getTurkishDirection(
  match: MatchSummary,
  pred: PoissonPrediction,
  picks: TotoOutcome[],
): {title: string; category: 'banko' | 'double' | 'surprise'; rationale: string} {
  const home = match.homeTeam.shortName;
  const away = match.awayTeam.shortName;
  const key = [...new Set(picks)]
    .sort((a, b) => ({'1': 0, X: 1, '2': 2})[a] - ({'1': 0, X: 1, '2': 2})[b])
    .join('');

  const dataSuffix =
    pred.sourcesUsed.coveragePct < 35
      ? ' (Sınırlı veri — daha kesin oran için derin analizi çalıştırın.)'
      : '';

  if (key === '1X2') {
    return {
      title: `Üç ihtimalli maç (${home}, beraberlik veya ${away})`,
      category: 'surprise',
      rationale: `Sonuç çok açık: ${home} %${pred.homeWinPct} · X %${pred.drawPct} · ${away} %${pred.awayWinPct} (xG ${pred.homeLambda.toFixed(2)}-${pred.awayLambda.toFixed(2)}).${dataSuffix}`,
    };
  }
  if (key === '1X') {
    return {
      title: `${home} kazanır veya berabere biter`,
      category: 'double',
      rationale: `${home} saha avantajıyla kaybetmeye yakın görünmüyor (%${pred.doubleChance1X} toplam olasılık, xG ${pred.homeLambda.toFixed(2)}-${pred.awayLambda.toFixed(2)}).${dataSuffix}`,
    };
  }
  if (key === 'X2') {
    return {
      title: `${away} kazanır veya berabere biter`,
      category: 'double',
      rationale: `${away} deplasmanda puan çıkarmaya yakın (%${pred.doubleChanceX2} toplam olasılık, xG ${pred.homeLambda.toFixed(2)}-${pred.awayLambda.toFixed(2)}).${dataSuffix}`,
    };
  }
  if (key === '12') {
    return {
      title: `${home} ya da ${away} kazanabilir (beraberlik zor)`,
      category: 'double',
      rationale: `Maçın bir tarafa gitme ihtimali yüksek (%${pred.doubleChance12}); beraberlik %${pred.drawPct} seviyesinde.${dataSuffix}`,
    };
  }
  if (key === '1') {
    const isStrong = pred.homeWinPct >= 56 && pred.sourcesUsed.coveragePct >= 38;
    return {
      title: isStrong ? `${home} net favori, kazanabilir` : `${home} kazanabilir`,
      category: isStrong ? 'banko' : 'surprise',
      rationale: `${home} galibiyet olasılığı %${pred.homeWinPct} · Beklenen gol ${pred.homeLambda.toFixed(2)} - ${pred.awayLambda.toFixed(2)} xG.${dataSuffix}`,
    };
  }
  if (key === '2') {
    const isStrong = pred.awayWinPct >= 54 && pred.sourcesUsed.coveragePct >= 38;
    return {
      title: isStrong ? `${away} net favori, kazanabilir` : `${away} kazanabilir`,
      category: isStrong ? 'banko' : 'surprise',
      rationale: `${away} galibiyet olasılığı %${pred.awayWinPct} · Beklenen gol ${pred.homeLambda.toFixed(2)} - ${pred.awayLambda.toFixed(2)} xG.${dataSuffix}`,
    };
  }
  return {
    title: `Berabere bitebilir (çok dengeli maç)`,
    category: 'surprise',
    rationale: `İki takım birbirine çok yakın (${home} %${pred.homeWinPct} · X %${pred.drawPct} · ${away} %${pred.awayWinPct}).${dataSuffix}`,
  };
}

export function buildRealSporTotoSheet(
  matches: MatchSummary[],
  riskLevel: RiskLevel,
  contextMap?: Map<string, TotoMatchContext>,
): SporTotoRow[] {
  const ranked = [...matches].sort((a, b) => {
    const aLiveUp = a.status === 'live' || a.status === 'upcoming' ? 0 : 1;
    const bLiveUp = b.status === 'live' || b.status === 'upcoming' ? 0 : 1;
    if (aLiveUp !== bLiveUp) return aLiveUp - bLiveUp;

    const aTur = a.leagueSlug === 'tur.1' ? 0 : a.important ? 1 : 2;
    const bTur = b.leagueSlug === 'tur.1' ? 0 : b.important ? 1 : 2;
    if (aTur !== bTur) return aTur - bTur;

    return a.date.localeCompare(b.date);
  });

  return ranked.map((match) => {
    const ctx = contextMap?.get(match.id);
    const prediction = calculatePoissonPrediction({
      match,
      homeStanding: ctx?.homeStanding,
      awayStanding: ctx?.awayStanding,
      homeForm: ctx?.homeForm,
      awayForm: ctx?.awayForm,
      h2h: ctx?.h2h,
      homeInjuries: ctx?.homeInjuries,
      awayInjuries: ctx?.awayInjuries,
      injuryDataChecked: ctx?.injuryDataChecked,
    });

    const outcomes: {key: TotoOutcome; prob: number}[] = (
      [
        {key: '1' as TotoOutcome, prob: prediction.homeWinPct},
        {key: 'X' as TotoOutcome, prob: prediction.drawPct},
        {key: '2' as TotoOutcome, prob: prediction.awayWinPct},
      ]
    ).sort((a, b) => b.prob - a.prob);

    const spread = outcomes[0].prob - outcomes[1].prob;
    let aiPicks: TotoOutcome[];
    let isBanko = false;

    // Only label a match "Banko" when real data coverage backs it up!
    if (outcomes[0].prob >= 55 && spread >= 16 && prediction.sourcesUsed.coveragePct >= 38) {
      aiPicks = [outcomes[0].key];
      isBanko = true;
    } else if (riskLevel === 'Düşük' && spread < 18) {
      aiPicks = [outcomes[0].key, outcomes[1].key].sort((a, b) => {
        const ord: Record<TotoOutcome, number> = {'1': 0, X: 1, '2': 2};
        return ord[a] - ord[b];
      });
    } else if (riskLevel === 'Dengeli' && spread < 12) {
      aiPicks = [outcomes[0].key, outcomes[1].key].sort((a, b) => {
        const ord: Record<TotoOutcome, number> = {'1': 0, X: 1, '2': 2};
        return ord[a] - ord[b];
      });
    } else if (riskLevel === 'Yüksek' && spread < 8 && prediction.drawPct >= 26) {
      aiPicks = ['X'];
    } else {
      aiPicks = [outcomes[0].key];
    }

    const dir = getTurkishDirection(match, prediction, aiPicks);

    return {
      match,
      prediction,
      picks: [...aiPicks],
      aiPicks,
      isBanko,
      directionTitle: dir.title,
      directionCategory: dir.category,
      rationale: dir.rationale,
      detailLoaded: Boolean(ctx?.detailLoaded),
    };
  });
}

export function buildTotoSummaryText(rows: SporTotoRow[], riskLevel: RiskLevel): string {
  const deepCount = rows.filter((r) => r.prediction.sourcesUsed.coveragePct >= 75).length;
  const stdCount = rows.filter((r) => r.prediction.sourcesUsed.standings).length;
  const bankos = rows.filter((r) => r.isBanko);
  const doubles = rows.filter((r) => r.picks.length === 2);
  const draws = rows.filter((r) => r.picks.length === 1 && r.picks[0] === 'X');

  const lines: string[] = [
    `Tüm Maçlar İçin Gerçek Veriye Dayalı Özet (${rows.length} maç · ${riskLevel} Risk):`,
    `• Veri Kapsamı: ${stdCount}/${rows.length} maçta gerçek puan durumu · ${deepCount}/${rows.length} maçta derin analiz (form + H2H + kadro).`,
    '',
    `• Güçlü Veriyle Öne Çıkan (Banko) Maçlar (${bankos.length}): ${
      bankos.length > 0
        ? bankos
            .slice(0, 6)
            .map((r) => `${r.match.homeTeam.shortName}-${r.match.awayTeam.shortName} (${r.picks.join('')})`)
            .join(', ')
        : 'Henüz yeterli derin veriyle onaylanan banko yok.'
    }`,
    `• Çifte Şans Önerilen Dengeli Maçlar (${doubles.length}): ${
      doubles.length > 0
        ? doubles
            .slice(0, 6)
            .map((r) => `${r.match.homeTeam.shortName}-${r.match.awayTeam.shortName} (${r.picks.join('')})`)
            .join(', ')
        : 'Yok'
    }`,
  ];

  if (draws.length > 0) {
    lines.push(
      `• Beraberlik (X) İhtimali Yüksek (${draws.length}): ${draws
        .slice(0, 4)
        .map((r) => `${r.match.homeTeam.shortName}-${r.match.awayTeam.shortName}`)
        .join(', ')}`,
    );
  }

  lines.push(
    '',
    'Hiçbir oran uydurulmaz: tüm olasılıklar ESPN canlı puan durumu, son 5 maç formu, ikili rekabet ve sakatlık verileriyle Poisson modelinden hesaplanır.',
  );

  return lines.join('\n');
}

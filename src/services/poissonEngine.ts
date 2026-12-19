import type {
  H2HSummary,
  InjuryEntry,
  MatchSummary,
  PoissonPrediction,
  PredictionDataSources,
  RiskLevel,
  ScoreCell,
  StandingEntry,
  TeamFormSummary,
} from '../types/match.ts';

// Core mathematical parameters for TaktikAnaliz Poisson Engine
const BASE_GOAL_AVG = 1.38;
const HOME_MULTIPLIER = 1.11;
const AWAY_MULTIPLIER = 0.91;
const MAX_GOALS = 6;

const FACTORIALS: number[] = [1, 1, 2, 6, 24, 120, 720];

function poissonPmf(k: number, lambda: number): number {
  const safeLambda = Math.max(0.05, lambda);
  return (Math.pow(safeLambda, k) * Math.exp(-safeLambda)) / FACTORIALS[k];
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function parseFormStringPoints(form?: string): number | null {
  if (!form || form.length === 0) return null;
  const chars = form
    .toUpperCase()
    .replace(/[^WDLGBM]/g, '')
    .slice(-5);
  if (chars.length === 0) return null;
  let pts = 0;
  for (const ch of chars) {
    if (ch === 'W' || ch === 'G') pts += 3;
    else if (ch === 'D' || ch === 'B') pts += 1;
  }
  return pts / (chars.length * 3); // 0..1
}

function computeInjuryPenalty(injuries: InjuryEntry[]): number {
  if (!injuries.length) return 0;
  let penalty = 0;
  for (const inj of injuries) {
    if (inj.impact === 'Yüksek') penalty += 0.045;
    else if (inj.impact === 'Orta') penalty += 0.02;
    else penalty += 0.008;
  }
  return clamp(penalty, 0, 0.18);
}

function normalizeName(s: string): string {
  return s
    .toLocaleLowerCase('tr')
    .replace(/[^a-zçğıöşü0-9]/g, '');
}

function computeH2HDeltas(
  h2h: H2HSummary | null,
  match: MatchSummary,
): {deltaHome: number; deltaAway: number; evidence: string | null; used: boolean} {
  if (!h2h || h2h.matches.length < 2) {
    return {deltaHome: 0, deltaAway: 0, evidence: null, used: false};
  }
  const homeKey = normalizeName(match.homeTeam.shortName || match.homeTeam.name);
  const homeFullKey = normalizeName(match.homeTeam.name);

  let homeTeamGoals = 0;
  let awayTeamGoals = 0;
  let homeTeamWins = 0;
  let awayTeamWins = 0;
  let draws = 0;
  let counted = 0;

  for (const m of h2h.matches) {
    const mh = normalizeName(m.homeTeam);
    const ma = normalizeName(m.awayTeam);
    const homeIsFirst =
      (homeKey.length >= 3 && (mh.includes(homeKey) || homeKey.includes(mh))) ||
      (homeFullKey.length >= 3 && (mh.includes(homeFullKey) || homeFullKey.includes(mh)));
    const homeIsSecond =
      (homeKey.length >= 3 && (ma.includes(homeKey) || homeKey.includes(ma))) ||
      (homeFullKey.length >= 3 && (ma.includes(homeFullKey) || homeFullKey.includes(ma)));

    if (!homeIsFirst && !homeIsSecond) continue;
    counted += 1;

    const hg = homeIsFirst ? m.homeScore : m.awayScore;
    const ag = homeIsFirst ? m.awayScore : m.homeScore;
    homeTeamGoals += hg;
    awayTeamGoals += ag;
    if (hg > ag) homeTeamWins += 1;
    else if (ag > hg) awayTeamWins += 1;
    else draws += 1;
  }

  if (counted < 2) {
    return {
      deltaHome: 0,
      deltaAway: 0,
      evidence: `İkili rekabet (H2H): Son ${h2h.matches.length} maçta ort. ${h2h.avgGoals.toFixed(2)} gol, KG Var %${Math.round(h2h.bttsPct)}.`,
      used: true,
    };
  }

  const hAvg = homeTeamGoals / counted;
  const aAvg = awayTeamGoals / counted;
  const winDiff = (homeTeamWins - awayTeamWins) / counted;

  const deltaHome = clamp((hAvg - BASE_GOAL_AVG) * 0.11 + winDiff * 0.08, -0.18, 0.2);
  const deltaAway = clamp((aAvg - BASE_GOAL_AVG) * 0.11 - winDiff * 0.08, -0.18, 0.2);

  const evidence = `H2H (${counted} maç): ${match.homeTeam.shortName} ${homeTeamWins}G · ${draws}B · ${awayTeamWins}M (ort. ${hAvg.toFixed(2)}-${aAvg.toFixed(2)} gol, KG %${Math.round(h2h.bttsPct)}).`;

  return {deltaHome, deltaAway, evidence, used: true};
}

export interface PoissonInput {
  match: MatchSummary;
  homeStanding?: StandingEntry | null;
  awayStanding?: StandingEntry | null;
  homeForm?: TeamFormSummary | null;
  awayForm?: TeamFormSummary | null;
  h2h?: H2HSummary | null;
  homeInjuries?: InjuryEntry[];
  awayInjuries?: InjuryEntry[];
  injuryDataChecked?: boolean;
}

export function calculatePoissonPrediction(input: PoissonInput): PoissonPrediction {
  const {
    match,
    homeStanding = null,
    awayStanding = null,
    homeForm = null,
    awayForm = null,
    h2h = null,
    homeInjuries = [],
    awayInjuries = [],
    injuryDataChecked = false,
  } = input;

  const dataQualityNotes: string[] = [];
  const evidenceLines: string[] = [];
  let dataCoverageScore = 0; // out of 100

  const hasHomeStanding = Boolean(homeStanding && homeStanding.played > 0);
  const hasAwayStanding = Boolean(awayStanding && awayStanding.played > 0);

  // 1) Base Attack/Defense via real standings when available
  let standingDeltaHome = 0;
  let standingDeltaAway = 0;

  if (homeStanding && homeStanding.played > 0) {
    const gfPg = homeStanding.goalsFor / homeStanding.played;
    const gaPg = homeStanding.goalsAgainst / homeStanding.played;
    const ppg = homeStanding.points / homeStanding.played;
    standingDeltaHome += clamp((gfPg - BASE_GOAL_AVG) * 0.28 + (ppg - 1.35) * 0.16, -0.35, 0.45);
    standingDeltaAway += clamp((gaPg - BASE_GOAL_AVG) * 0.2, -0.25, 0.35);
    dataCoverageScore += 20;
    evidenceLines.push(
      `${match.homeTeam.shortName} ligde ${homeStanding.rank}. sıra (${homeStanding.played} maç, ${homeStanding.points} puan · ${gfPg.toFixed(2)} attı / ${gaPg.toFixed(2)} yedi).`,
    );
  } else {
    dataQualityNotes.push('Ev sahibi puan durumu verisi henüz alınamadı; baz lig ortalaması kullanıldı.');
  }

  if (awayStanding && awayStanding.played > 0) {
    const gfPg = awayStanding.goalsFor / awayStanding.played;
    const gaPg = awayStanding.goalsAgainst / awayStanding.played;
    const ppg = awayStanding.points / awayStanding.played;
    standingDeltaAway += clamp((gfPg - BASE_GOAL_AVG) * 0.28 + (ppg - 1.35) * 0.16, -0.35, 0.45);
    standingDeltaHome += clamp((gaPg - BASE_GOAL_AVG) * 0.2, -0.25, 0.35);
    dataCoverageScore += 20;
    evidenceLines.push(
      `${match.awayTeam.shortName} ligde ${awayStanding.rank}. sıra (${awayStanding.played} maç, ${awayStanding.points} puan · ${gfPg.toFixed(2)} attı / ${gaPg.toFixed(2)} yedi).`,
    );
  } else {
    dataQualityNotes.push('Deplasman puan durumu verisi henüz alınamadı; baz lig ortalaması kullanıldı.');
  }

  // Fallback rank gap if standings entries unavailable but TeamRef has rank
  if (!hasHomeStanding && !hasAwayStanding && match.homeTeam.rank && match.awayTeam.rank) {
    const rankDiff = match.awayTeam.rank - match.homeTeam.rank;
    standingDeltaHome += clamp(rankDiff * 0.015, -0.22, 0.22);
    standingDeltaAway += clamp(-rankDiff * 0.015, -0.22, 0.22);
    dataCoverageScore += 10;
    evidenceLines.push(
      `Sıralama farkı: ${match.homeTeam.shortName} #${match.homeTeam.rank} vs ${match.awayTeam.shortName} #${match.awayTeam.rank}.`,
    );
  }

  // 2) Real Form impact (last 5 matches)
  let formDeltaHome = 0;
  let formDeltaAway = 0;
  let usedHomeForm = false;
  let usedAwayForm = false;

  if (homeForm && homeForm.matches.length >= 2) {
    const attackDelta = (homeForm.avgScored - BASE_GOAL_AVG) * 0.22;
    const defenseWeakness = (homeForm.avgConceded - BASE_GOAL_AVG) * 0.14;
    const formRate = (homeForm.wins * 3 + homeForm.draws) / (homeForm.matches.length * 3);
    formDeltaHome += clamp(attackDelta + (formRate - 0.5) * 0.25, -0.3, 0.35);
    formDeltaAway += clamp(defenseWeakness, -0.2, 0.25);
    dataCoverageScore += 20;
    usedHomeForm = true;
    evidenceLines.push(
      `${match.homeTeam.shortName} son ${homeForm.matches.length} maç: ${homeForm.wins}G ${homeForm.draws}B ${homeForm.losses}M (ort. ${homeForm.avgScored.toFixed(2)} attı / ${homeForm.avgConceded.toFixed(2)} yedi).`,
    );
  } else {
    const homeFormRate = parseFormStringPoints(match.homeTeam.form ?? homeStanding?.form);
    if (homeFormRate !== null) {
      formDeltaHome += clamp((homeFormRate - 0.5) * 0.32, -0.22, 0.22);
      dataCoverageScore += 8;
      evidenceLines.push(
        `${match.homeTeam.shortName} kısa form serisi: ${(match.homeTeam.form ?? homeStanding?.form ?? '').toUpperCase().slice(-5)}.`,
      );
    } else {
      dataQualityNotes.push('Ev sahibi son 5 maç formu henüz sorgulanmadı.');
    }
  }

  if (awayForm && awayForm.matches.length >= 2) {
    const attackDelta = (awayForm.avgScored - BASE_GOAL_AVG) * 0.22;
    const defenseWeakness = (awayForm.avgConceded - BASE_GOAL_AVG) * 0.14;
    const formRate = (awayForm.wins * 3 + awayForm.draws) / (awayForm.matches.length * 3);
    formDeltaAway += clamp(attackDelta + (formRate - 0.5) * 0.25, -0.3, 0.35);
    formDeltaHome += clamp(defenseWeakness, -0.2, 0.25);
    dataCoverageScore += 20;
    usedAwayForm = true;
    evidenceLines.push(
      `${match.awayTeam.shortName} son ${awayForm.matches.length} maç: ${awayForm.wins}G ${awayForm.draws}B ${awayForm.losses}M (ort. ${awayForm.avgScored.toFixed(2)} attı / ${awayForm.avgConceded.toFixed(2)} yedi).`,
    );
  } else {
    const awayFormRate = parseFormStringPoints(match.awayTeam.form ?? awayStanding?.form);
    if (awayFormRate !== null) {
      formDeltaAway += clamp((awayFormRate - 0.5) * 0.32, -0.22, 0.22);
      dataCoverageScore += 8;
      evidenceLines.push(
        `${match.awayTeam.shortName} kısa form serisi: ${(match.awayTeam.form ?? awayStanding?.form ?? '').toUpperCase().slice(-5)}.`,
      );
    } else {
      dataQualityNotes.push('Deplasman son 5 maç formu henüz sorgulanmadı.');
    }
  }

  // 3) Real Head-to-Head (H2H) impact
  const h2hRes = computeH2HDeltas(h2h, match);
  if (h2hRes.used) {
    dataCoverageScore += 10;
    if (h2hRes.evidence) evidenceLines.push(h2hRes.evidence);
  } else {
    dataQualityNotes.push('İkili rekabet (H2H) verisi yeterli değil veya henüz yüklenmedi.');
  }

  // 4) Real Injury penalties
  const injuryPenaltyHome = computeInjuryPenalty(homeInjuries);
  const injuryPenaltyAway = computeInjuryPenalty(awayInjuries);
  const totalInjuries = homeInjuries.length + awayInjuries.length;
  const injChecked = injuryDataChecked || totalInjuries > 0;

  if (injChecked) {
    dataCoverageScore += 10;
    if (totalInjuries > 0) {
      evidenceLines.push(
        `Sakat/cezalı: ${match.homeTeam.shortName} ${homeInjuries.length} (%${Math.round(injuryPenaltyHome * 100)} etki), ${match.awayTeam.shortName} ${awayInjuries.length} (%${Math.round(injuryPenaltyAway * 100)} etki).`,
      );
    } else {
      evidenceLines.push('Kadro kontrolü yapıldı: ESPN üzerinden bildirilen eksik/ceza kaydı yok.');
    }
  } else {
    dataQualityNotes.push('Sakatlık/ceza kontrolü henüz çalıştırılmadı; kadro cezası uygulanmadı.');
  }

  const coveragePct = clamp(Math.round(dataCoverageScore), 0, 100);
  const tierLabel: PredictionDataSources['tierLabel'] =
    coveragePct >= 75 ? 'Derin Analiz' : coveragePct >= 38 ? 'Orta Kapsam' : 'Temel Veri';

  if (evidenceLines.length === 0) {
    evidenceLines.push(
      'Bu maç için henüz detaylı ESPN istatistiği çekilmedi; yalnızca temel lig gol ortalaması ve ev sahibi katsayısı kullanıldı.',
    );
  }

  // 5) Expected goals (lambda)
  const rawHomeLambda =
    (BASE_GOAL_AVG + standingDeltaHome + formDeltaHome + h2hRes.deltaHome) *
    HOME_MULTIPLIER *
    (1 - injuryPenaltyHome);
  const rawAwayLambda =
    (BASE_GOAL_AVG + standingDeltaAway + formDeltaAway + h2hRes.deltaAway) *
    AWAY_MULTIPLIER *
    (1 - injuryPenaltyAway);

  const homeLambda = round2(clamp(rawHomeLambda, 0.28, 3.85));
  const awayLambda = round2(clamp(rawAwayLambda, 0.22, 3.55));
  const totalLambda = round2(homeLambda + awayLambda);

  // 6) Build 0..6 independent Poisson score probability matrix
  const rawMatrix: number[][] = [];
  let sumProb = 0;

  for (let h = 0; h <= MAX_GOALS; h++) {
    const row: number[] = [];
    const ph = poissonPmf(h, homeLambda);
    for (let a = 0; a <= MAX_GOALS; a++) {
      const p = ph * poissonPmf(a, awayLambda);
      row.push(p);
      sumProb += p;
    }
    rawMatrix.push(row);
  }

  const matrix: number[][] = rawMatrix.map((row) =>
    row.map((p) => (sumProb > 0 ? (p / sumProb) * 100 : 0)),
  );

  let homeWin = 0;
  let draw = 0;
  let awayWin = 0;
  let over15 = 0;
  let over25 = 0;
  let over35 = 0;
  let bttsYes = 0;
  const allScores: ScoreCell[] = [];

  for (let h = 0; h <= MAX_GOALS; h++) {
    for (let a = 0; a <= MAX_GOALS; a++) {
      const p = matrix[h][a];
      if (h > a) homeWin += p;
      else if (h === a) draw += p;
      else awayWin += p;

      if (h + a > 1.5) over15 += p;
      if (h + a > 2.5) over25 += p;
      if (h + a > 3.5) over35 += p;
      if (h > 0 && a > 0) bttsYes += p;

      allScores.push({home: h, away: a, probability: round1(p)});
    }
  }

  const homeWinPct = round1(homeWin);
  const drawPct = round1(draw);
  const awayWinPct = round1(Math.max(0, 100 - homeWinPct - drawPct));

  const over15Pct = round1(over15);
  const under15Pct = round1(Math.max(0, 100 - over15Pct));
  const over25Pct = round1(over25);
  const under25Pct = round1(Math.max(0, 100 - over25Pct));
  const over35Pct = round1(over35);
  const bttsYesPct = round1(bttsYes);
  const bttsNoPct = round1(Math.max(0, 100 - bttsYesPct));

  // 7) First half Poisson (approx. 44% of full-match goal rate)
  const htHomeLambda = homeLambda * 0.44;
  const htAwayLambda = awayLambda * 0.44;
  let htHome = 0;
  let htDraw = 0;
  let htAway = 0;
  let htSum = 0;
  let htZeroZero = 0;
  for (let h = 0; h <= 4; h++) {
    for (let a = 0; a <= 4; a++) {
      const p = poissonPmf(h, htHomeLambda) * poissonPmf(a, htAwayLambda);
      htSum += p;
      if (h === 0 && a === 0) htZeroZero = p;
      if (h > a) htHome += p;
      else if (h === a) htDraw += p;
      else htAway += p;
    }
  }
  const htHomeWinPct = round1((htHome / htSum) * 100);
  const htDrawPct = round1((htDraw / htSum) * 100);
  const htAwayWinPct = round1(Math.max(0, 100 - htHomeWinPct - htDrawPct));
  const htOver05Pct = round1((1 - htZeroZero / htSum) * 100);

  const doubleChance1X = round1(homeWinPct + drawPct);
  const doubleChanceX2 = round1(drawPct + awayWinPct);
  const doubleChance12 = round1(homeWinPct + awayWinPct);

  allScores.sort((a, b) => b.probability - a.probability);
  const topScores = allScores.slice(0, 6);

  // 8) Confidence & Risk Level (strictly tied to real data coverage + outcome sharpness)
  const maxOutcome = Math.max(homeWinPct, drawPct, awayWinPct);
  const sharpnessScore = clamp(((maxOutcome - 33.3) / 40) * 100, 10, 100);
  const rawConfidence = coveragePct * 0.6 + sharpnessScore * 0.4;
  const confidencePct = Math.round(clamp(rawConfidence, 22, 86));

  let confidenceLabel: 'Yüksek' | 'Orta' | 'Düşük' = 'Orta';
  let riskLevel: RiskLevel = 'Dengeli';
  if (confidencePct >= 66 && coveragePct >= 60) {
    confidenceLabel = 'Yüksek';
    riskLevel = 'Düşük';
  } else if (confidencePct < 48 || coveragePct < 35) {
    confidenceLabel = 'Düşük';
    riskLevel = 'Yüksek';
  }

  let recommendedMarket = 'Maç Sonucu';
  let recommendedPick = '1';
  if (homeWinPct >= 56) {
    recommendedPick = '1';
  } else if (awayWinPct >= 54) {
    recommendedPick = '2';
  } else if (over25Pct >= 62) {
    recommendedMarket = 'Toplam Gol';
    recommendedPick = '2.5 Üst';
  } else if (under25Pct >= 64) {
    recommendedMarket = 'Toplam Gol';
    recommendedPick = '2.5 Alt';
  } else if (doubleChance1X >= 72) {
    recommendedMarket = 'Çifte Şans';
    recommendedPick = '1X';
  } else if (doubleChanceX2 >= 72) {
    recommendedMarket = 'Çifte Şans';
    recommendedPick = 'X2';
  } else if (bttsYesPct >= 62) {
    recommendedMarket = 'Karşılıklı Gol';
    recommendedPick = 'KG Var';
  } else if (homeWinPct >= awayWinPct) {
    recommendedPick = '1';
  } else {
    recommendedPick = '2';
  }

  const roundedMatrix = matrix.map((row) => row.map((cell) => round1(cell)));

  return {
    homeLambda,
    awayLambda,
    totalLambda,
    homeWinPct,
    drawPct,
    awayWinPct,
    over15Pct,
    under15Pct,
    over25Pct,
    under25Pct,
    over35Pct,
    bttsYesPct,
    bttsNoPct,
    htHomeWinPct,
    htDrawPct,
    htAwayWinPct,
    htOver05Pct,
    doubleChance1X,
    doubleChanceX2,
    doubleChance12,
    topScores,
    matrix: roundedMatrix,
    confidencePct,
    confidenceLabel,
    riskLevel,
    recommendedMarket,
    recommendedPick,
    dataQualityNotes,
    evidenceLines,
    sourcesUsed: {
      standings: hasHomeStanding || hasAwayStanding,
      homeForm: usedHomeForm,
      awayForm: usedAwayForm,
      h2h: h2hRes.used,
      injuriesChecked: injChecked,
      injuriesFound: totalInjuries,
      coveragePct,
      tierLabel,
    },
    factors: {
      baseGoalAvg: BASE_GOAL_AVG,
      homeMultiplier: HOME_MULTIPLIER,
      awayMultiplier: AWAY_MULTIPLIER,
      standingDeltaHome: round2(standingDeltaHome),
      standingDeltaAway: round2(standingDeltaAway),
      formDeltaHome: round2(formDeltaHome),
      formDeltaAway: round2(formDeltaAway),
      h2hDeltaHome: round2(h2hRes.deltaHome),
      h2hDeltaAway: round2(h2hRes.deltaAway),
      injuryPenaltyHome: round2(injuryPenaltyHome),
      injuryPenaltyAway: round2(injuryPenaltyAway),
    },
  };
}

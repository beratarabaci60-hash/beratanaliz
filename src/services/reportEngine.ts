import type {MatchDetail, MatchSummary, PoissonPrediction} from '../types/match.ts';

export interface StructuredMatchReport {
  headline: string;
  overview: string;
  homeStrengths: string[];
  awayStrengths: string[];
  riskFactors: string[];
  poissonCommentary: string;
  injuryCommentary: string;
  tacticalSummary: string;
  disclaimer: string;
}

export function generateTurkishMatchReport(
  detail: MatchDetail,
  prediction: PoissonPrediction,
): StructuredMatchReport {
  const {match, homeForm, awayForm, homeInjuries, awayInjuries, h2h, homeStanding, awayStanding} = detail;
  const home = match.homeTeam.name;
  const away = match.awayTeam.name;

  const favorite =
    prediction.homeWinPct >= prediction.awayWinPct && prediction.homeWinPct >= prediction.drawPct
      ? home
      : prediction.awayWinPct >= prediction.homeWinPct && prediction.awayWinPct >= prediction.drawPct
        ? away
        : null;

  const headline = favorite
    ? `${favorite} istatistiksel olarak bir adım önde (%${Math.max(prediction.homeWinPct, prediction.awayWinPct)})`
    : `${home} - ${away} mücadelesinde dengeli olasılık dağılımı`;

  const overviewParts: string[] = [
    `${match.leagueName} kapsamındaki ${home} - ${away} karşılaşması için bağımsız Poisson modeli, ev sahibi beklenen gol değerini ${prediction.homeLambda.toFixed(2)} xG ve deplasman değerini ${prediction.awayLambda.toFixed(2)} xG olarak hesaplamaktadır.`,
  ];

  if (homeStanding && awayStanding) {
    overviewParts.push(
      `Puan tablosunda ${home} ${homeStanding.rank}. sırada (${homeStanding.points} puan), ${away} ise ${awayStanding.rank}. sırada (${awayStanding.points} puan) yer alıyor.`,
    );
  }

  if (h2h && h2h.matches.length > 0) {
    overviewParts.push(
      `Kayıtlı son ${h2h.matches.length} ikili mücadelede maç başına ${h2h.avgGoals.toFixed(2)} gol ortalaması ve %${h2h.bttsPct} karşılıklı gol oranı oluştu.`,
    );
  }

  const homeStrengths: string[] = [];
  if (prediction.homeLambda >= 1.65) {
    homeStrengths.push(`Yüksek iç saha gol beklentisi (${prediction.homeLambda.toFixed(2)} xG).`);
  } else {
    homeStrengths.push(`Saha avantajı çarpanı (×${prediction.factors.homeMultiplier}) hücum etkinliğini destekliyor.`);
  }
  if (homeForm && homeForm.avgScored >= 1.5) {
    homeStrengths.push(`Son ${homeForm.matches.length} maçta ortalama ${homeForm.avgScored.toFixed(2)} gol üretti.`);
  }
  if (homeStanding && homeStanding.goalDiff > 0) {
    homeStrengths.push(`Ligde +${homeStanding.goalDiff} averaj ile pozitif oyun dengesi sergiliyor.`);
  }

  const awayStrengths: string[] = [];
  if (prediction.awayLambda >= 1.4) {
    awayStrengths.push(`Deplasmanda da üretken hücum profili (${prediction.awayLambda.toFixed(2)} xG).`);
  } else {
    awayStrengths.push(`Dengeli deplasman savunma kurgusuyla sürpriz potansiyeli.`);
  }
  if (awayForm && awayForm.avgScored >= 1.3) {
    awayStrengths.push(`Son ${awayForm.matches.length} maçta ${awayForm.wins} galibiyet ve ${awayForm.avgScored.toFixed(2)} gol ortalaması.`);
  }
  if (awayStanding && awayStanding.rank <= 6) {
    awayStrengths.push(`Üst sıralarda yer alması (${awayStanding.rank}. sıra) maç temposunu yüksek tutabilir.`);
  }

  const riskFactors: string[] = [];
  if (prediction.confidencePct < 55) {
    riskFactors.push(`Model güven düzeyi %${prediction.confidencePct} (${prediction.confidenceLabel}); varyans yüksek olabilir.`);
  }
  if (Math.abs(prediction.homeWinPct - prediction.awayWinPct) < 12) {
    riskFactors.push(`İki takımın galibiyet olasılıkları birbirine çok yakın (%${prediction.homeWinPct} - %${prediction.awayWinPct}).`);
  }
  if (prediction.dataQualityNotes.length > 0) {
    riskFactors.push(prediction.dataQualityNotes[0]);
  }
  if (riskFactors.length === 0) {
    riskFactors.push('Futbolda erken gol, kırmızı kart veya taktiksel değişiklikler Poisson beklentisini bozabilir.');
  }

  const topScoreStr = prediction.topScores
    .slice(0, 3)
    .map((s) => `${s.home}-${s.away} (%${s.probability})`)
    .join(', ');

  const poissonCommentary = `0–6 gol matrisinde en yüksek olasılıklı skorlar ${topScoreStr} olarak öne çıkıyor. Toplam gol beklentisi ${prediction.totalLambda.toFixed(2)} olup 2.5 Üst olasılığı %${prediction.over25Pct}, Karşılıklı Gol Var olasılığı ise %${prediction.bttsYesPct} seviyesindedir. Öne çıkan istatistiksel eğilim: ${prediction.recommendedMarket} — ${prediction.recommendedPick}.`;

  let injuryCommentary =
    'Güncel veri sağlayıcı yanıtında bu karşılaşmaya ait onaylanmış sakatlık veya cezalı listesi yer almadı; bu nedenle kadro eksikliği kaynaklı ekstra gol indirimi uygulanmadı.';
  if (homeInjuries.length > 0 || awayInjuries.length > 0) {
    injuryCommentary = `${home} cephesinde ${homeInjuries.length}, ${away} cephesinde ${awayInjuries.length} sakat/cezalı kaydı tespit edildi. Model cezası ev sahibi için %${Math.round(prediction.factors.injuryPenaltyHome * 100)}, deplasman için %${Math.round(prediction.factors.injuryPenaltyAway * 100)} olarak yansıtıldı.`;
  }

  const tacticalSummary =
    prediction.over25Pct >= 58
      ? `Her iki ekibin de açık oyun üretme eğilimi nedeniyle tempolu ve karşılıklı pozisyonlu bir mücadele beklenebilir. 1.5 Üst (%${prediction.over15Pct}) ve KG Var (%${prediction.bttsYesPct}) metrikleri bu senaryoyu destekliyor.`
      : `Orta saha kontrolünün ve savunma disiplininin öne çıkacağı daha kontrollü bir karşılaşma bekleniyor. 2.5 Alt (%${prediction.under25Pct}) ve ilk yarı beraberliği (%${prediction.htDrawPct}) istatistiksel olarak güçlü alternatifler.`;

  return {
    headline,
    overview: overviewParts.join(' '),
    homeStrengths,
    awayStrengths,
    riskFactors,
    poissonCommentary,
    injuryCommentary,
    tacticalSummary,
    disclaimer:
      'Bu rapor yalnızca matematiksel Poisson hesaplamaları ve mevcut istatistiksel veriler ışığında üretilmiştir. Kesin sonuç veya kazanç garantisi içermez.',
  };
}

export function generateRuleBasedAssistantReply(params: {
  question: string;
  match?: MatchSummary | null;
  prediction?: PoissonPrediction | null;
  detail?: MatchDetail | null;
}): string {
  const {question, match, prediction} = params;
  const q = question.toLocaleLowerCase('tr-TR');

  if (!match || !prediction) {
    if (q.includes('toto') || q.includes('kupon') || q.includes('strateji')) {
      return `Toto Merkezi için temel istatistiksel strateji önerileri:\n\n• Düşük Risk: Yalnızca model güveni %60 ve üzeri maçlarda 1X / X2 çifte şans veya güçlü favori (1/2) tercihlerine odaklanın.\n• Dengeli: 2–3 ana seçimi 2.5 Üst / KG Var gibi gol olasılıklarıyla harmanlayarak varyansı dağıtın.\n• Yüksek Risk: Tek maçta yüksek skor/beraberlik (X) denemelerini bütçenin küçük bir bölümüne sınırlayın.\n\nDetaylı bir maç seçerseniz o karşılaşmaya özel Poisson analizi de yapabilirim. Bu değerlendirmeler kesin sonuç değildir.`;
    }
    if (q.includes('poisson')) {
      return `TaktikAnaliz Poisson tahmin motoru şu matematiksel parametreleri kullanır:\n\n• Baz gol ortalaması: 1.38\n• İç saha çarpanı: ×1.11\n• Deplasman çarpanı: ×0.91\n• Puan durumu, son form, H2H ve varsa sakatlık etkileri ile her takım için beklenen gol (λ / xG) hesaplanır.\n• 0–6 gol arası 49 skor hücresi bağımsız Poisson dağılımıyla üretilip %100'e normalize edilir.\n\nCanlı veya Maçlar ekranından bir karşılaşma açıp asistanı çağırırsanız o maçın exact xG ve skor matrisini açıklayabilirim.`;
    }
    return `Size Türkçe olarak maç analizi, takım formu, Poisson tahmin açıklaması, sakatlık etkisi ve Toto stratejileri konusunda yardımcı olabilirim.\n\nŞu anda belirli bir maç seçili değil. Bir maçın detay ekranından veya "Canlı" listesinden karşılaşma seçerek daha derin analiz alabilir ya da bana doğrudan "Poisson nasıl hesaplanır?" veya "Toto stratejisi öner" diye sorabilirsiniz.`;
  }

  const label = `${match.homeTeam.name} - ${match.awayTeam.name}`;

  if (q.includes('poisson') || q.includes('xg') || q.includes('skor')) {
    const topScores = prediction.topScores
      .slice(0, 3)
      .map((s) => `${s.home}-${s.away} (%${s.probability})`)
      .join(', ');
    return `${label} Poisson Model Açıklaması:\n\n• Beklenen Gol (xG): ${match.homeTeam.name} ${prediction.homeLambda.toFixed(2)} — ${match.awayTeam.name} ${prediction.awayLambda.toFixed(2)} (Toplam: ${prediction.totalLambda.toFixed(2)})\n• 1X2 Olasılıkları: Ev %${prediction.homeWinPct} · Beraberlik %${prediction.drawPct} · Deplasman %${prediction.awayWinPct}\n• Gol Piyasaları: 1.5 Üst %${prediction.over15Pct} · 2.5 Üst %${prediction.over25Pct} · KG Var %${prediction.bttsYesPct}\n• En Olası Skorlar: ${topScores}\n\nModel güven seviyesi: %${prediction.confidencePct} (${prediction.confidenceLabel}). Veri eksikliği olan alanlarda güven otomatik olarak düşürülür.`;
  }

  if (q.includes('toto') || q.includes('kupon') || q.includes('öner')) {
    return `${label} için Toto Değerlendirmesi:\n\n• Öne Çıkan İstatistiksel Seçim: ${prediction.recommendedMarket} → ${prediction.recommendedPick}\n• Risk Seviyesi: ${prediction.riskLevel}\n• Çifte Şans Güvenliği: 1X %${prediction.doubleChance1X} · X2 %${prediction.doubleChanceX2}\n• Alternatif Gol Tercihi: ${prediction.over25Pct >= 55 ? `2.5 Üst (%${prediction.over25Pct})` : `2.5 Alt (%${prediction.under25Pct})`}\n\nUnutmayın: Toto Merkezinde oran veya kazanç garantisi sunulmaz; bu yalnızca olasılık bazlı bir risk yönetim önerisidir.`;
  }

  if (q.includes('sakat') || q.includes('kadro') || q.includes('ceza')) {
    return `${label} Kadro / Sakatlık Değerlendirmesi:\n\n• Ev sahibi ceza katsayısı: -%${Math.round(prediction.factors.injuryPenaltyHome * 100)}\n• Deplasman ceza katsayısı: -%${Math.round(prediction.factors.injuryPenaltyAway * 100)}\n\n${prediction.dataQualityNotes.length > 0 ? `Not: ${prediction.dataQualityNotes.join(' ')}` : 'Mevcut sakatlık kayıtları modele yansıtıldı.'}`;
  }

  // Default comprehensive match analysis
  return `${label} (${match.leagueName}) Kapsamlı Analiz:\n\n• Genel Eğilim: ${prediction.homeWinPct > prediction.awayWinPct ? `${match.homeTeam.name} (%${prediction.homeWinPct})` : `${match.awayTeam.name} (%${prediction.awayWinPct})`} olasılık olarak önde görünüyor. Beraberlik şansı %${prediction.drawPct}.\n• Gol Beklentisi: ${prediction.homeLambda.toFixed(2)} - ${prediction.awayLambda.toFixed(2)} xG (2.5 Üst %${prediction.over25Pct}, KG Var %${prediction.bttsYesPct}).\n• Risk Profili: ${prediction.riskLevel} (Güven: %${prediction.confidencePct}).\n• Öne Çıkan Tercih: ${prediction.recommendedMarket} — ${prediction.recommendedPick}.\n\nNot: Bu çıktı kural tabanlı istatistik motoru tarafından üretilmiştir; kesin sonuç taahhüdü değildir.`;
}

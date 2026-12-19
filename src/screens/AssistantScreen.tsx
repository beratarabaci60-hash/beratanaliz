import {ArrowLeft, Loader2, Send, User} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {api} from '../services/api.ts';
import type {
  AssistantMessage,
  MatchDetail,
  MatchSummary,
  PoissonPrediction,
} from '../types/match.ts';

const QUICK_PROMPTS = [
  'Bu maç hakkında analiz yap',
  'Poisson tahminini açıkla',
  'Toto için öneri ver',
  'Sakatlıkların etkisi nedir?',
];

export function AssistantScreen({
  contextMatch,
  contextPrediction,
  contextDetail,
  onClearContext,
  onBack,
}: {
  contextMatch: MatchSummary | null;
  contextPrediction: PoissonPrediction | null;
  contextDetail: MatchDetail | null;
  onClearContext: () => void;
  onBack: () => void;
}) {
  const [messages, setMessages] = useState<AssistantMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: contextMatch
        ? `Merhaba! ${contextMatch.homeTeam.name} - ${contextMatch.awayTeam.name} maçını analiz edebilir, Poisson tahminini açıklayabilir ve risk değerlendirmesi sunabilirim.`
        : 'Merhaba! Maçları analiz edebilir, Poisson tahminlerini açıklayabilir ve Toto stratejileri hakkında sorularını Türkçe yanıtlayabilirim.',
      timestamp: new Date().toLocaleTimeString('tr-TR', {hour: '2-digit', minute: '2-digit'}),
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [lastNote, setLastNote] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({behavior: 'smooth'});
  }, [messages, sending]);

  const sendQuestion = async (text: string) => {
    const clean = text.trim();
    if (!clean || sending) return;
    setInput('');
    setLastNote(null);

    const userMsg: AssistantMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: clean,
      timestamp: new Date().toLocaleTimeString('tr-TR', {hour: '2-digit', minute: '2-digit'}),
    };
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    try {
      const res = await api.askAssistant({
        question: clean,
        match: contextMatch,
        prediction: contextPrediction,
        detail: contextDetail,
      });
      if (res.note) setLastNote(res.note);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: res.reply,
          source: res.source,
          timestamp: new Date().toLocaleTimeString('tr-TR', {hour: '2-digit', minute: '2-digit'}),
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content:
            err instanceof Error
              ? `Şu anda yanıt üretilemedi: ${err.message}`
              : 'Bir bağlantı hatası oluştu. Lütfen tekrar deneyin.',
          timestamp: new Date().toLocaleTimeString('tr-TR', {hour: '2-digit', minute: '2-digit'}),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100dvh-140px)] lg:h-[calc(100dvh-110px)] max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/[0.08]">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/[0.08] bg-[#0e1511] px-3 text-sm text-zinc-200 hover:border-emerald-500/35"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Geri</span>
        </button>
        <h1 className="font-display text-lg font-bold text-white">Analiz Asistanı</h1>
        <div className="w-16" />
      </div>

      {/* Selected Match Context */}
      {contextMatch && (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs">
          <div className="truncate text-emerald-200">
            Bağlam: <strong className="text-white">{contextMatch.homeTeam.shortName} - {contextMatch.awayTeam.shortName}</strong> ({contextMatch.leagueName})
          </div>
          <button
            type="button"
            onClick={onClearContext}
            className="text-emerald-300 hover:text-white whitespace-nowrap shrink-0"
          >
            Kaldır
          </button>
        </div>
      )}

      {/* Scrollable Chat */}
      <div className="flex-1 overflow-y-auto py-4 space-y-4 no-scrollbar">
        {/* Visual Robot Hero matching Screen 6 */}
        <div className="relative overflow-hidden rounded-3xl border border-emerald-500/25 bg-[#050806] min-h-[168px] p-5 flex flex-col sm:flex-row items-center gap-5 shadow-[0_12px_40px_-22px_rgba(34,197,94,0.45)]">
          <div className="relative h-28 w-28 sm:h-32 sm:w-32 shrink-0">
            <img
              src="/src/assets/images/ai_assistant_bot_1797678836281.jpg"
              alt="TaktikAnaliz Asistanı"
              className="h-full w-full rounded-2xl object-cover"
            />
            <div className="absolute inset-0 rounded-2xl ring-1 ring-emerald-500/30 shadow-[0_0_24px_-6px_rgba(34,197,94,0.5)]" />
          </div>
          <div className="text-center sm:text-left">
            <h2 className="font-display text-xl font-bold text-white">Merhaba!</h2>
            <p className="mt-1 text-sm text-zinc-300 leading-relaxed">
              Maçları analiz edebilir, Poisson tahminlerini açıklayabilir ve Toto stratejileri hakkında sorularını Türkçe yanıtlayabilirim.
            </p>
          </div>
        </div>

        {/* Quick Prompt Chips */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => sendQuestion(prompt)}
              className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#0e1511] px-4 py-3 text-left text-sm text-zinc-200 transition hover:border-emerald-500/40 hover:bg-[#131e18]"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400 shrink-0">
                <User className="w-3.5 h-3.5" />
              </span>
              <span className="truncate">{prompt}</span>
            </button>
          ))}
        </div>

        {/* Messages */}
        <div className="space-y-3 pt-2">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-emerald-500 text-zinc-950 font-medium'
                    : 'taktik-surface text-zinc-100'
                }`}
              >
                {msg.content}
                <div
                  className={`mt-1.5 text-[10px] ${
                    msg.role === 'user' ? 'text-zinc-900/70' : 'text-zinc-500'
                  }`}
                >
                  {msg.timestamp}
                  {msg.source &&
                    ` · ${msg.source === 'gemini' ? 'Yapay Zekâ Destekli' : 'Kural Tabanlı Analiz'}`}
                </div>
              </div>
            </div>
          ))}
          {sending && (
            <div className="flex justify-start">
              <div className="taktik-surface flex items-center gap-2 rounded-2xl px-4 py-3 text-xs text-emerald-300">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Analiz hazırlanıyor...</span>
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {lastNote && (
          <p className="text-[11px] text-amber-300/80 text-center px-2">{lastNote}</p>
        )}
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendQuestion(input);
        }}
        className="pt-3 border-t border-white/[0.08] flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Sorunu yaz..."
          className="h-12 flex-1 rounded-2xl border border-white/[0.1] bg-[#0e1511] px-4 text-sm text-white placeholder:text-zinc-500 focus:border-emerald-500/50 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!input.trim() || sending}
          aria-label="Gönder"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500 text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-40"
        >
          <Send className="w-5 h-5" />
        </button>
      </form>
    </div>
  );
}

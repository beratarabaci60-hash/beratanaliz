import {ChevronLeft, ChevronRight} from 'lucide-react';

const DAY_NAMES = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
const MONTH_NAMES = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

export function DateSelectorStrip({
  selectedDate,
  onSelectDate,
}: {
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
}) {
  const days: Date[] = [];
  for (let offset = -3; offset <= 3; offset++) {
    const d = new Date(selectedDate);
    d.setDate(selectedDate.getDate() + offset);
    days.push(d);
  }

  const today = new Date();
  const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  const shiftDay = (delta: number) => {
    const next = new Date(selectedDate);
    next.setDate(selectedDate.getDate() + delta);
    onSelectDate(next);
  };

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => shiftDay(-1)}
        aria-label="Önceki gün"
        className="flex h-11 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.07] bg-[#0d1410] text-zinc-400 hover:border-emerald-500/30 hover:text-white transition"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>

      <div className="flex flex-1 items-center gap-1.5 overflow-x-auto no-scrollbar">
        {days.map((day) => {
          const active = isSameDay(day, selectedDate);
          const isToday = isSameDay(day, today);
          return (
            <button
              key={day.toISOString()}
              type="button"
              onClick={() => onSelectDate(day)}
              className={`flex min-w-[54px] flex-1 flex-col items-center justify-center rounded-xl py-2 px-1 transition whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-emerald-500 text-zinc-950 font-semibold shadow-sm shadow-emerald-500/20'
                  : 'border border-white/[0.06] bg-[#0d1410] text-zinc-300 hover:border-emerald-500/30'
              }`}
            >
              <span className={`text-[10px] ${active ? 'text-zinc-900 font-semibold' : 'text-zinc-500'}`}>
                {isToday ? 'Bugün' : DAY_NAMES[day.getDay()]}
              </span>
              <span className="font-mono tabular-nums text-sm font-bold leading-tight">
                {day.getDate()}
              </span>
              <span className={`text-[10px] ${active ? 'text-zinc-900/80' : 'text-zinc-500'}`}>
                {MONTH_NAMES[day.getMonth()]}
              </span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => shiftDay(1)}
        aria-label="Sonraki gün"
        className="flex h-11 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.07] bg-[#0d1410] text-zinc-400 hover:border-emerald-500/30 hover:text-white transition"
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
}

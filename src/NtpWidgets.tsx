import React, { useState } from 'react';
import { Activity, ChevronDown, Clock, Cpu, HardDrive, Layers, StickyNote } from 'lucide-react';
import { Favicon, hostOf, loadJson } from './shared';

export function ClockWidget({ now, style }: { now: Date; style: string }) {
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const dateStr = now.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase();

  if (style === 'analog') {
    const secDeg = now.getSeconds() * 6;
    const minDeg = now.getMinutes() * 6 + now.getSeconds() * 0.1;
    const hrDeg = (now.getHours() % 12) * 30 + now.getMinutes() * 0.5;
    return (
      <div className="flex flex-col items-center">
        <svg viewBox="0 0 120 120" className="w-28 h-28 drop-shadow-[0_0_16px_rgba(0,0,0,0.6)]">
          <circle cx="60" cy="60" r="54" fill="rgba(12,12,18,0.75)" stroke="var(--a)" strokeOpacity="0.55" strokeWidth="2" />
          {Array.from({ length: 12 }).map((_, i) => (
            <line key={i} x1="60" y1="11" x2="60" y2={i % 3 === 0 ? '18' : '15'} stroke="rgba(255,255,255,0.45)" strokeWidth={i % 3 === 0 ? '2' : '1'} transform={`rotate(${i * 30} 60 60)`} />
          ))}
          <line x1="60" y1="60" x2="60" y2="30" stroke="#fff" strokeWidth="3" strokeLinecap="round" transform={`rotate(${hrDeg} 60 60)`} />
          <line x1="60" y1="60" x2="60" y2="20" stroke="#e4e4e7" strokeWidth="2" strokeLinecap="round" transform={`rotate(${minDeg} 60 60)`} />
          <line x1="60" y1="68" x2="60" y2="16" stroke="var(--a)" strokeWidth="1.4" strokeLinecap="round" transform={`rotate(${secDeg} 60 60)`} />
          <circle cx="60" cy="60" r="3.5" fill="var(--a)" />
        </svg>
        <div className="text-[10px] tracking-[0.2em] text-zinc-400 mt-2">{dateStr}</div>
      </div>
    );
  }

  if (style === 'vertical') {
    return (
      <div className="flex flex-col items-center leading-none">
        <div className="text-6xl font-black tracking-tight text-white tabular-nums">{hh}</div>
        <div className="text-6xl font-light tracking-tight text-(--a) tabular-nums -mt-1">{mm}</div>
        <div className="text-[10px] tracking-[0.22em] text-zinc-400 mt-2">{dateStr}</div>
      </div>
    );
  }

  if (style === 'terminal') {
    const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const dow = now.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
    return (
      <div className="font-mono text-center">
        <div className="text-4xl font-bold text-white tracking-wider tabular-nums">
          <span className="text-(--a)">[</span> {hh}:{mm}:{ss} <span className="text-(--a)">]</span>
        </div>
        <div className="text-[11px] text-zinc-400 mt-1.5 tracking-widest">{iso} // {dow}</div>
      </div>
    );
  }

  const h = now.getHours();
  const greet = h < 6 ? 'ДОБРОЙ НОЧИ' : h < 12 ? 'ДОБРОЕ УТРО' : h < 18 ? 'ДОБРЫЙ ДЕНЬ' : 'ДОБРЫЙ ВЕЧЕР';
  const timeText = style === 'seconds' ? `${hh}:${mm}:${ss}` : `${hh}:${mm}`;

  return (
    <div className="text-center">
      {style === 'greeting' && <div className="text-[11px] tracking-[0.28em] text-(--a) font-semibold mb-1">{greet}</div>}
      <div className={`text-6xl tracking-tight text-white tabular-nums ${style === 'thin' ? 'font-extralight' : 'font-bold'} ${style === 'neon' ? 'drop-shadow-[0_0_24px_var(--a)]' : ''}`}>
        {timeText}
      </div>
      <div className="text-[11px] tracking-[0.24em] text-zinc-400 mt-2">{dateStr}</div>
    </div>
  );
}

export function RingGauge({ pct, label, sub }: { pct: number; label: string; sub: string }) {
  const r = 21;
  const circ = 2 * Math.PI * r;
  const off = circ - (Math.min(100, Math.max(0, pct)) / 100) * circ;
  return (
    <div className="flex items-center gap-2.5">
      <svg viewBox="0 0 52 52" className="w-12 h-12 shrink-0 -rotate-90">
        <circle cx="26" cy="26" r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="4.5" />
        <circle cx="26" cy="26" r={r} fill="none" stroke="var(--a)" strokeWidth="4.5" strokeDasharray={circ} strokeDashoffset={off} strokeLinecap="round" className="transition-all duration-700" />
      </svg>
      <div className="min-w-0">
        <div className="text-xs font-semibold text-white tabular-nums">{pct}%</div>
        <div className="text-[10px] text-zinc-400 truncate">{label}</div>
        <div className="text-[9px] text-zinc-500 truncate">{sub}</div>
      </div>
    </div>
  );
}

export const NotesWidget = React.memo(function NotesWidget({ cardStyle, disabled }: { cardStyle: React.CSSProperties; disabled: boolean }) {
  const [note, setNote] = useState(() => localStorage.getItem('enzli.ntp_note') || '');
  return (
    <div style={cardStyle} className="w-64 p-3 rounded-xl backdrop-blur-md border border-zinc-800/80 space-y-1.5">
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-300">
        <StickyNote className="w-3.5 h-3.5 text-(--a)" /> Быстрые заметки
      </div>
      <textarea
        disabled={disabled}
        value={note}
        onChange={e => { setNote(e.target.value); localStorage.setItem('enzli.ntp_note', e.target.value); }}
        placeholder="Запишите идею или задачу..."
        rows={3}
        className="w-full bg-transparent text-xs text-zinc-200 placeholder:text-zinc-600 outline-none resize-none leading-relaxed"
      />
    </div>
  );
});

export const RecentWidget = React.memo(function RecentWidget({ cardStyle, onOpen, disabled }: { cardStyle: React.CSSProperties; onOpen: (u: string) => void; disabled: boolean }) {
  const items = loadJson<any[]>('enzli.history', []).slice(0, 4);
  return (
    <div style={cardStyle} className="w-64 p-3 rounded-xl backdrop-blur-md border border-zinc-800/80 space-y-2">
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-300">
        <Clock className="w-3.5 h-3.5 text-(--a)" /> Недавние сайты
      </div>
      {items.length === 0 ? (
        <div className="text-[11px] text-zinc-500 py-2">История пока пуста</div>
      ) : (
        <div className="space-y-1">
          {items.map((h, i) => (
            <button
              key={`${h.url}-${i}`}
              type="button"
              onClick={() => !disabled && onOpen(h.url)}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/5 text-left cursor-pointer transition"
            >
              <Favicon url={h.url} className="w-3.5 h-3.5 shrink-0" />
              <span className="text-xs text-zinc-300 truncate">{h.title || hostOf(h.url)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
});
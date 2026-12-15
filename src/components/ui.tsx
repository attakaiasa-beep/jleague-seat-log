"use client";

import { useEffect, type ReactNode } from "react";
import { T, WEATHER_ICON, WEATHER_TONE } from "@/lib/master-data";
import type { Weather } from "@/lib/types";
import { Icon } from "./icon";

/** 背景色に対して読みやすい文字色 */
export function textOn(hex: string) {
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62 ? '#111111' : '#ffffff';
}

export function Stars({ v, s = 16, onChange }: { v: number; s?: number; onChange?: (v: number) => void }) {
  return (
    <div className="flex items-center gap-0.5" role={onChange ? 'radiogroup' : undefined} aria-label={`見やすさ ${v} / 5`}>
      {[1, 2, 3, 4, 5].map(i => onChange ? (
        <button key={i} type="button" onClick={() => onChange(i)} aria-label={`${i}つ星`} role="radio" aria-checked={v === i}
          className="w-11 h-11 grid place-items-center rounded-lg active:scale-90 transition">
          <Icon n="star" s={30} fill={i <= v ? '#f5b301' : 'none'} className={i <= v ? 'text-amber-500' : 'text-slate-300'} />
        </button>
      ) : (
        <Icon key={i} n="star" s={s} fill={i <= v ? '#f5b301' : 'none'} className={i <= v ? 'text-amber-500' : 'text-slate-300'} />
      ))}
    </div>
  );
}

type Opt = string | { readonly k: string };
type KeyOf<O extends Opt> = O extends { readonly k: infer K } ? K : O;

export function Seg<O extends Opt>({ options, value, onChange, render, cols }: {
  options: readonly O[]; value: string; onChange: (v: KeyOf<O>) => void; render?: (o: O, on: boolean) => ReactNode; cols?: number;
}) {
  return (
    <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${cols || options.length}, minmax(0,1fr))` }}>
      {options.map(o => {
        const k = (typeof o === "string" ? o : o.k) as KeyOf<O> & string;
        const on = value === k;
        return (
          <button key={k} type="button" onClick={() => onChange(k)} aria-pressed={on}
            className={`min-h-[44px] px-2 rounded-xl text-[14px] font-bold border-2 transition ${on ? 'bg-[#0f3d2e] text-white border-[#0f3d2e]' : 'bg-white text-slate-700 border-slate-200'}`}>
            {render ? render(o, on) : k}
          </button>
        );
      })}
    </div>
  );
}

export function TeamChip({ id }: { id: string }) {
  const t = T[id];
  return (
    <span className={`inline-flex items-center gap-1.5 font-bold text-sm`}>
      <span className="inline-flex w-3 h-4 rounded-xs overflow-hidden shrink-0" aria-hidden="true">
        <span className="w-1/2" style={{ background: t.c1 }} /><span className="w-1/2" style={{ background: t.c2 }} />
      </span>
      {t.short}
    </span>
  );
}

export function Sheet({ open, onClose, title, children, dark }: { open: boolean; onClose: () => void; title: string; children: ReactNode; dark?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className={`relative w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl p-5 pb-8 ${dark ? 'bg-[#0b0f14] text-white' : 'bg-white'}`}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-black">{title}</h2>
          <button onClick={onClose} className={`w-11 h-11 grid place-items-center rounded-full ${dark ? 'bg-white/10' : 'bg-slate-100'}`} aria-label="閉じる"><Icon n="x" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function WeatherChip({ w, small }: { w: Weather; small?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full font-bold ${small ? 'px-2 py-0.5 text-[12px]' : 'px-2.5 py-1 text-[13px]'} ${WEATHER_TONE[w]}`}>
      <Icon n={WEATHER_ICON[w]} s={small ? 12 : 14} /><span className="sr-only">天気：</span>{w}
    </span>
  );
}

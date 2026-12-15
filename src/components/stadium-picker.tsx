"use client";

import { useState } from "react";
import { LEAGUE_TABS, OTHER, clubLabel, stadiumsOf } from "@/lib/master-data";
import type { League, NewVenue, StadiumMap } from "@/lib/types";
import { Icon } from "./icon";

/** スタジアム選択で「新しい会場を入力する」を表す値 */
export const NEW_VENUE = "__new";

type Props = {
  stadiums: StadiumMap;
  value: string;
  onChange: (id: string) => void;
  id?: string;
  dark?: boolean;
  /** 渡すと「その他」で新しい会場を入力できる */
  venue?: { value: NewVenue; onChange: (v: NewVenue) => void };
};

export function StadiumPicker({ stadiums, value, onChange, id, dark, venue }: Props) {
  // 会場が1件もないリーグを開いたときだけ、選択中の会場と違うタブを表示する
  const [emptyLg, setEmptyLg] = useState<League | null>(null);
  const lg = emptyLg ?? (value === NEW_VENUE ? OTHER : stadiums[value]?.league ?? "J1");
  const list = stadiumsOf(stadiums, lg).sort((a, b) => Number(a.custom) - Number(b.custom));
  const select = (v: string) => {
    setEmptyLg(null);
    onChange(v);
  };
  const pick = (l: League) => {
    if (stadiums[value]?.league === l) return setEmptyLg(null);
    const first = stadiumsOf(stadiums, l)[0];
    if (first) select(first.id);
    else if (venue) select(NEW_VENUE);
    else setEmptyLg(l);
  };
  const chip = (on: boolean) => dark
    ? (on ? 'bg-[#ffd60a] text-black' : 'bg-white/10 text-white/80')
    : (on ? 'bg-[#0f3d2e] text-white' : 'bg-slate-100 text-slate-600');
  const selCls = dark
    ? 'w-full appearance-none bg-white/10 border-2 border-white/25 rounded-2xl pl-4 pr-10 py-3 text-[18px] font-black text-white'
    : 'w-full appearance-none bg-slate-50 border-2 border-slate-200 rounded-xl pl-3 pr-9 py-2.5 font-bold';
  return (
    <div>
      <div className="grid grid-cols-4 gap-1.5 mb-2" role="group" aria-label="リーグで絞り込み">
        {LEAGUE_TABS.map(l => (
          <button key={l} type="button" onClick={() => pick(l)} aria-pressed={lg === l}
            className={`min-h-[40px] rounded-xl text-[14px] font-black ${chip(lg === l)}`}>
            {l}<span className="num font-semibold opacity-70 text-[12px] ml-1">{stadiumsOf(stadiums, l).length}</span>
          </button>
        ))}
      </div>
      <div className="relative">
        <select id={id} value={value} onChange={e => select(e.target.value)} className={selCls} aria-label="スタジアム">
          {list.map(s => <option key={s.id} value={s.id} className="text-black">{s.name}{s.venueGroup ? "" : `（${clubLabel(s)}）`}</option>)}
          {lg === OTHER && venue && <option value={NEW_VENUE} className="text-black">＋ 新しい会場を入力する</option>}
          {list.length === 0 && !venue && <option value="" className="text-black">会場がありません</option>}
        </select>
        <Icon n="chev" className={`absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none ${dark ? '' : 'text-slate-500'}`} />
      </div>
      {venue && value === NEW_VENUE && (
        <div className="mt-2 grid gap-2 bg-amber-50 border-2 border-amber-200 rounded-xl p-3">
          <p className="text-[12px] font-bold text-amber-900">ホームスタジアム以外の会場（天皇杯・ルヴァン杯・代替開催など）</p>
          <input value={venue.value.name} onChange={e => venue.onChange({ ...venue.value, name: e.target.value.slice(0, 40) })} placeholder="会場名（例：ユニバー記念競技場）"
            className="w-full bg-white border-2 border-slate-200 rounded-xl px-3 py-2.5 font-bold" aria-label="会場名" />
          <input value={venue.value.pref} onChange={e => venue.onChange({ ...venue.value, pref: e.target.value.slice(0, 30) })} placeholder="所在地（任意・例：兵庫・神戸市）"
            className="w-full bg-white border-2 border-slate-200 rounded-xl px-3 py-2.5" aria-label="所在地" />
          <p className="text-[12px] text-amber-900/80">登録した会場は「その他」に追加され、座席レビューも閲覧できるようになります。</p>
        </div>
      )}
    </div>
  );
}

"use client";

import { fmtDate, type Stats } from "@/lib/stats";
import { NEUTRAL, R, T, venueName } from "@/lib/master-data";
import { seatPlace } from "@/lib/seat-categories";
import type { StadiumMap, WatchLog } from "@/lib/types";
import { Icon } from "./icon";
import { Stars } from "./ui";

export function ShareCard({ log, stats, myTeam, stadiums }: { log: WatchLog; stats: Stats; myTeam: string; stadiums: StadiumMap }) {
  const h = T[log.home], a = T[log.away], st = stadiums[log.stadiumId], me = T[myTeam], r = log.result ? R[log.result] : null;
  return (
    <div className="relative aspect-square w-full rounded-2xl overflow-hidden text-white select-none" style={{ background: '#0b0f14' }}>
      <div className="absolute inset-0" style={{ background: `linear-gradient(135deg, ${h.c1} 0 48%, transparent 48% 52%, ${a.c1} 52% 100%)`, opacity: .9 }} />
      <div className="absolute inset-0" style={{ background: 'radial-gradient(circle at 50% 50%, rgba(0,0,0,.55), rgba(0,0,0,.15) 70%)' }} />
      <div className="relative h-full flex flex-col p-[6%]">
        <div className="flex justify-between items-start text-[12px] font-bold">
          <span className="bg-black/40 rounded-full px-2.5 py-1">{fmtDate(log.date)}</span>
          <span className="bg-black/40 rounded-full px-2.5 py-1 flex items-center gap-1"><Icon n="pin" s={12} />{venueName(st)}</span>
        </div>
        <div className="flex-1 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 text-center">
          <div><p className="text-[12px] opacity-80">HOME</p><p className="text-[22px] font-black leading-tight">{h.short}</p></div>
          <div>
            <p className="num text-[64px] font-extrabold leading-none tracking-tight">{log.hs}<span className="opacity-60 mx-1">-</span>{log.as}</p>
            <span className="inline-block mt-1 px-3 py-0.5 rounded-full text-[15px] font-black" style={{ background: (r ?? NEUTRAL).c }}>{r ? `${me.short} ${r.label}` : "中立観戦"}</span>
          </div>
          <div><p className="text-[12px] opacity-80">AWAY</p><p className="text-[22px] font-black leading-tight">{a.short}</p></div>
        </div>
        {log.impressions && (
          <p className="mb-2 bg-black/45 rounded-xl px-2.5 py-1.5"><span className="text-[12px] leading-snug line-clamp-2 break-words">{log.impressions}</span></p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <div className="bg-black/45 rounded-xl p-2.5">
            <p className="text-[11px] opacity-80">観戦勝率</p>
            <p className="num text-[30px] font-extrabold leading-none text-[#ffd60a]">{stats.rate ?? "–"}<span className="text-[15px]">%</span></p>
            <p className="text-[11px] opacity-80 mt-0.5">{stats.w}勝{stats.d}分{stats.l}敗 / {stats.venueCount}会場制覇</p>
          </div>
          <div className="bg-black/45 rounded-xl p-2.5">
            <p className="text-[11px] opacity-80">座席評価</p>
            <div className="mt-1"><Stars v={log.view} s={15} /></div>
            <p className="text-[11px] opacity-90 mt-1 leading-tight">{seatPlace(log)}<br />{log.roof}・ピッチ{log.distance}</p>
          </div>
        </div>
        <p className="text-[10px] opacity-70 text-right mt-2 font-bold">MY MATCHDAY LOG</p>
      </div>
    </div>
  );
}

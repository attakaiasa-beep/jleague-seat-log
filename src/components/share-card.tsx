"use client";

import type { CSSProperties } from "react";
import { ROOF_ICON, T, venueName } from "@/lib/master-data";
import { isRoughSeat, seatPlace } from "@/lib/seat-categories";
import { fmtDate } from "@/lib/stats";
import type { Area, StadiumMap, WatchLog } from "@/lib/types";
import { Icon, type IconName } from "./icon";
import { textOn } from "./ui";

// 寸法はすべて cqw（カード幅の1%）で持ち、どの画面幅でも同じ見た目の 16:9 にする。
// 実際の入場券と誤認される要素（QR・バーコード・番号・価格など）と、公式エンブレム・ロゴは載せないこと。

const INK = "#1c1a17";
const SPLIT = 70; // ミシン目の位置（%）
const NOTCH = 2.6; // 切り欠きの半径（cqw）

const notch = (y: string) => `radial-gradient(circle ${NOTCH}cqw at ${SPLIT}% ${y}, transparent 97%, #000)`;
/** 上下の切り欠きを、上半分と下半分のマスクに分けて抜く */
const MASK: CSSProperties = {
  maskImage: `${notch("0%")}, ${notch("100%")}`,
  maskSize: "100% 50.5%",
  maskPosition: "top, bottom",
  maskRepeat: "no-repeat",
};

/** 幅 width（cqw）に lines 行で収まる文字サイズ。base より大きくはしない */
function fit(text: string, base: number, width: number, lines = 1) {
  const em = [...text].reduce((n, c) => n + (/[ -~]/.test(c) ? 0.62 : 1), 0);
  // 複数行では行末に端数が余るので、1行につき1文字ぶん余裕をみる
  return `${Math.min(base, (width * lines) / (em + (lines > 1 ? lines : 0)))}cqw`;
}

/** 座席の位置。向きは「座席を探す」の俯瞰図と同じ（下がメイン、左がホーム側） */
function SeatMap({ area, color }: { area: Area; color: string }) {
  const stands: [Area, string][] = [
    ["バック", "M12 2H52L48 8H16Z"],
    ["メイン", "M16 36H48L52 42H12Z"],
    ["ホームゴール裏", "M2 9L9 12V32L2 35Z"],
    ["ビジターゴール裏", "M62 9L55 12V32L62 35Z"],
  ];
  return (
    <svg viewBox="0 0 64 44" className="w-[14.5cqw]" role="img" aria-label={`座席の位置：${area}`}>
      {stands.map(([a, d]) => (
        <path key={a} d={d} fill={a === area ? color : "#e6dcc6"} stroke={a === area ? INK : "#cbbfa5"} strokeWidth={a === area ? 1.2 : 0.6} strokeLinejoin="round" />
      ))}
      <g fill="none" stroke="#8d8471" strokeWidth="0.8">
        <rect x="12" y="11" width="40" height="22" />
        <path d="M32 11V33M12 16.5H17V27.5H12M52 16.5H47V27.5H52" />
        <circle cx="32" cy="22" r="4" />
      </g>
    </svg>
  );
}

function Club({ id, side, width }: { id: string; side: "HOME" | "AWAY"; width: number }) {
  const t = T[id];
  return (
    <div className="text-center">
      <p className="num text-[2.2cqw] font-semibold leading-none tracking-[.18em] opacity-60">{side}</p>
      <p className="mt-[1cqw] whitespace-nowrap font-black leading-tight" style={{ fontSize: fit(t.short, 5.6, width) }}>{t.short}</p>
      <span className="mx-auto mt-[.8cqw] flex h-[1cqw] w-[10cqw] overflow-hidden rounded-full" aria-hidden="true">
        <span className="flex-1" style={{ background: t.c1 }} /><span className="flex-1" style={{ background: t.c2 }} />
      </span>
    </div>
  );
}

function Rating({ icon, children }: { icon: IconName; children: string }) {
  return (
    <span className="inline-flex items-center gap-[.5cqw] whitespace-nowrap rounded-full bg-[#1c1a17]/8 px-[1.2cqw] py-[.5cqw] text-[2.1cqw] font-bold leading-none">
      <Icon n={icon} className="size-[2.3cqw]" />{children}
    </span>
  );
}

export function ShareCard({ log, stadiums }: { log: WatchLog; stadiums: StadiumMap }) {
  const home = T[log.home], away = T[log.away];
  const venue = venueName(stadiums[log.stadiumId]);
  // リーグをまたぐ対戦（カップ戦など）は、リーグ区分を出さない
  const league = home.league === away.league ? home.league : null;
  const seat = log.seatCategory ?? seatPlace(log);
  const accent = { background: home.c1, color: textOn(home.c1) };
  // 2桁のスコアは幅を取るので、数字を小さくしてクラブ名の場所を残す
  const digits = `${log.hs}${log.as}`.length;
  const scoreSize = (log.impressions ? 14 : 17) - (digits - 2) * 1.5;
  const nameWidth = (58 - scoreSize * (digits * 0.46 + 0.25)) / 2;
  const score = (v: number, color: string) => <span style={{ textShadow: `.55cqw .55cqw 0 ${color}` }}>{v}</span>;

  return (
    <div className="@container w-full select-none">
      <div className="relative flex aspect-video w-full overflow-hidden rounded-[2.4cqw] leading-normal"
        style={{ ...MASK, color: INK, background: "repeating-linear-gradient(115deg, rgba(120,90,40,.035) 0 1px, transparent 1px 4px), linear-gradient(135deg, #fdf9ef, #f6eedb)" }}>

        {/* 左：試合 */}
        <div className="flex flex-col" style={{ width: `${SPLIT}%` }}>
          <div className="flex items-center justify-between pl-[3.5cqw] pr-[5cqw] h-[5.6cqw] shrink-0" style={{ ...accent, borderBottom: `.8cqw solid ${home.c2}` }}>
            <span className="num text-[2.7cqw] font-extrabold leading-none tracking-[.2em]">MATCHDAY MEMORY</span>
            <span className="text-[2cqw] font-bold leading-none">観戦の記念</span>
          </div>
          <div className="flex min-h-0 flex-1 flex-col px-[3.5cqw] pt-[2.2cqw] pb-[2.6cqw]">
            <div className="flex items-center gap-[1.6cqw]">
              <span className="num text-[4.2cqw] font-extrabold leading-none">{fmtDate(log.date)}</span>
              {league && <span className="num rounded-[.8cqw] px-[1.5cqw] py-[.6cqw] text-[2.6cqw] font-extrabold leading-none" style={accent}>{league}</span>}
            </div>
            <p className="mt-[1.1cqw] flex items-center gap-[.7cqw] whitespace-nowrap font-bold leading-tight" style={{ fontSize: fit(venue, 2.9, 58) }}>
              <Icon n="pin" className="size-[2.7cqw] shrink-0" />{venue}
            </p>

            <div className="grid flex-1 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-[1.5cqw]">
              <Club id={log.home} side="HOME" width={nameWidth} />
              <p className="num flex items-center gap-[1.6cqw] whitespace-nowrap font-extrabold leading-none" style={{ fontSize: `${scoreSize}cqw` }}>
                {score(log.hs, home.c1)}<span className="text-[.5em] opacity-40">-</span>{score(log.as, away.c1)}
              </p>
              <Club id={log.away} side="AWAY" width={nameWidth} />
            </div>

            {log.impressions && (
              <div className="flex gap-[1.4cqw] rounded-r-[1cqw] bg-[#1c1a17]/5 py-[1.1cqw] pl-[1.4cqw] pr-[1.6cqw]" style={{ borderLeft: `.7cqw solid ${home.c1}` }}>
                <span className="h-[3cqw] font-serif text-[6cqw] font-bold leading-[.9] opacity-35" aria-hidden="true">“</span>
                <p className="line-clamp-2 flex-1 break-words text-[2.6cqw] font-medium leading-[1.45]">{log.impressions}</p>
              </div>
            )}
          </div>
        </div>

        {/* ミシン目 */}
        <div className="absolute border-l-[.45cqw] border-dashed border-[#1c1a17]/35" style={{ left: `${SPLIT}%`, top: `${NOTCH + 1}cqw`, bottom: `${NOTCH + 1}cqw` }} aria-hidden="true" />

        {/* 右：座席 */}
        <div className="flex flex-1 flex-col items-center bg-[#b4925a]/8 px-[2.2cqw] pt-[2.8cqw] pb-[1.8cqw] text-center">
          <p className="num text-[3.6cqw] font-extrabold leading-none tracking-[.16em]">SEAT PASS</p>
          <div className="mt-[1.6cqw]"><SeatMap area={log.area} color={home.c1} /></div>

          <div className="flex w-full flex-1 flex-col justify-center">
            <p className="flex min-h-[8cqw] items-center justify-center rounded-[1.2cqw] border-[.45cqw] bg-white px-[1cqw] py-[1cqw] font-black leading-[1.25]"
              style={{ borderColor: INK, boxShadow: `.6cqw .6cqw 0 ${home.c1}`, fontSize: fit(seat, 2.9, 22, 3) }}>
              <span className="break-words">{seat.split(/ |(?=（)|(?<=・)/).map((t, i) => <span key={i} className="inline-block text-balance">{t}</span>)}</span>
            </p>
            {log.seatCategory && !isRoughSeat(log) && <p className="mt-[1.3cqw] whitespace-nowrap font-bold leading-none opacity-70" style={{ fontSize: fit(seatPlace(log), 2.1, 25) }}>{seatPlace(log)}</p>}
          </div>

          <div className="flex flex-wrap justify-center gap-[.8cqw]">
            <span className="flex w-full items-center justify-center gap-[.4cqw] text-[2.1cqw] font-bold leading-none" role="img" aria-label={`見やすさ ${log.view} / 5`}>
              見やすさ{[1, 2, 3, 4, 5].map(i => <Icon key={i} n="star" className="size-[2.4cqw] text-[#b7791f]" fill={i <= log.view ? "#f5b301" : "none"} />)}
            </span>
            <Rating icon={ROOF_ICON[log.roof]}>{log.roof}</Rating>
            <Rating icon="dist">{`ピッチ${log.distance}`}</Rating>
          </div>
          <p className="num mt-[1.8cqw] whitespace-nowrap text-[1.7cqw] font-semibold leading-[1.25] tracking-[.06em] opacity-60">J-LEAGUE SEAT LOG<br />(UNOFFICIAL FAN APP)</p>
        </div>
      </div>
    </div>
  );
}

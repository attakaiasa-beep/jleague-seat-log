import { textOn } from "./color";
import { ROOF_ICON, T, venueName } from "./master-data";
import { isRoughSeat, seatPlace } from "./seat-categories";
import { fmtDate } from "./stats";
import type { Area, Stadium, WatchLog } from "./types";

// シェア用カード（記念チケット半券風）を Canvas に描いて PNG にする。
// HTML を画像に変換する方式は、iOS Safari で文字が欠けたり影や角丸が崩れたりするので使わない。
// 実際の入場券と誤認される要素（QR・読み取れるバーコード・番号・価格など）と、公式エンブレム・ロゴは載せないこと。

export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 675;
const SPLIT = 840; // ミシン目の位置（左右 7:3）
const NOTCH = 31; // 切り欠きの半径
const PAD = 42;

const INK = "#1c1a17";
export const MUTED = "rgba(28,26,23,.62)";
const TINT = "rgba(28,26,23,.07)";
const BACKDROP = "#0b0f14"; // 角と切り欠きの色。透明にすると、投稿先によって白や黒に変わってしまう

export type Ctx = CanvasRenderingContext2D;

// ---------- 文字 ----------

/** jp: 日本語も入る本文用 / num: 英数字だけの見出し・数字用 */
type Face = "jp" | "num";
export type TextStyle = { size: number; weight: number; face?: Face; color?: string; align?: "left" | "center" | "right"; tracking?: number };

function family(face: Face) {
  const css = getComputedStyle(document.documentElement);
  const get = (k: string) => css.getPropertyValue(k).trim();
  return [face === "num" && get("--font-barlow"), get("--font-zen-kaku"), "sans-serif"].filter(Boolean).join(",");
}
const fontOf = ({ size, weight, face = "jp" }: TextStyle) => `${weight} ${size}px ${family(face)}`;

export const graphemes = (s: string) => [...new Intl.Segmenter("ja", { granularity: "grapheme" }).segment(s)].map((x) => x.segment);

export function widthOf(c: Ctx, s: string, st: TextStyle) {
  c.font = fontOf(st);
  return c.measureText(s).width + (st.tracking ?? 0) * Math.max(0, graphemes(s).length - 1);
}
/** cy は文字の上下中央 */
export function text(c: Ctx, s: string, x: number, cy: number, st: TextStyle) {
  const w = widthOf(c, s, st);
  const left = st.align === "center" ? x - w / 2 : st.align === "right" ? x - w : x;
  const y = cy + st.size * (st.face === "num" ? 0.35 : 0.38);
  c.fillStyle = st.color ?? INK;
  c.textAlign = "left";
  if (!st.tracking) return c.fillText(s, left, y);
  let at = left; // ctx.letterSpacing は未対応の Safari があるので、1文字ずつ置く
  for (const ch of graphemes(s)) {
    c.fillText(ch, at, y);
    at += c.measureText(ch).width + st.tracking;
  }
}
/** width に収まるところまで文字を小さくする */
export function shrink(c: Ctx, s: string, st: TextStyle, width: number): TextStyle {
  const w = widthOf(c, s, st);
  return w > width ? { ...st, size: (st.size * width) / w } : st;
}

/** width に収まらないときは末尾を「…」にして1行に収める */
export function ellipsis(c: Ctx, s: string, st: TextStyle, width: number) {
  if (widthOf(c, s, st) <= width) return s;
  const g = graphemes(s);
  while (g.length && widthOf(c, g.join("") + "…", st) > width) g.pop();
  return g.join("").trimEnd() + "…";
}

const NO_HEAD = /^[、。，．,.!?！？）」』】・ー〜…ぁぃぅぇぉっゃゅょァィゥェォッャュョ]/;
const LATIN = /^[A-Za-z0-9'’-]$/;
function wrap(c: Ctx, s: string, st: TextStyle, width: number): string[] {
  const lines: string[] = [];
  let line: string[] = [];
  for (const ch of graphemes(s.replace(/\s+/g, " ").trim())) {
    if (line.length && widthOf(c, line.join("") + ch, st) > width) {
      // 英単語の途中と、行頭に置けない文字の前では改行しない。戻りすぎるときは諦めてそこで切る
      let cut = line.length;
      const next = (i: number) => line[i] ?? ch;
      while (cut > 0 && (NO_HEAD.test(next(cut)) || (LATIN.test(next(cut)) && LATIN.test(line[cut - 1])))) cut--;
      if (cut < line.length / 2) cut = line.length;
      lines.push(line.slice(0, cut).join("").trimEnd());
      line = line.slice(cut);
    }
    if (line.length || ch !== " ") line.push(ch);
  }
  if (line.length) lines.push(line.join(""));
  return lines;
}
function clamp(c: Ctx, s: string, st: TextStyle, width: number, max: number) {
  const lines = wrap(c, s, st, width);
  if (lines.length <= max) return lines;
  const last = graphemes(lines[max - 1]);
  while (last.length && widthOf(c, last.join("") + "…", st) > width) last.pop();
  return [...lines.slice(0, max - 1), last.join("") + "…"];
}

/** 席名を3行以内に収める。できるだけ「スタンド名／階」「席種／（補足）」の切れ目で改行する */
function seatLines(c: Ctx, seat: string, width: number) {
  const parts = seat.match(/（[^（]*|[^（ ・]+[ ・]*|[ ・]+/g) ?? [seat];
  for (let size = 38; size >= 25; size--) {
    const st: TextStyle = { size, weight: 900 };
    const lines: string[] = [];
    for (const p of parts) {
      const joined = (lines.at(-1) ?? "") + p;
      if (lines.length && widthOf(c, joined.trimEnd(), st) <= width) lines[lines.length - 1] = joined;
      else lines.push(p);
    }
    if (lines.length <= 3 && lines.every((l) => widthOf(c, l.trimEnd(), st) <= width)) return { size, lines: lines.map((l) => l.trim()) };
  }
  for (let size = 28; ; size--) {
    const lines = wrap(c, seat, { size, weight: 900 }, width);
    if (lines.length <= 3 || size <= 12) return { size, lines };
  }
}

// ---------- 図形 ----------

export function box(c: Ctx, x: number, y: number, w: number, h: number, r: number | number[], fill: string) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
}

// lucide のアイコン（24×24）。画面側の icon.tsx と同じもの
const ICONS = {
  pin: "M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0M15 10a3 3 0 1 1-6 0a3 3 0 1 1 6 0",
  star: "M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z",
  umbrella: "M12 13v7a2 2 0 0 0 4 0M12 2v2M20.992 13a1 1 0 0 0 .97-1.274 10.284 10.284 0 0 0-19.923 0A1 1 0 0 0 3 13z",
  rain: "M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242M16 14v6M8 14v6M12 16v6",
  wind: "M12.8 19.6A2 2 0 1 0 14 16H2M17.5 8a2.5 2.5 0 1 1 2 4H2M9.8 4.4A2 2 0 1 1 11 8H2",
  dist: "m18 8 4 4-4 4M2 12h20m-16-4-4 4 4 4",
  // スタジアム（すり鉢と屋根の旗）。lucide には無いので自作
  stadium: "M2 10a10 4 0 1 0 20 0a10 4 0 1 0-20 0M2 10v5a10 4 0 0 0 20 0v-5M7 10a5 1.6 0 1 0 10 0a5 1.6 0 1 0-10 0M6 6.6V3l2.5 1L6 5M18 6.6V3l2.5 1L18 5M12 6V2.5l2.5 1L12 4.5",
};
export function icon(c: Ctx, name: keyof typeof ICONS, x: number, cy: number, size: number, color = INK, fill?: string) {
  const path = new Path2D(ICONS[name]);
  c.save();
  c.translate(x, cy - size / 2);
  c.scale(size / 24, size / 24);
  if (fill) {
    c.fillStyle = fill;
    c.fill(path);
  }
  c.strokeStyle = color;
  c.lineWidth = 2;
  c.lineCap = c.lineJoin = "round";
  c.stroke(path);
  c.restore();
}

/** 座席の位置（64×44 を拡大）。向きは「座席を探す」の俯瞰図と同じで、下がメイン、左がホーム側 */
function seatMap(c: Ctx, cx: number, y: number, width: number, area: Area, color: string) {
  const stands: [Area, string][] = [
    ["バック", "M12 2H52L48 8H16Z"],
    ["メイン", "M16 36H48L52 42H12Z"],
    ["ホームゴール裏", "M2 9L9 12V32L2 35Z"],
    ["ビジターゴール裏", "M62 9L55 12V32L62 35Z"],
  ];
  c.save();
  c.translate(cx - width / 2, y);
  c.scale(width / 64, width / 64);
  c.lineJoin = "round";
  for (const [a, d] of stands) {
    const path = new Path2D(d), on = a === area;
    c.fillStyle = on ? color : "#e6dcc6";
    c.fill(path);
    c.strokeStyle = on ? INK : "#cbbfa5";
    c.lineWidth = on ? 1.2 : 0.6;
    c.stroke(path);
  }
  c.strokeStyle = "#8d8471";
  c.lineWidth = 0.8;
  c.stroke(new Path2D("M12 11H52V33H12ZM32 11V33M12 16.5H17V27.5H12M52 16.5H47V27.5H52M36 22a4 4 0 1 1-8 0a4 4 0 1 1 8 0"));
  c.restore();
}

function pill(c: Ctx, name: keyof typeof ICONS, label: string, cx: number, cy: number) {
  const st: TextStyle = { size: 24, weight: 700 };
  const w = widthOf(c, label, st) + 26 + 8 + 32;
  box(c, cx - w / 2, cy - 19, w, 38, 19, TINT);
  icon(c, name, cx - w / 2 + 16, cy, 26);
  text(c, label, cx - w / 2 + 16 + 26 + 8, cy, st);
}

// ---------- カード ----------

function drawMatch(c: Ctx, log: WatchLog, venue: string) {
  const home = T[log.home], away = T[log.away], on = textOn(home.c1);

  c.fillStyle = home.c1;
  c.fillRect(0, 0, SPLIT, 58);
  c.fillStyle = home.c2;
  c.fillRect(0, 58, SPLIT, 9);
  text(c, "MATCHDAY MEMORY", PAD, 30, { size: 33, weight: 800, face: "num", color: on, tracking: 6 });
  text(c, "観戦の記念", SPLIT - 60, 30, { size: 24, weight: 700, color: on, align: "right" });

  const date: TextStyle = { size: 52, weight: 800, face: "num" };
  text(c, fmtDate(log.date), PAD, 118, date);
  // リーグをまたぐ対戦（カップ戦など）は、リーグ区分を出さない
  if (home.league === away.league) {
    const x = PAD + widthOf(c, fmtDate(log.date), date) + 22;
    const st: TextStyle = { size: 32, weight: 800, face: "num", color: on, align: "center" };
    const w = widthOf(c, home.league, st) + 36;
    box(c, x, 96, w, 45, 10, home.c1);
    text(c, home.league, x + w / 2, 118.5, st);
  }
  icon(c, "pin", PAD, 172, 32);
  text(c, venue, PAD + 42, 172, shrink(c, venue, { size: 35, weight: 700 }, SPLIT - PAD * 2 - 42));

  let bottom = CARD_HEIGHT - 24;
  if (log.impressions) {
    const st: TextStyle = { size: 31, weight: 500 };
    const lines = clamp(c, log.impressions, st, SPLIT - PAD * 2 - 92, 2);
    const h = lines.length * 45 + 26, y = CARD_HEIGHT - 32 - h;
    box(c, PAD, y, SPLIT - PAD * 2, h, [0, 12, 12, 0], TINT);
    c.fillStyle = home.c1;
    c.fillRect(PAD, y, 8, h);
    c.save();
    c.globalAlpha = 0.35;
    c.font = "bold 78px Georgia, serif";
    c.fillStyle = INK;
    c.fillText("“", PAD + 22, y + 68);
    c.restore();
    lines.forEach((l, i) => text(c, l, PAD + 72, y + 13 + 22.5 + i * 45, st));
    bottom = y;
  }

  // メモの有無で空きが変わるので、残りの高さの中央に置く
  const cx = SPLIT / 2, cy = (196 + bottom) / 2;
  const wide = Math.max(log.hs, log.as) > 9;
  const score: TextStyle = { size: (log.impressions ? 184 : 224) * (wide ? 0.8 : 1), weight: 800, face: "num" };
  const half = 48 + Math.max(widthOf(c, String(log.hs), score), widthOf(c, String(log.as), score)); // 中央から数字の外側まで
  for (const [v, x, align, color] of [[log.hs, cx - 48, "right", home.c1], [log.as, cx + 48, "left", away.c1]] as const) {
    text(c, String(v), x + 7, cy + 7, { ...score, align, color });
    text(c, String(v), x, cy, { ...score, align });
  }
  box(c, cx - 19, cy - 7, 38, 14, 3, "rgba(28,26,23,.4)");

  const room = cx - half - 24 - PAD;
  for (const [t, side, x] of [[home, "HOME", PAD + room / 2], [away, "AWAY", SPLIT - PAD - room / 2]] as const) {
    text(c, side, x, cy - 64, { size: 27, weight: 600, face: "num", color: MUTED, align: "center", tracking: 5 });
    text(c, t.short, x, cy - 4, shrink(c, t.short, { size: 68, weight: 900, align: "center" }, room));
    const w = Math.min(120, room);
    box(c, x - w / 2, cy + 46, w, 12, 6, t.c2);
    box(c, x - w / 2, cy + 46, w / 2, 12, [6, 0, 0, 6], t.c1);
  }
}

function drawSeat(c: Ctx, log: WatchLog) {
  const cx = (SPLIT + CARD_WIDTH) / 2, color = T[log.home].c1;
  text(c, "SEAT PASS", cx, 55, { size: 45, weight: 800, face: "num", align: "center", tracking: 7 });
  seatMap(c, cx, 92, 184, log.area, color);

  const seat = log.seatCategory ?? seatPlace(log);
  const place = log.seatCategory && !isRoughSeat(log) ? seatPlace(log) : null;
  const { size, lines } = seatLines(c, seat, 268);
  const lh = size * 1.28, h = Math.max(96, lines.length * lh + 30);
  const top = 353 - (h + (place ? 40 : 0)) / 2, x = cx - 152;
  box(c, x + 8, top + 8, 304, h, 14, color);
  box(c, x, top, 304, h, 14, INK);
  box(c, x + 5, top + 5, 294, h - 10, 10, "#ffffff");
  lines.forEach((l, i) => text(c, l, cx, top + h / 2 + (i - (lines.length - 1) / 2) * lh, { size, weight: 900, align: "center" }));
  if (place) text(c, place, cx, top + h + 33, shrink(c, place, { size: 25, weight: 700, color: MUTED, align: "center" }, 304));

  const label: TextStyle = { size: 25, weight: 700 };
  const left = cx - (widthOf(c, "見やすさ", label) + 8 + 5 * 31) / 2;
  text(c, "見やすさ", left, 505, label);
  for (let i = 0; i < 5; i++) icon(c, "star", left + widthOf(c, "見やすさ", label) + 8 + i * 31, 505, 29, "#b7791f", i < log.view ? "#f5b301" : undefined);
  pill(c, ROOF_ICON[log.roof], log.roof, cx, 546);
  pill(c, "dist", `ピッチ${log.distance}`, cx, 590);

  const foot: TextStyle = { size: 20, weight: 600, face: "num", color: MUTED, align: "center", tracking: 1.2 };
  text(c, "J-LEAGUE SEAT LOG", cx, 628, foot);
  text(c, "(UNOFFICIAL FAN APP)", cx, 651, foot);
}

/** 日本語フォントは文字範囲ごとに分かれているので、カードで使う文字を渡して必要な分だけ読み込む。
 *  読み込めなかったときは端末の標準フォントで描く */
export async function loadFonts(chars: string) {
  await Promise.allSettled([
    ...[500, 700, 900].map((w) => document.fonts.load(`${w} 40px ${family("jp")}`, chars)),
    ...[600, 800].map((w) => document.fonts.load(`${w} 40px ${family("num")}`, "0123456789.-()@#&★AZ")),
  ]);
}

/** 半券風の台紙（紙・ミシン目・切り欠き）に draw で中身を描いて、1200×675 の PNG にする */
export function renderTicket(split: number, draw: (c: Ctx) => void, opts: { backdrop?: string; stub?: string } = {}): Promise<Blob> {
  const backdrop = opts.backdrop ?? BACKDROP;
  const canvas = document.createElement("canvas");
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("Canvas を使えません");

  c.fillStyle = backdrop;
  c.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  c.save();
  c.beginPath();
  c.roundRect(0, 0, CARD_WIDTH, CARD_HEIGHT, 29);
  c.clip();

  const paper = c.createLinearGradient(0, 0, CARD_WIDTH, CARD_HEIGHT);
  paper.addColorStop(0, "#fdf9ef");
  paper.addColorStop(1, "#f6eedb");
  c.fillStyle = paper;
  c.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  c.strokeStyle = "rgba(120,90,40,.03)"; // 紙の目
  c.lineWidth = 2;
  c.beginPath();
  for (let x = -320; x < CARD_WIDTH; x += 12) {
    c.moveTo(x, 0);
    c.lineTo(x + 315, CARD_HEIGHT);
  }
  c.stroke();
  c.fillStyle = opts.stub ?? "rgba(180,146,90,.09)";
  c.fillRect(split, 0, CARD_WIDTH - split, CARD_HEIGHT);

  draw(c);

  c.strokeStyle = "rgba(28,26,23,.38)"; // ミシン目
  c.lineWidth = 5;
  c.setLineDash([13, 10]);
  c.beginPath();
  c.moveTo(split, NOTCH + 12);
  c.lineTo(split, CARD_HEIGHT - NOTCH - 12);
  c.stroke();
  c.restore();
  c.fillStyle = backdrop;
  for (const y of [0, CARD_HEIGHT]) {
    c.beginPath();
    c.arc(split, y, NOTCH, 0, Math.PI * 2);
    c.fill();
  }

  return new Promise((resolve, reject) => canvas.toBlob((b) => b ? resolve(b) : reject(new Error("PNGに変換できませんでした")), "image/png"));
}

/** 1200×675 の PNG を作る */
export async function renderCard(log: WatchLog, stadium: Stadium): Promise<Blob> {
  const venue = venueName(stadium);
  await loadFonts([venue, T[log.home].short, T[log.away].short, log.impressions, log.seatCategory, seatPlace(log), log.roof, log.distance, "観戦の記念見やすさピッチ…"].join(""));
  return renderTicket(SPLIT, (c) => {
    drawMatch(c, log, venue);
    drawSeat(c, log);
  });
}

export function cardFileName(log: WatchLog, stadium: Stadium) {
  return `jleague_seat_log_${log.date}_${venueName(stadium).replace(/[\\/:*?"<>|\s]+/g, "_")}.png`;
}

export function download(url: string, name: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
}

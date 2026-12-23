import { MUTED, box, ellipsis, icon, loadFonts, renderTicket, shrink, text, widthOf, type Ctx, type TextStyle } from "./card-image";
import { textOn } from "./color";
import { T, venueName } from "./master-data";
import { seatPlace } from "./seat-categories";
import { fmtDate, fmtRate, type SeasonSummary } from "./stats";
import type { StadiumMap, WatchLog } from "./types";

// 年間まとめカード「SEASON PASS」。1試合のカードと同じく Canvas に 1200×675 で描く。
// 長い名前は widthOf で測って「…」で切るか縮めるので、はみ出しや折り返しは起きない。
// サービス名・URL・公式ロゴ・エンブレムは載せない。バーコード風の線は飾りで、読み取れる情報は持たせない

const SPLIT = 804; // ミシン目の位置（左右 67:33）
const HEAD = 112; // ヘッダー帯の高さ
const LX = 46, LR = SPLIT - 42; // 左エリアの左右端
const RX = SPLIT + 36, RR = 1164, RW = RR - RX, RC = (RX + RR) / 2; // 右半券の左右端・幅・中央
const FOOT_LINE = 622, FOOT_TEXT = 648;

const NAVY = "#16325C";
const RED = "#C8102E";
const GOLD = "#b8913a";
const RESULT_COLORS = { W: "#2e9d48", D: "#8e9297", L: "#d7262e" } as const;
const BACKDROP = "#e7e3da";

export type SeasonCardInput = {
  summary: SeasonSummary;
  best: WatchLog | null;
  xId: string;
  myTeam: string;
  stadiums: StadiumMap;
};

/** 入力された X のアカウントを「@xxxx」にする。空なら空文字 */
export function normalizeXId(raw: string) {
  const id = raw.trim().replace(/^[@＠]+/, "").trim();
  return id ? `@${id}` : "";
}

/** 応援クラブの色。帯の上に乗る文字色と、本文の見出し・数字に使う濃い色も決める */
function theme(myTeam: string) {
  const t = T[myTeam];
  const head = t?.c1 ?? NAVY, line = t?.c2 ?? RED;
  const onHead = textOn(head);
  // 黄色など明るいクラブカラーは本文の文字に使うと読めないので、そのときはネイビーにする
  return { head, line, onHead, ink: onHead === "#ffffff" ? head : NAVY };
}

function outline(c: Ctx, x: number, y: number, w: number, h: number, r: number, color: string, width: number) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}
function rule(c: Ctx, x0: number, x1: number, y: number, color = "rgba(28,26,23,.18)") {
  c.fillStyle = color;
  c.fillRect(x0, y - 0.75, x1 - x0, 1.5);
}

function drawHeader(c: Ctx, th: ReturnType<typeof theme>, year: number) {
  c.fillStyle = th.head;
  c.fillRect(0, 0, 1200, HEAD);
  c.fillStyle = th.line;
  c.fillRect(0, HEAD, 1200, 7);
  text(c, `${year} SEASON PASS`, LX, 47, shrink(c, `${year} SEASON PASS`, { size: 66, weight: 800, face: "num", color: th.onHead, tracking: 1 }, LR - LX));
  text(c, `${year}年 観戦の記録`, LX, 91, { size: 22, weight: 500, color: th.onHead });

  text(c, "ANNUAL STUB", RX, 58, shrink(c, "ANNUAL STUB", { size: 42, weight: 800, face: "num", color: th.onHead, tracking: 1 }, 1056 - RX));
  // バーコード風の飾り（固定の模様）
  c.save();
  c.globalAlpha = 0.55;
  c.fillStyle = th.onHead;
  const bars = [2, 1, 3, 1, 1, 2, 4, 1, 2, 1, 3, 1, 1, 2, 1, 3, 2, 1, 1, 2, 3, 1, 2, 1];
  let x = 1070;
  for (const [i, w] of bars.entries()) {
    if (x + w > RR) break;
    c.fillRect(x, 34, w, 50);
    x += w + (i % 3 === 0 ? 3 : 2);
  }
  c.restore();
}

function drawMain(c: Ctx, { summary: s, xId }: SeasonCardInput, th: ReturnType<typeof theme>) {
  // 上段：MY 2026 LOG ＋ X アカウント
  const tag: TextStyle = { size: 30, weight: 800, face: "num", color: "#ffffff", tracking: 1 };
  const tagLabel = `MY ${s.year} LOG`;
  const tagW = widthOf(c, tagLabel, tag) + 48;
  box(c, LX, 158, tagW, 50, 25, th.ink);
  text(c, tagLabel, LX + 24, 183, tag);
  const id = normalizeXId(xId);
  const idX = LX + tagW + 14, idMax = LR - idX;
  if (id && idMax > 90) {
    const st: TextStyle = { size: 26, weight: 700 };
    const label = ellipsis(c, id, st, idMax - 46);
    const w = widthOf(c, label, st) + 46;
    box(c, idX, 159, w, 48, 24, "rgba(255,255,255,.6)");
    outline(c, idX, 159, w, 48, 24, th.ink, 3);
    text(c, label, idX + 23, 183, st);
  }

  // 中段：観戦数・MATCHES・戦績。3桁や「50勝」でもミシン目に届かないよう、全体を縮めて収める
  const results = ([["W", `${s.w}勝`], ["D", `${s.d}分`], ["L", `${s.l}敗`]] as const).map(([k, label]) => ({ k, label }));
  let k = 1;
  const layout = () => {
    const num: TextStyle = { size: 196 * k, weight: 800, face: "num", color: th.ink };
    const matches: TextStyle = { size: 56 * k, weight: 800, face: "num", color: th.ink, tracking: 1 };
    const badge: TextStyle = { size: 38 * k, weight: 900, color: "#ffffff", align: "center" };
    const numW = widthOf(c, String(s.n), num), matchesW = widthOf(c, "MATCHES", matches);
    const badgeWs = results.map((r) => Math.max(widthOf(c, r.label, badge) + 34 * k, 92 * k));
    const total = numW + 18 * k + matchesW + 30 * k + badgeWs.reduce((a, b) => a + b, 0) + 24 * k;
    return { num, matches, badge, numW, matchesW, badgeWs, total };
  };
  let L = layout();
  while (L.total > LR - LX && k > 0.4) {
    k -= 0.03;
    L = layout();
  }
  const base = 366; // 数字のベースライン
  text(c, String(s.n), LX - 4 * k, base - L.num.size * 0.35, L.num);
  let x = LX + L.numW + 18 * k;
  text(c, "MATCHES", x, base - L.matches.size * 0.35, L.matches);
  x += L.matchesW + 30 * k;
  const bh = 66 * k, bcy = base - 26 * k;
  results.forEach((r, i) => {
    box(c, x, bcy - bh / 2, L.badgeWs[i], bh, 10 * k, RESULT_COLORS[r.k]);
    text(c, r.label, x + L.badgeWs[i] / 2, bcy, L.badge);
    x += L.badgeWs[i] + 12 * k;
  });

  // 下段1：勝率
  const rateLabel: TextStyle = { size: 32, weight: 900, color: th.ink };
  const rateNum: TextStyle = { size: 56, weight: 800, face: "num", color: th.ink };
  const rate = fmtRate(s.rate);
  const lw = widthOf(c, "勝率", rateLabel), rw = widthOf(c, rate, rateNum);
  const pw = 34 + lw + 14 + rw + 34;
  box(c, LX, 410, pw, 80, 40, "rgba(255,255,255,.6)");
  outline(c, LX, 410, pw, 80, 40, th.ink, 3);
  text(c, "勝率", LX + 34, 452, rateLabel);
  text(c, rate, LX + 34 + lw + 14, 450, rateNum);

  // 下段2：最多訪問スタジアム。回数（×5）は切らずに、名前のほうを「…」で詰める
  const top = s.venues[0];
  if (top) {
    const cy = 556, st: TextStyle = { size: 31, weight: 900 };
    icon(c, "stadium", LX, cy, 44, th.ink);
    const label = "最多訪問スタジアム: ", times = ` ×${top.count}`;
    const x0 = LX + 58, lw2 = widthOf(c, label, st), tw = widthOf(c, times, st);
    const name = ellipsis(c, top.name, st, LR - x0 - lw2 - tw);
    text(c, label, x0, cy, st);
    text(c, name, x0 + lw2, cy, st);
    text(c, times, x0 + lw2 + widthOf(c, name, st), cy, st);
  }

  rule(c, LX, LR, FOOT_LINE);
  text(c, `${s.year} 観戦記録 / ANNUAL ATTENDANCE RECORD`, (LX + LR) / 2, FOOT_TEXT, { size: 19, weight: 500, color: MUTED, align: "center" });
}

function drawStub(c: Ctx, { summary: s, best, stadiums }: SeasonCardInput, th: ReturnType<typeof theme>) {
  text(c, "STADIUM & BEST MATCH", RX, 162, shrink(c, "STADIUM & BEST MATCH", { size: 36, weight: 800, face: "num", color: th.ink, tracking: 0.5 }, RW));

  // 訪問スタジアム数
  const count = String(s.venues.length);
  const big: TextStyle = { size: 84, weight: 800, face: "num", color: th.ink };
  const bw = widthOf(c, count, big);
  text(c, count, RX - 2, 226, big);
  const tx = RX + bw + 12;
  text(c, "STADIUMS", tx, 208, { size: 24, weight: 800, face: "num", color: th.ink, tracking: 1 });
  const jp = `訪問スタジアム ${count}会場`;
  text(c, jp, tx, 241, shrink(c, jp, { size: 25, weight: 900 }, RR - tx));

  // 訪問スタジアムの一覧。ベストマッチを出さないときは、その分たくさん並べる
  const max = best ? 5 : 10, lh = 30, st: TextStyle = { size: 22, weight: 700 };
  const rows = s.venues.length > max ? [...s.venues.slice(0, max - 1).map((v) => v.name), `ほか ${s.venues.length - (max - 1)}会場`] : s.venues.map((v) => v.name);
  rows.forEach((name, i) => {
    const cy = 280 + i * lh;
    c.beginPath();
    c.arc(RX + 6, cy, 3.5, 0, Math.PI * 2);
    c.fillStyle = th.ink;
    c.fill();
    text(c, ellipsis(c, name, st, RW - 22), RX + 22, cy, st);
  });

  if (best) drawBest(c, best, stadiums, s.year);

  const tag = `#${s.year}私のJリーグ`;
  text(c, tag, RC, 602, shrink(c, tag, { size: 27, weight: 900, color: th.ink, align: "center" }, RW));
  rule(c, RX, RR, FOOT_LINE);
  text(c, "UNOFFICIAL FAN APP", RC, FOOT_TEXT, { size: 20, weight: 600, face: "num", color: MUTED, align: "center", tracking: 1.2 });
}

function drawBest(c: Ctx, log: WatchLog, stadiums: StadiumMap, year: number) {
  const top = 438, bottom = 580, inner = RW - 32;
  box(c, RX, top, RW, bottom - top, 14, "rgba(255,255,255,.55)");
  outline(c, RX, top, RW, bottom - top, 14, GOLD, 2.5);

  // 上辺中央のラベル
  const lab: TextStyle = { size: 22, weight: 800, face: "num", color: "#ffffff", tracking: 0.5 };
  const label = `BEST MATCH ${year}`;
  const lw = 20 + 6 + widthOf(c, label, lab), pw = lw + 32;
  box(c, RC - pw / 2, top - 16, pw, 32, 16, GOLD);
  icon(c, "star", RC - lw / 2, top, 20, "#ffffff", "#ffffff");
  text(c, label, RC - lw / 2 + 26, top, lab);

  // 1行目：日付＋リーグ（リーグをまたぐ対戦では出さない）
  const home = T[log.home], away = T[log.away];
  const date: TextStyle = { size: 30, weight: 800, face: "num" };
  const dw = widthOf(c, fmtDate(log.date), date);
  const lg = home && away && home.league === away.league ? home.league : null;
  const badge: TextStyle = { size: 19, weight: 800, face: "num", color: "#ffffff", align: "center" };
  const gw = lg ? widthOf(c, lg, badge) + 16 : 0;
  const x0 = RC - (dw + (lg ? 10 + gw : 0)) / 2;
  text(c, fmtDate(log.date), x0, 472, date);
  if (lg) {
    box(c, x0 + dw + 10, 459, gw, 26, 5, "#1f4fbf");
    text(c, lg, x0 + dw + 10 + gw / 2, 472, badge);
  }

  // 2行目：対戦カードとスコア
  const card = `${home?.short ?? ""} ${log.hs} - ${log.as} ${away?.short ?? ""}`;
  text(c, card, RC, 506, shrink(c, card, { size: 30, weight: 900, align: "center" }, inner));

  // 3行目：スタジアム名 | 座席
  const st = stadiums[log.stadiumId];
  const seat = (log.seatCategory ?? seatPlace(log)).trim();
  const place = [st ? venueName(st) : "", seat].filter(Boolean).join(" | ");
  const small: TextStyle = { size: 19, weight: 500, align: "center" };
  text(c, ellipsis(c, place, small, inner), RC, 536, small);

  rule(c, RX + 22, RR - 22, 553, "rgba(184,145,58,.45)");
  text(c, "今季のベストゲーム", RC, 567, { size: 16, weight: 500, color: MUTED, align: "center" });
}

/** SEASON PASS の 1200×675 の PNG を作る */
export async function renderSeasonCard(input: SeasonCardInput): Promise<Blob> {
  const { summary: s, best, stadiums } = input;
  const th = theme(input.myTeam);
  const bestChars = best ? [T[best.home]?.short, T[best.away]?.short, stadiums[best.stadiumId]?.name, stadiums[best.stadiumId]?.venueGroup, best.seatCategory, seatPlace(best)].join("") : "";
  await loadFonts([...s.venues.map((v) => v.name), bestChars, input.xId, "年観戦の記録最多訪問スタジアム勝率分敗ほか会場私のリーグ今季のベストゲーム記録…×|＠"].join(""));
  return renderTicket(SPLIT, (c) => {
    drawHeader(c, th, s.year);
    drawMain(c, input, th);
    drawStub(c, input, th);
  }, { backdrop: BACKDROP, stub: "rgba(180,146,90,.06)" });
}

export function seasonFileName(year: number) {
  return `jleague_season_pass_${year}.png`;
}

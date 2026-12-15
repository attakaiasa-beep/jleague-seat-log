import { LEAGUES, OTHER, R, T, groupVenues, venueName } from "./master-data";
import { seatPlace } from "./seat-categories";
import type { StadiumMap, WatchLog } from "./types";

export function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export const FIRST_MATCH_DAY = "1993-05-15"; // Jリーグ開幕日。schema.sql の guard_watch_log と揃える
export function fmtDate(s: string) {
  return s.replaceAll("-", ".");
}

export function calcStats(logs: WatchLog[], stadiums: StadiumMap) {
  const count = (r: WatchLog["result"]) => logs.filter((l) => l.result === r).length;
  const [w, d, l, n] = [count("W"), count("D"), count("L"), logs.length];
  const decided = w + d + l; // 勝敗なし（中立観戦など）は勝率の分母に入れない
  // 制覇数は物理的な会場で数える（味の素スタジアムは主催クラブが違っても1会場）
  const visited = [...new Set(logs.map((x) => x.stadiumId))].flatMap((id) => stadiums[id] ?? []);
  const home = visited.filter((s) => s.league !== OTHER);
  const byLeague = Object.fromEntries(
    LEAGUES.map((lg) => [lg, groupVenues(home.filter((s) => s.league === lg)).size]),
  ) as Record<(typeof LEAGUES)[number], number>;
  return { n, w, d, l, decided, neutral: n - decided, rate: decided ? Math.round((w / decided) * 1000) / 10 : null, venueCount: groupVenues(home).size, byLeague, otherCount: visited.length - home.length };
}
export type Stats = ReturnType<typeof calcStats>;

/** スコアと応援チームから勝敗を判定。応援チームが出ていない試合は null */
export function judgeResult(myTeam: string, home: string, away: string, hs: number, as: number): WatchLog["result"] {
  if (myTeam !== home && myTeam !== away) return null;
  if (hs === as) return "D";
  return hs > as === (myTeam === home) ? "W" : "L";
}

export function shareText(log: WatchLog, stats: Stats, stadiums: StadiumMap) {
  const h = T[log.home], a = T[log.away], st = stadiums[log.stadiumId];
  return `${fmtDate(log.date)} ${venueName(st)}\n${h.short} ${log.hs}-${log.as} ${a.short}（${log.result ? R[log.result].label : "中立観戦"}）\n座席：${seatPlace(log)} 見やすさ${"★".repeat(log.view)}${"☆".repeat(5 - log.view)}${stats.rate === null ? "" : `\n今季の観戦勝率 ${stats.rate}%（${stats.w}勝${stats.d}分${stats.l}敗）`}\n#Jリーグ #観戦ログ`;
}

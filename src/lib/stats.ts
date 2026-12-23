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

// ---------- 年間まとめ（SEASON PASS） ----------

export const SEASON_YEAR = 2026;

/** その年の観戦記録の集計。勝敗と勝率は calcStats と同じく中立観戦を除き、観戦数と会場には中立観戦も含める */
export function seasonSummary(logs: WatchLog[], stadiums: StadiumMap, year = SEASON_YEAR) {
  const from = `${year}-01-01`, to = `${year}-12-31`;
  // 新しい順。同じ日は登録順の後ろを新しいとみなす
  const matches = logs.map((l, i) => ({ l, i })).filter(({ l }) => l.date >= from && l.date <= to)
    .sort((a, b) => b.l.date.localeCompare(a.l.date) || b.i - a.i).map(({ l }) => l);
  const { n, w, d, l, decided, rate } = calcStats(matches, stadiums);
  // 会場は物理的な会場で数える（味の素スタジアムは主催クラブが違っても1会場）。matches が新しい順なので、最初に出た日が直近の訪問
  const venues = new Map<string, { name: string; count: number; last: string }>();
  for (const m of matches) {
    const st = stadiums[m.stadiumId];
    const name = st ? venueName(st) : "不明な会場";
    const v = venues.get(name) ?? { name, count: 0, last: m.date };
    v.count++;
    venues.set(name, v);
  }
  // 訪問回数の多い順、同数なら直近に訪れた順、それも同じなら名前順
  const venueList = [...venues.values()].sort((a, b) => b.count - a.count || b.last.localeCompare(a.last) || a.name.localeCompare(b.name, "ja"));
  return { year, matches, n, w, d, l, decided, rate, venues: venueList };
}
export type SeasonSummary = ReturnType<typeof seasonSummary>;

/** 勝率の表示。勝敗の付く試合が無いときは、マイページと同じく「–」 */
export function fmtRate(rate: number | null) {
  return rate === null ? "–" : `${rate.toFixed(1)}%`;
}

/** 「2026.11.29 横浜FM 1-1 FC東京」 */
export function matchLabel(log: WatchLog) {
  return `${fmtDate(log.date)} ${T[log.home].short} ${log.hs}-${log.as} ${T[log.away].short}`;
}

export function seasonShareText(s: SeasonSummary, best: WatchLog | null) {
  return [
    `${s.year}年のJリーグ現地観戦まとめ！`,
    `観戦数：${s.n}試合（${s.w}勝${s.d}分${s.l}敗 / 勝率${fmtRate(s.rate)}）`,
    `訪問スタジアム：${s.venues.length}会場`,
    ...(best ? [`今年のベストマッチ：${matchLabel(best)}`] : []),
    "",
    `#${s.year}私のJリーグ #Jリーグ`,
  ].join("\n");
}

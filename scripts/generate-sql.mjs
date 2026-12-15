// src/lib のマスターデータから supabase/ の SQL を生成する（npm run db:sql）。Node.js 22.18 以上が必要。
import { readFileSync, writeFileSync } from "node:fs";
import { SEED_REVIEWS } from "../src/lib/demo-data.ts";
import { BASE_STADIUMS, TEAMS } from "../src/lib/master-data.ts";
import { ROUGH_SEAT_NAMES, STADIUM_SEATS } from "../src/lib/seat-categories.ts";

// 席種データの点検。DB の制約（40文字）と、席種名を絞り込みのキーに使う前提を守る
for (const [id, groups] of Object.entries(STADIUM_SEATS)) {
  const names = groups.flatMap((g) => g.seats);
  const bad = names.filter((n, i) => names.indexOf(n) !== i || n !== n.trim() || n.length > 40 || ROUGH_SEAT_NAMES.includes(n));
  if (bad.length) throw new Error(`${id} の席種名が重複しているか、使えない名前です: ${bad.join(", ")}`);
  if (!BASE_STADIUMS.some((s) => s.id === id)) throw new Error(`${id} は会場マスターにありません`);
}
const missing = [...new Set(TEAMS.map((t) => t.home))].filter((id) => !STADIUM_SEATS[id]);
if (missing.length) console.warn(`席種が未定義のホームスタジアム: ${missing.join(", ")}`);

const q = (v) => (v == null ? "null" : `'${String(v).replaceAll("'", "''")}'`);
const row = (...cols) => `  (${cols.join(", ")})`;

const schema = new URL("../supabase/schema.sql", import.meta.url);
const text = readFileSync(schema, "utf8");
const marker = text.match(/^-- -+ 会場マスター.*\n/m);
if (!marker) throw new Error("schema.sql に「会場マスター」の見出しがありません");
const COLS = ["name", "pref", "league", "clubs", "venue_group", "station", "shinkansen", "seat_categories", "sort_order"];
writeFileSync(
  schema,
  `${text.slice(0, marker.index + marker[0].length)}
-- 利用者が「その他」に同じ名前の会場を登録済みなら、記録ごとマスターの会場へ付け替える（名前の重複で失敗しないように）
update public.stadiums set name = left(name, 50) || '（移行中）' where is_custom and name in (${BASE_STADIUMS.map((s) => q(s.name)).join(", ")});

insert into public.stadiums (id, ${COLS.join(", ")}) values
${BASE_STADIUMS.map((s, i) => {
  const seats = STADIUM_SEATS[s.id];
  return row(q(s.id), q(s.name), q(s.pref), q(s.league), q(`{${s.clubs.join(",")}}`), q(s.venueGroup), q(s.station), q(s.shinkansen), q(seats && JSON.stringify(seats)), i + 1);
}).join(",\n")}
on conflict (id) do update set
${COLS.map((c) => `  ${c} = excluded.${c}`).join(",\n")};

with moved as (
  select c.id as old_id, m.id as new_id from public.stadiums c join public.stadiums m on not m.is_custom and c.name = left(m.name, 50) || '（移行中）' where c.is_custom
), logs as (
  update public.watch_logs w set stadium_id = moved.new_id from moved where w.stadium_id = moved.old_id
)
update public.seat_reviews r set stadium_id = moved.new_id from moved where r.stadium_id = moved.old_id;
delete from public.stadiums where is_custom and name like '%（移行中）';
`,
);

writeFileSync(
  new URL("../supabase/sample_reviews.sql", import.meta.url),
  `-- npm run db:sql で自動生成。直接編集しない。
-- 任意: 動作確認用のサンプルレビュー（架空の内容）。1回だけ実行する。本番公開前に消すこと:
--   delete from public.seat_reviews where watch_log_id is null;
insert into public.seat_reviews (stadium_id, match_date, author_name, area, tier, seat_category, weather, view_rating, roof, distance, memo) values
${SEED_REVIEWS.map((r) => row(q(r.stadiumId), q(r.date), q(r.by), q(r.area), q(r.tier), q(r.seatCategory), q(r.weather), r.view, q(r.roof), q(r.distance), q(r.memo))).join(",\n")};
`,
);
console.log(`会場 ${BASE_STADIUMS.length} 件、サンプルレビュー ${SEED_REVIEWS.length} 件を書き出しました`);

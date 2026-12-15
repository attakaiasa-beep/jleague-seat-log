// src/lib のマスターデータから supabase/ の SQL を生成する（npm run db:sql）。Node.js 22.18 以上が必要。
import { readFileSync, writeFileSync } from "node:fs";
import { SEED_REVIEWS } from "../src/lib/demo-data.ts";
import { BASE_STADIUMS } from "../src/lib/master-data.ts";
import { STADIUM_SEATS } from "../src/lib/seat-categories.ts";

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
insert into public.stadiums (id, ${COLS.join(", ")}) values
${BASE_STADIUMS.map((s, i) => {
  const seats = STADIUM_SEATS[s.id];
  return row(q(s.id), q(s.name), q(s.pref), q(s.league), q(`{${s.clubs.join(",")}}`), q(s.venueGroup), q(s.station), q(s.shinkansen), q(seats && JSON.stringify(seats)), i + 1);
}).join(",\n")}
on conflict (id) do update set
${COLS.map((c) => `  ${c} = excluded.${c}`).join(",\n")};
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

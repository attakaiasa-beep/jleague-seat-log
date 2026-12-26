import { SEED_LOGS, SEED_REVIEWS, SEED_VENUES } from "./demo-data";
import { BASE_STADIUMS } from "./master-data";
import { STADIUM_SEATS, seatNamesOf } from "./seat-categories";
import type { Store } from "./store";
import type { NewVenue, Stadium, WatchLog } from "./types";

const STADIUMS: Stadium[] = BASE_STADIUMS.map((s) => ({ ...s, seats: STADIUM_SEATS[s.id] }));

const KEY = "jlog-demo-v2";
const KEY_V1 = "jlog-demo-v1"; // 席種・天気がなかった頃の保存データ
type Data = { logs: WatchLog[]; venues: Stadium[] };

// localStorage が使えない環境でも、ページを開いている間は動くようにメモリにも持つ
let memory: Data | null = null;

function parse(key: string): Data | null {
  const v = JSON.parse(localStorage.getItem(key) ?? "null");
  return v && Array.isArray(v.logs) && Array.isArray(v.venues) ? v : null;
}
// サンプルのログには新しい項目の値を入れ、本人が書いたログは推測せず未記録（null）にする
function upgradeV1(log: WatchLog): WatchLog {
  const seed = SEED_LOGS.find((s) => s.id === log.id);
  return { ...log, seatCategory: seed?.seatCategory ?? null, weather: seed?.weather ?? null };
}

// 味の素スタジアムを主催クラブ別に分ける前のログを、席種 → ホームクラブの順に見て振り分ける
function splitAjista(log: WatchLog): WatchLog {
  if (log.stadiumId !== "ajista") return log;
  const has = (id: string) => log.seatCategory !== null && seatNamesOf(STADIUMS.find((s) => s.id === id)).includes(log.seatCategory);
  const verdy = has("ajista-verdy") || (!has("ajista-tokyo") && log.home === "verdy");
  return { ...log, stadiumId: verdy ? "ajista-verdy" : "ajista-tokyo" };
}

// 観戦メモがなかった頃のログは空欄として扱う
function normalize(log: WatchLog): WatchLog {
  return { ...splitAjista(log), impressions: log.impressions ?? "" };
}

function read(): Data {
  if (memory) return memory;
  try {
    const v = parse(KEY);
    if (v) return (memory = { ...v, logs: v.logs.map(normalize) });
    const old = parse(KEY_V1);
    if (old) {
      write({ ...old, logs: old.logs.map(upgradeV1).map(normalize) });
      localStorage.removeItem(KEY_V1);
      return memory!;
    }
  } catch {}
  return (memory = { logs: SEED_LOGS, venues: SEED_VENUES });
}
function write(v: Data) {
  memory = v;
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {}
}

/** 新しい会場を一覧に加える。同じ名前の会場があればそれを使う */
function resolveVenue(venue: NewVenue | null): { stadium: Stadium | null; venues: Stadium[] } {
  const { venues } = read();
  if (!venue) return { stadium: null, venues };
  const known = [...STADIUMS, ...venues].find((s) => s.name === venue.name);
  if (known) return { stadium: known, venues };
  const stadium: Stadium = { id: "v-" + Date.now(), ...venue, clubs: [], league: "その他", custom: true };
  return { stadium, venues: [...venues, stadium] };
}

export const localStore: Store = {
  demo: true,
  async load() {
    const { logs, venues } = read();
    return { stadiums: [...STADIUMS, ...venues], logs, account: null, notice: null };
  },
  async reviews(stadiumId) {
    const mine = read().logs.map(({ id, date, area, tier, seatCategory, weather, view, roof, distance, memo, stadiumId }) => ({
      id: "u-" + id, logId: id, stadiumId, date, area, tier, seatCategory, weather, view, roof, distance, memo, by: "観戦ログ投稿",
    }));
    return [...SEED_REVIEWS, ...mine].filter((r) => r.stadiumId === stadiumId);
  },
  async createLog(input, venue) {
    const { stadium, venues } = resolveVenue(venue);
    const log: WatchLog = { ...input, stadiumId: stadium?.id ?? input.stadiumId, id: "m" + Date.now() };
    write({ venues, logs: [...read().logs, log] });
    return { log, stadium };
  },
  async updateLog(id, input, venue) {
    const { stadium, venues } = resolveVenue(venue);
    const log: WatchLog = { ...input, stadiumId: stadium?.id ?? input.stadiumId, id };
    write({ venues, logs: read().logs.map((l) => (l.id === id ? log : l)) });
    return { log, stadium };
  },
  async deleteLog(id) {
    const data = read();
    write({ ...data, logs: data.logs.filter((l) => l.id !== id) });
  },
  async saveTeam() {},
  async connectGoogle() {
    throw new Error("デモモードでは連携できません");
  },
  async signOut() {},
};

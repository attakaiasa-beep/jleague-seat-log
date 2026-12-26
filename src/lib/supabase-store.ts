import { createClient } from "@supabase/supabase-js";
import type { Store } from "./store";
import type { Account, AccountNotice, Area, Distance, League, MatchResult, NewVenue, NewWatchLog, Review, Roof, SeatGroup, Stadium, Tier, WatchLog, Weather } from "./types";

type StadiumRow = {
  id: string; name: string; pref: string; league: League; clubs: string[]; venue_group: string | null;
  station: string | null; shinkansen: string | null; is_custom: boolean; seat_categories: SeatGroup[] | null;
};
type SeatRow = { area: Area; tier: Tier; seat_category: string; weather: Weather; view_rating: number; roof: Roof; distance: Distance; memo: string };
type ReviewRow = SeatRow & { id: string; watch_log_id: string | null; stadium_id: string; match_date: string; author_name: string };
type LogRow = {
  id: string; match_date: string; stadium_id: string; home_team: string; away_team: string;
  home_score: number; away_score: number; result: MatchResult | null; impressions?: string; seat_reviews: SeatRow;
};

// created_by は公開していないので、列は必ず明示する（schema.sql の grant を参照）
const STADIUM_COLS = "id,name,pref,league,clubs,venue_group,station,shinkansen,is_custom,seat_categories";
const SEAT_COLS = "area,tier,seat_category,weather,view_rating,roof,distance,memo";
const LOG_COLS = `id,match_date,stadium_id,home_team,away_team,home_score,away_score,result,seat_reviews!inner(${SEAT_COLS})`;
const LOG_COLS_WITH_IMPRESSIONS = `impressions,${LOG_COLS}`;
const PAGE = 1000; // Supabase が1回で返す行数の既定上限

const toStadium = (r: StadiumRow): Stadium => ({
  id: r.id, name: r.name, pref: r.pref, league: r.league, clubs: r.clubs, venueGroup: r.venue_group ?? undefined, custom: r.is_custom,
  station: r.station ?? undefined, shinkansen: r.shinkansen ?? undefined, seats: r.seat_categories ?? undefined,
});
const toSeat = (r: SeatRow) => ({
  area: r.area, tier: r.tier, seatCategory: r.seat_category, weather: r.weather, view: r.view_rating, roof: r.roof, distance: r.distance, memo: r.memo,
});
const toLog = (r: LogRow): WatchLog => ({
  id: r.id, date: r.match_date, stadiumId: r.stadium_id, home: r.home_team, away: r.away_team,
  hs: r.home_score, as: r.away_score, result: r.result, impressions: r.impressions ?? "", ...toSeat(r.seat_reviews),
});
const toReview = (r: ReviewRow): Review => ({
  id: r.id, logId: r.watch_log_id, stadiumId: r.stadium_id, date: r.match_date, by: r.author_name, ...toSeat(r),
});

// create_watch_log と update_watch_log に共通の引数。どちらもログ・レビュー・新会場を1トランザクションで保存する
const logArgs = (log: NewWatchLog, venue: NewVenue | null) => ({
  p_match_date: log.date, p_stadium_id: venue ? null : log.stadiumId,
  p_home_team: log.home, p_away_team: log.away, p_home_score: log.hs, p_away_score: log.as, p_result: log.result,
  p_area: log.area, p_tier: log.tier, p_seat_category: log.seatCategory, p_weather: log.weather, p_view_rating: log.view, p_roof: log.roof, p_distance: log.distance, p_memo: log.memo,
  p_venue_name: venue?.name ?? null, p_venue_pref: venue?.pref ?? null,
});
type SavedRow = { log_id: string; stadium_id: string };

type Result = { data: unknown; error: { message: string; code?: string } | null };
async function rows<T>(query: PromiseLike<Result>): Promise<T> {
  const { data, error } = await query;
  // 23514 = DB の check 制約違反
  if (error) throw new Error(error.code === "23514" ? "使えない値が含まれています。入力内容を確認してください" : error.message, { cause: error.code });
  return data as T;
}
async function allRows<T>(page: (from: number, to: number) => PromiseLike<Result>): Promise<T[]> {
  const out: T[] = [];
  for (;;) {
    const chunk = await rows<T[]>(page(out.length, out.length + PAGE - 1));
    out.push(...chunk);
    if (chunk.length < PAGE) return out;
  }
}

const POST_INTERVAL = 30; // 秒。schema.sql の touch_post_limit と揃える
const LAST_POST_KEY = "jlog-last-post";
const OAUTH_KEY = "jlog-oauth"; // Google へ移動する前に置き、戻ってきたことを判定する
const TRANSFER_KEY = "jlog-transfer"; // 匿名の記録を引き継ぐための引換券

const storage = {
  get(key: string) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key: string, value: string) { try { localStorage.setItem(key, value); } catch {} },
  remove(key: string) { try { localStorage.removeItem(key); } catch {} },
};

/** 送信前の目安。実際の制限は DB 側で行う */
function assertInterval() {
  const elapsed = (Date.now() - Number(storage.get(LAST_POST_KEY) ?? 0)) / 1000;
  if (elapsed >= 0 && elapsed < POST_INTERVAL) throw new Error(`続けて投稿するには、あと${Math.ceil(POST_INTERVAL - elapsed)}秒お待ちください`);
}

/** Google から失敗で戻ったときのエラーコード。クエリとハッシュのどちらにも付きうる */
function oauthError() {
  if (typeof window === "undefined") return null;
  for (const part of [window.location.search, window.location.hash]) {
    const p = new URLSearchParams(part.slice(1));
    const code = p.get("error_code") ?? p.get("error");
    if (code) return code;
  }
  return null;
}

export function createSupabaseStore(url: string, key: string): Store {
  const returnedError = oauthError();
  const db = createClient(url, key);

  const selectLogs = (cols: string) => allRows<LogRow>((a, b) => db.from("watch_logs").select(cols).order("match_date").order("id").range(a, b));
  /** watch_logs.impressions を追加する前の DB でも、記録は読めるようにする（42703 = 列がない） */
  const loadLogs = () => selectLogs(LOG_COLS_WITH_IMPRESSIONS).catch((e: Error) => {
    if (e.cause !== "42703") throw e;
    return selectLogs(LOG_COLS);
  });

  async function savedLog(log: NewWatchLog, venue: NewVenue | null, saved: SavedRow) {
    const stadium = venue
      ? toStadium(await rows<StadiumRow>(db.from("stadiums").select(STADIUM_COLS).eq("id", saved.stadium_id).single()))
      : null;
    return { log: { ...log, id: saved.log_id, stadiumId: saved.stadium_id }, stadium };
  }

  /** 失敗しても記録は見られるようにする。未保存（null）と区別し、クラウド側を上書きさせない */
  const loadTeam = () =>
    rows<{ my_team: string } | null>(db.from("user_settings").select("my_team").maybeSingle()).then((r) => r?.my_team ?? null, () => undefined);
  let savingTeam: Promise<unknown> = Promise.resolve();

  async function currentUser() {
    const { data, error } = await db.auth.getSession();
    if (error) throw new Error(error.message);
    return data.session?.user ?? null;
  }

  // Google から戻ったあとの処理。1回の表示で1度だけ行う
  let resumed: Promise<AccountNotice | null> | undefined;
  async function resume(): Promise<AccountNotice | null> {
    const user = await currentUser();
    const returned = storage.get(OAUTH_KEY) !== null;
    storage.remove(OAUTH_KEY);
    if (returnedError) window.history.replaceState(window.history.state, "", window.location.pathname);

    if (returnedError === "identity_already_exists") {
      return { tone: "conflict", text: "このGoogleアカウントには、別の端末などで連携した記録があります。この端末の記録もそこへまとめますか？" };
    }
    if (returnedError) {
      return { tone: "error", text: returnedError === "access_denied" ? "Googleとの連携をキャンセルしました。記録はそのままです。" : `Googleと連携できませんでした。記録はそのままです（${returnedError}）` };
    }
    if (!user || user.is_anonymous) return null;

    const token = storage.get(TRANSFER_KEY);
    if (token) {
      const { data, error } = await db.rpc("claim_transfer", { p_token: token });
      if (error) return { tone: "error", text: `この端末の記録をまとめられませんでした。24時間以内にページを開き直すと再試行します（${error.message}）` };
      storage.remove(TRANSFER_KEY);
      return data === null
        ? { tone: "ok", text: "ログインしました。この端末の記録が下に見えていれば、引き継ぎは完了しています。" }
        : { tone: "ok", text: `ログインし、この端末の記録${data}件をまとめました。` };
    }
    return returned ? { tone: "ok", text: "Googleアカウントと連携しました。別の端末でも同じ記録を見られます。" } : null;
  }

  return {
    demo: false,

    async load() {
      // 引き継ぎで記録の持ち主が変わるので、記録を読む前に済ませる
      const notice = await (resumed ??= resume());
      const user = await currentUser();
      const account: Account = user ? { kind: user.is_anonymous ? "anonymous" : "google", email: user.email } : { kind: "none" };
      const [stadiums, logs, team] = await Promise.all([
        allRows<StadiumRow>((a, b) => db.from("stadiums").select(STADIUM_COLS).order("sort_order").order("id").range(a, b)),
        user ? loadLogs() : [],
        account.kind === "google" ? loadTeam() : undefined,
      ]);
      if (!stadiums.length) throw new Error("stadiums テーブルが空です。supabase/schema.sql を実行してください。");
      return { stadiums: stadiums.map(toStadium), logs: logs.map(toLog), account, notice, team };
    },

    async reviews(stadiumId) {
      const data = await allRows<ReviewRow>((a, b) =>
        db.from("seat_reviews")
          .select(`id,watch_log_id,stadium_id,match_date,author_name,${SEAT_COLS}`)
          .eq("stadium_id", stadiumId)
          .order("match_date", { ascending: false }).order("id")
          .range(a, b),
      );
      return data.map(toReview);
    },

    async createLog(log, venue) {
      assertInterval();
      // 閲覧だけの人にはアカウントを作らず、最初の記録時に匿名ユーザーを発行する
      if (!(await currentUser())) {
        const { error } = await db.auth.signInAnonymously();
        if (error) throw new Error(`匿名ログインに失敗しました（${error.message}）`);
      }
      const saved = await rows<SavedRow>(
        db.rpc("create_watch_log", {
          ...logArgs(log, venue),
          ...(log.impressions && { p_impressions: log.impressions }), // 空なら送らない。列を追加する前の DB でも保存できる
        }).single(),
      ).catch((e: Error) => {
        // PGRST202 = 引数の合う関数がない。メモを黙って捨てずに知らせる
        throw log.impressions && e.cause === "PGRST202" ? new Error("観戦メモは準備中です。観戦メモを空にすると保存できます") : e;
      });
      storage.set(LAST_POST_KEY, String(Date.now()));
      return savedLog(log, venue, saved);
    },

    async updateLog(id, log, venue) {
      const saved = await rows<SavedRow>(
        db.rpc("update_watch_log", { p_log_id: id, ...logArgs(log, venue), p_impressions: log.impressions }).single(),
      ).catch((e: Error) => {
        throw e.cause === "PGRST202" ? new Error("編集機能は準備中です") : e;
      });
      return savedLog(log, venue, saved);
    },

    async deleteLog(id) {
      // 紐づく seat_reviews は on delete cascade で消える
      await rows(db.from("watch_logs").delete().eq("id", id));
    },

    saveTeam(id) {
      // 続けて変更したとき、最後に選んだクラブが残るように順番に保存する
      const save = savingTeam.then(async () => {
        const user = await currentUser();
        if (!user || user.is_anonymous) return;
        await rows(db.from("user_settings").upsert({ my_team: id }, { onConflict: "user_id" })).catch((e: Error) => {
          if (e.cause !== "PGRST205") throw e; // PGRST205 = user_settings を追加する前の DB。端末にだけ保存する
        });
      });
      savingTeam = save.catch(() => {});
      return save;
    },

    async connectGoogle(merge) {
      // 未設定のまま移動すると、Supabase のエラー画面で止まってしまう
      const settings = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } }).then((r) => r.json());
      if (!settings.external?.google) throw new Error("Googleログインは準備中です。記録はこれまで通りこのブラウザに残ります。");

      const user = await currentUser();
      // prompt: 複数の Google アカウントを使う人が選べるようにする
      const credentials = { provider: "google" as const, options: { redirectTo: `${window.location.origin}/`, queryParams: { prompt: "select_account" } } };
      if (merge && user?.is_anonymous) storage.set(TRANSFER_KEY, await rows<string>(db.rpc("issue_transfer")));
      storage.set(OAUTH_KEY, "1");
      const { error } = user && !merge ? await db.auth.linkIdentity(credentials) : await db.auth.signInWithOAuth(credentials);
      if (error) {
        storage.remove(OAUTH_KEY);
        throw new Error(`Googleに接続できませんでした（${error.message}）`);
      }
    },

    async signOut() {
      const { error } = await db.auth.signOut({ scope: "local" });
      if (error) throw new Error(`ログアウトできませんでした（${error.message}）`);
    },
  };
}

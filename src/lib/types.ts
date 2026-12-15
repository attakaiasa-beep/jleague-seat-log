import type { AREAS, DISTS, LEAGUES, OTHER, ROOFS, ROUGH_FIRST_TIER, TIERS, UNKNOWN_AREA, WEATHERS } from "./master-data";

export type League = (typeof LEAGUES)[number] | typeof OTHER;
export type Area = (typeof AREAS)[number] | typeof UNKNOWN_AREA;
export type Tier = (typeof TIERS)[number] | typeof ROUGH_FIRST_TIER;
export type Roof = (typeof ROOFS)[number];
export type Distance = (typeof DISTS)[number];
export type Weather = (typeof WEATHERS)[number];
export type MatchResult = "W" | "D" | "L";

export type Team = { id: string; league: League; name: string; short: string; c1: string; c2: string; home: string };

/** 席種の選択肢のまとまり。area が null のグループは特定のスタンドに決まらない席種 */
export type SeatGroup = { label: string; area: Area | null; seats: string[] };

export type Stadium = {
  id: string;
  name: string;
  pref: string;
  clubs: string[];
  league: League;
  /** 同じ建物を主催クラブ別に分けた会場の、まとめ先の名前。集計と履歴ではこの名前の1会場として扱う */
  venueGroup?: string;
  custom: boolean;
  station?: string;
  shinkansen?: string;
  /** スタジアム固有の席種。未定義なら標準の選択肢を使う */
  seats?: SeatGroup[];
};
export type StadiumMap = Record<string, Stadium>;

/** 座席評価（seat_reviews に対応） */
export type SeatRating = {
  area: Area;
  tier: Tier;
  /** 席種・詳細エリア（自由入力や、大まかな区分の名前もある）。null は項目追加前にデモモードで保存した記録だけ */
  seatCategory: string | null;
  /** 当日の天気。null は項目追加前にデモモードで保存した記録だけ */
  weather: Weather | null;
  view: number;
  roof: Roof;
  distance: Distance;
  memo: string;
};

/** 観戦ログ（watch_logs + それに紐づく seat_reviews） */
export type WatchLog = SeatRating & {
  id: string;
  date: string;
  stadiumId: string;
  home: string;
  away: string;
  hs: number;
  as: number;
  /** 応援チームから見た勝敗。null は中立観戦など、勝敗を付けない試合 */
  result: MatchResult | null;
  /** 試合・スタグルなどの感想（任意）。座席レビューには載せない */
  impressions: string;
};
export type NewWatchLog = Omit<WatchLog, "id">;
export type NewVenue = { name: string; pref: string };

export type Review = SeatRating & { id: string; logId: string | null; stadiumId: string; date: string; by: string };

/** none: まだ記録がなくアカウント未発行 / anonymous: このブラウザだけの匿名ユーザー / google: 連携済み */
export type Account = { kind: "none" | "anonymous" | "google"; email?: string };
/** Google から戻ってきた直後に伝える結果。conflict は連携先に既に別の記録があるとき */
export type AccountNotice = { tone: "ok" | "error" | "conflict"; text: string };

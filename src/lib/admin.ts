/** /api/admin が返す集計。schema.sql の admin_dashboard と揃える。日付は日本時間 */
export type AdminData = {
  users: { total: number; google: number; anonymous: number };
  posts: number;
  days: { day: string; newUsers: number; totalUsers: number; posts: number; activeUsers: number }[];
  stadiums: { name: string; posts: number }[];
  /** マスターの全会場の投稿数（0件の会場も含む。J1→J2→J3→その他の順、各リーグ内はマスター順）。route.ts で集計する */
  stadiumPosts: { id: string; name: string; league: string; posts: number }[];
  /** マスターにない会場（利用者が登録した「その他」）への投稿数 */
  customPosts: number;
  latest: {
    id: string; createdAt: string; date: string; stadium: string; home: string; away: string; hs: number; as: number;
    seat: string | null; view: number | null; google: boolean | null;
  }[];
};

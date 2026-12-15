/** /api/admin が返す集計。schema.sql の admin_dashboard と揃える。日付は日本時間 */
export type AdminData = {
  users: { total: number; google: number; anonymous: number };
  posts: number;
  days: { day: string; newUsers: number; totalUsers: number; posts: number; activeUsers: number }[];
  stadiums: { name: string; posts: number }[];
  latest: {
    id: string; createdAt: string; date: string; stadium: string; home: string; away: string; hs: number; as: number;
    seat: string | null; view: number | null; google: boolean | null;
  }[];
};

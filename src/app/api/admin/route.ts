import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const headers = { "Cache-Control": "private, no-store" };
const problem = (message: string) => Response.json({ message }, { status: 503, headers });

/** 管理者ダッシュボードの集計。管理者以外には、ページの存在も分からないよう 404 を返す */
export async function GET(request: Request) {
  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  const admin = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const notFound = () => new Response(null, { status: 404, headers });
  if (!token || !admin || !url || !key) return notFound();

  const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
  // 公開キーのクライアント。利用者画面と同じ権限（公開中の会場マスターとレビュー）だけを読む
  const pub = createClient(url, key, { auth });
  const { data: { user } } = await pub.auth.getUser(token);
  // user.email は Google 以外の方法でも登録できるので、Google が確認したメールアドレスで照合する
  const isAdmin = user?.identities?.some((i) => i.provider === "google" && String(i.identity_data?.email).toLowerCase() === admin);
  if (!isAdmin) return notFound();

  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) return problem("環境変数 SUPABASE_SERVICE_ROLE_KEY が設定されていません。");
  const db = createClient(url, secret, { auth });
  const { data, error } = await db.rpc("admin_dashboard");
  if (error) {
    console.error("admin_dashboard", error);
    return problem(error.code === "PGRST202" ? "集計用の関数がありません。supabase/schema.sql を実行してください。" : `集計できませんでした（${error.message}）`);
  }
  try {
    return Response.json({ ...data, ...await stadiumPosts(pub) }, { headers });
  } catch (e) {
    console.error("stadium_posts", e, e instanceof Error ? e.cause : undefined);
    return problem(`会場別の投稿数を集計できませんでした（${e instanceof Error ? e.message : e}）`);
  }
}

const LEAGUE_ORDER = ["J1", "J2", "J3"];
const PAGE = 1000; // Supabase が1回で返す行数の既定上限
type DbError = { message: string; code?: string; details?: string; hint?: string };
type Page = PromiseLike<{ data: unknown; error: DbError | null }>;

async function allRows<T>(table: string, page: (from: number, to: number) => Page): Promise<T[]> {
  const out: T[] = [];
  for (;;) {
    const { data, error } = await page(out.length, out.length + PAGE - 1);
    // どのテーブルで何が起きたか分かるよう、コードと詳細も残す
    if (error) throw new Error(`${table}: ${error.message}${error.code ? ` [${error.code}]` : ""}`, { cause: error });
    const chunk = data as T[];
    out.push(...chunk);
    if (chunk.length < PAGE) return out;
  }
}

/**
 * マスターの全会場ごとの投稿数。0件の会場も漏らさないよう、会場マスターを起点に数える。
 * 投稿（watch_logs）は本人しか読めないので、1投稿に1件ずつ付く公開の座席レビュー（watch_log_id あり）を数える。
 * watch_log_id が null のものは運営が入れたサンプルなので除く
 */
async function stadiumPosts(db: SupabaseClient) {
  const [stadiums, logs] = await Promise.all([
    allRows<{ id: string; name: string; league: string; is_custom: boolean }>("stadiums", (a, b) =>
      db.from("stadiums").select("id,name,league,is_custom").order("sort_order").order("id").range(a, b)),
    allRows<{ stadium_id: string }>("seat_reviews", (a, b) =>
      db.from("seat_reviews").select("stadium_id").not("watch_log_id", "is", null).order("id").range(a, b)),
  ]);
  const count = new Map<string, number>();
  for (const l of logs) count.set(l.stadium_id, (count.get(l.stadium_id) ?? 0) + 1);
  const master = stadiums.filter((s) => !s.is_custom);
  const list = master.map((s) => ({ id: s.id, name: s.name, league: s.league, posts: count.get(s.id) ?? 0 }));
  // J1 → J2 → J3 → その他・分類外の順。Array.prototype.sort は安定なので、各リーグ内はマスター順（sort_order）のまま
  const rank = (league: string) => { const i = LEAGUE_ORDER.indexOf(league); return i < 0 ? LEAGUE_ORDER.length : i; };
  list.sort((a, b) => rank(a.league) - rank(b.league));
  const masterPosts = list.reduce((n, s) => n + s.posts, 0);
  return { stadiumPosts: list, customPosts: logs.length - masterPosts };
}

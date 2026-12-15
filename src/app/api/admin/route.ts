import { createClient } from "@supabase/supabase-js";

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
  const { data: { user } } = await createClient(url, key, { auth }).auth.getUser(token);
  // user.email は Google 以外の方法でも登録できるので、Google が確認したメールアドレスで照合する
  const isAdmin = user?.identities?.some((i) => i.provider === "google" && String(i.identity_data?.email).toLowerCase() === admin);
  if (!isAdmin) return notFound();

  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) return problem("環境変数 SUPABASE_SERVICE_ROLE_KEY が設定されていません。");
  const { data, error } = await createClient(url, secret, { auth }).rpc("admin_dashboard");
  if (error) {
    console.error("admin_dashboard", error);
    return problem(error.code === "PGRST202" ? "集計用の関数がありません。supabase/schema.sql を実行してください。" : `集計できませんでした（${error.message}）`);
  }
  return Response.json(data, { headers });
}

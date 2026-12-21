"use client";

import { createClient } from "@supabase/supabase-js";
import { useEffect, useState, type ReactNode } from "react";
import type { AdminData } from "@/lib/admin";
import { T } from "@/lib/master-data";
import { fmtDate } from "@/lib/stats";

const COLOR = "#1f7a4d";
const n = (v: number) => v.toLocaleString("ja-JP");
const md = (day: string) => day.slice(5).replace("-", "/");
const weekday = (day: string) => "日月火水木金土"[new Date(`${day}T00:00:00Z`).getUTCDay()];
const jst = new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });

/** 管理者でなければ null */
async function fetchDashboard(): Promise<AdminData | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  const { data: { session } } = await createClient(url, key).auth.getSession();
  if (!session || session.user.is_anonymous) return null;
  const res = await fetch("/api/admin", { headers: { Authorization: `Bearer ${session.access_token}` }, cache: "no-store" });
  if (res.status === 404) return null;
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.message ?? `集計を取得できませんでした（${res.status}）`);
  return body;
}

export function AdminDashboard() {
  const [data, setData] = useState<AdminData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchDashboard().then(
      (d) => d ? setData(d) : window.location.replace("/"),
      (e) => setError(e instanceof Error ? e.message : String(e)),
    );
  }, []);

  if (!data) {
    return <main className="p-6 font-bold" role={error ? "alert" : "status"}>{error || "確認中…"}</main>;
  }
  const days = [...data.days].reverse();
  const other = data.users.total - data.users.google - data.users.anonymous;
  const topPosts = data.stadiums[0]?.posts ?? 0;
  return (
    <main className="mx-auto max-w-5xl space-y-4 p-4 pb-12">
      <header className="flex flex-wrap items-baseline justify-between gap-2 pt-2">
        <h1 className="text-[24px] font-black">管理者ダッシュボード</h1>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- Supabase クライアントを作り直すため、ページごと読み込む */}
        <a href="/" className="text-[14px] font-bold underline">アプリへ戻る</a>
      </header>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="累計">
        <Tile label="累計ユーザー" value={data.users.total} note={other ? `うち未分類 ${n(other)}` : undefined} />
        <Tile label="Google連携" value={data.users.google} note={share(data.users.google, data.users.total)} />
        <Tile label="匿名" value={data.users.anonymous} note={share(data.users.anonymous, data.users.total)} />
        <Tile label="累計投稿" value={data.posts} />
      </section>

      <section className="grid gap-3 md:grid-cols-3" aria-label="直近30日の推移">
        <Trend title="新規ユーザー" unit="人" points={data.days.map((d) => ({ day: d.day, v: d.newUsers }))} />
        <Trend title="累積ユーザー" unit="人" line points={data.days.map((d) => ({ day: d.day, v: d.totalUsers }))} />
        <Trend title="投稿数" unit="件" points={data.days.map((d) => ({ day: d.day, v: d.posts }))} />
      </section>

      <div className="grid items-start gap-4 md:grid-cols-2">
        <Card title="直近30日の日別一覧" note="利用者は、その日に投稿した人の数">
          <div className="max-h-[440px] overflow-y-auto">
            <table className="w-full text-[14px]">
              <thead className="sticky top-0 bg-white text-[12px] text-slate-500">
                <tr><Th left>日付</Th><Th>新規</Th><Th>累積</Th><Th>投稿</Th><Th>利用者</Th></tr>
              </thead>
              <tbody>
                {days.map((d) => (
                  <tr key={d.day} className={`border-t border-slate-100 ${d.newUsers || d.posts ? "font-bold" : "text-slate-500"}`}>
                    <td className="py-1.5 whitespace-nowrap">{fmtDate(d.day)}（{weekday(d.day)}）</td>
                    {[d.newUsers, d.totalUsers, d.posts, d.activeUsers].map((v, i) => <td key={i} className="py-1.5 text-right tabular-nums">{n(v)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="人気スタジアム TOP10" note="投稿数の累計">
          {data.stadiums.length === 0 && <Empty />}
          <ol className="space-y-2.5">
            {data.stadiums.map((s, i) => (
              <li key={s.name} className="text-[14px]">
                <p className="flex justify-between gap-3"><span><span className="mr-2 inline-block w-5 text-right tabular-nums text-slate-500">{i + 1}</span><span className="font-bold">{s.name}</span></span><span className="font-bold tabular-nums">{n(s.posts)}</span></p>
                <div className="mt-1 ml-7 h-2"><div className="h-full rounded-r" style={{ width: `${(s.posts / topPosts) * 100}%`, background: COLOR }} /></div>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <Card title="各スタジアムの投稿数" note={`会場マスターの全${data.stadiumPosts.length}会場（0件を含む）。J1→J2→J3→その他の順、各リーグ内はマスター順${data.customPosts ? `・ほかに「その他」の会場へ ${n(data.customPosts)}件` : ""}`}>
        <div className="max-h-[440px] overflow-y-auto">
          <table className="w-full text-[14px]">
            <thead className="sticky top-0 bg-white text-[12px] text-slate-500">
              <tr><Th left>スタジアム</Th><Th left>リーグ</Th><Th>投稿</Th></tr>
            </thead>
            <tbody>
              {data.stadiumPosts.map((s) => (
                <tr key={s.id} className={`border-t border-slate-100 ${s.posts ? "font-bold" : "text-slate-500"}`}>
                  <td className="py-1.5 pr-3">{s.name}</td>
                  <td className="py-1.5 pr-3 whitespace-nowrap">{s.league}</td>
                  <td className="py-1.5 text-right tabular-nums">{n(s.posts)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="最新の投稿 20件" note="観戦メモは本人だけに見せる約束なので表示しません">
        {data.latest.length === 0 && <Empty />}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-[14px]">
            <thead className="text-[12px] text-slate-500">
              <tr><Th left>投稿日時</Th><Th left>試合日</Th><Th left>対戦</Th><Th left>スタジアム</Th><Th left>席種</Th><Th>見やすさ</Th><Th>利用者</Th></tr>
            </thead>
            <tbody>
              {data.latest.map((p) => (
                <tr key={p.id} className="border-t border-slate-100">
                  <td className="py-2 pr-3 whitespace-nowrap tabular-nums">{jst.format(new Date(p.createdAt))}</td>
                  <td className="py-2 pr-3 whitespace-nowrap tabular-nums">{fmtDate(p.date)}</td>
                  <td className="py-2 pr-3 whitespace-nowrap font-bold">{T[p.home]?.short ?? p.home} {p.hs}-{p.as} {T[p.away]?.short ?? p.away}</td>
                  <td className="py-2 pr-3">{p.stadium}</td>
                  <td className="py-2 pr-3">{p.seat ?? "–"}</td>
                  <td className="py-2 text-right tabular-nums">{p.view ?? "–"}</td>
                  <td className="py-2 pl-3 text-right whitespace-nowrap">{p.google ? "Google" : "匿名"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </main>
  );
}

const share = (part: number, total: number) => total ? `${Math.round((part / total) * 100)}%` : undefined;

function Tile({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-xs">
      <p className="text-[13px] font-bold text-slate-500">{label}</p>
      <p className="text-[30px] font-black leading-tight">{n(value)}</p>
      {note && <p className="text-[12px] text-slate-500">{note}</p>}
    </div>
  );
}
function Card({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-white p-4 shadow-xs">
      <h2 className="text-[16px] font-black">{title}</h2>
      {note && <p className="text-[12px] text-slate-500">{note}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}
const Th = ({ children, left }: { children: ReactNode; left?: boolean }) => <th className={`py-1.5 font-bold whitespace-nowrap ${left ? "text-left" : "text-right"}`}>{children}</th>;
const Empty = () => <p className="text-[14px] text-slate-500">まだ投稿がありません</p>;

/** 目盛りの上限。1・2・5 × 10^n に切り上げる */
function niceMax(v: number) {
  const base = 10 ** Math.floor(Math.log10(Math.max(v, 1)));
  return [1, 2, 5, 10].map((m) => m * base).find((m) => m >= v)!;
}

/** 1系列の日別グラフ。同じ数値は下の日別一覧でも見られる */
function Trend({ title, unit, points, line }: { title: string; unit: string; points: { day: string; v: number }[]; line?: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(...points.map((p) => p.v)));
  const at = hover === null ? null : points[hover];
  const x = (i: number) => ((i + 0.5) / points.length) * 100;
  const y = (v: number) => 100 - (v / max) * 100;
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i)} ${y(p.v)}`).join("");
  const last = points.length - 1;
  return (
    <figure className="rounded-2xl bg-white p-4 shadow-xs">
      <figcaption className="text-[14px] font-black">{title}<span className="ml-1 text-[12px] font-medium text-slate-500">（{unit}・直近30日）</span></figcaption>
      <div className="mt-6 flex gap-2">
        <div className="flex h-[120px] flex-col justify-between text-right text-[11px] leading-none tabular-nums text-slate-500" aria-hidden="true"><span>{n(max)}</span><span>0</span></div>
        <div className="relative h-[120px] flex-1 border-y border-slate-200" onPointerLeave={() => setHover(null)}>
          {line && (
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
              <path d={`${path}L${x(last)} 100L${x(0)} 100Z`} fill={COLOR} opacity=".1" />
              <path d={path} fill="none" stroke={COLOR} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>
          )}
          <div className="absolute inset-0 flex">
            {points.map((p, i) => (
              <div key={p.day} onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)} className="relative flex flex-1 items-end justify-center px-px">
                {line
                  ? hover === i && <span className="absolute inset-y-0 border-l border-slate-400" />
                  : <span className="w-full max-w-6 rounded-t" style={{ height: `${(p.v / max) * 100}%`, background: COLOR, opacity: hover === null || hover === i ? 1 : 0.45 }} />}
              </div>
            ))}
          </div>
          {line && <span className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white" style={{ left: `${x(hover ?? last)}%`, top: `${y(points[hover ?? last].v)}%`, background: COLOR }} />}
          {at && (
            <p className="pointer-events-none absolute -top-7 whitespace-nowrap rounded-md bg-[#14181f] px-2 py-0.5 text-[12px] text-white" role="status"
              style={{ left: `${x(hover!)}%`, transform: `translateX(-${x(hover!)}%)` }}>{md(at.day)}（{weekday(at.day)}） <b>{n(at.v)}</b>{unit}</p>
          )}
        </div>
      </div>
      <div className="mt-1 flex justify-between pl-6 text-[11px] text-slate-500" aria-hidden="true"><span>{md(points[0].day)}</span><span>{md(points[last].day)}</span></div>
    </figure>
  );
}

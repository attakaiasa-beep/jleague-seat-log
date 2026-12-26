"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { textOn } from "@/lib/color";
import { LEAGUES, LEAGUE_TABS, NEUTRAL, R, T, TEAMS, groupVenues, stadiumsOf, venueName } from "@/lib/master-data";
import { isRoughSeat } from "@/lib/seat-categories";
import { calcStats, fmtDate, SEASON_YEAR } from "@/lib/stats";
import type { Account, AccountNotice, League, StadiumMap, WatchLog } from "@/lib/types";
import { AccountCard } from "./account-card";
import { Icon } from "./icon";
import { SeasonPassPanel } from "./season-pass-panel";
import { SharePanel } from "./share-panel";
import { Sheet, Stars, TeamChip, WeatherChip } from "./ui";

type Props = {
  logs: WatchLog[];
  stadiums: StadiumMap;
  myTeam: string;
  setMyTeam: (id: string) => Promise<void>;
  onEdit: (log: WatchLog) => void;
  onDelete: (id: string) => Promise<void>;
  demo: boolean;
  account: Account | null;
  notice: AccountNotice | null;
  onConnect: (merge: boolean) => Promise<void>;
  onSignOut: () => Promise<void>;
};

export function MyTab({ logs, stadiums, myTeam, setMyTeam, onEdit, onDelete, demo, account, notice, onConnect, onSignOut }: Props) {
  const [share, setShare] = useState<WatchLog | null>(null);
  const [conqLg, setConqLg] = useState<League>(() => stadiums[T[myTeam].home]?.league ?? "J1");
  const [err, setErr] = useState("");
  const [teamErr, setTeamErr] = useState("");
  const [season, setSeason] = useState(false);
  const closeShare = useCallback(() => setShare(null), []);
  const closeSeason = useCallback(() => setSeason(false), []);
  const stats = calcStats(logs, stadiums);
  const leagueVenues = Object.fromEntries(LEAGUES.map(lg => [lg, groupVenues(stadiumsOf(stadiums, lg)).size]));
  const homeVenueCount = LEAGUES.reduce((n, lg) => n + leagueVenues[lg], 0);
  const me = T[myTeam];
  const sorted = [...logs].sort((a, b) => b.date.localeCompare(a.date));
  const pct = (n: number) => stats.decided ? (n / stats.decided) * 100 : 0;

  // 未連携なら「勝敗内訳」の下、連携済みなら最下部に置く。account が null（認証状態が未確定・デモモード）の間はどちらにも出さない
  const linked = account?.kind === "google";
  const accountCard = (className: string) =>
    account && <AccountCard account={account} notice={notice} onConnect={onConnect} onSignOut={onSignOut} className={className} />;

  const changeTeam = async (id: string) => {
    setTeamErr("");
    try { await setMyTeam(id); } catch { setTeamErr("応援クラブをアカウントに保存できませんでした。通信状況を確認して、もう一度選び直してください"); }
  };
  const del = async (id: string) => {
    setErr("");
    try { await onDelete(id); } catch (e) { setErr(`削除できませんでした（${e instanceof Error ? e.message : e}）`); }
  };

  return (
    <div className="pb-6">
      <header className="px-4 pt-5 pb-6 relative overflow-hidden" style={{ background: me.c1, color: textOn(me.c1) }}>
        <div className="absolute right-0 top-0 bottom-0 w-1/3" style={{ background: `linear-gradient(105deg, transparent 0 30%, ${me.c2} 30% 100%)`, opacity: .85 }} aria-hidden="true" />
        <div className="relative">
          <label className="text-[12px] font-bold opacity-80" htmlFor="myteam">応援クラブ・{me.league}</label>
          <div className="relative w-max max-w-full">
            <select id="myteam" value={myTeam} onChange={e => changeTeam(e.target.value)} className="appearance-none bg-transparent text-[26px] font-black pr-8" style={{ color: 'inherit' }}>
              {LEAGUES.map(lg => (
                <optgroup key={lg} label={lg} className="text-black">
                  {TEAMS.filter(t => t.league === lg).map(t => <option key={t.id} value={t.id} className="text-black">{t.name}</option>)}
                </optgroup>
              ))}
            </select>
            <Icon n="chev" className="absolute right-0 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
          <p className="text-[13px] opacity-80">勝敗は記録時の「応援チームの勝敗」で集計</p>
          {teamErr && <p className="mt-2 text-red-700 bg-red-50 rounded-xl px-3 py-2 font-bold text-[13px]" role="alert">{teamErr}</p>}
        </div>
      </header>

      <section className="px-4 -mt-3 relative grid grid-cols-2 gap-3">
        <div className="bg-white rounded-3xl p-4 shadow-xs">
          <p className="text-[13px] font-bold text-slate-500">通算観戦</p>
          <p className="num text-[52px] font-extrabold leading-none mt-1">{stats.n}<span className="text-[18px] text-slate-500 ml-1">試合</span></p>
        </div>
        <div className="bg-[#14181f] text-white rounded-3xl p-4 shadow-xs">
          <p className="text-[13px] font-bold text-white/70">観戦勝率</p>
          <p className="num text-[52px] font-extrabold leading-none mt-1 text-[#ffd60a]">{stats.rate ?? "–"}<span className="text-[20px]">%</span></p>
        </div>
        <div className="bg-white rounded-3xl p-4 shadow-xs col-span-2">
          <div className="flex items-baseline justify-between">
            <p className="text-[13px] font-bold text-slate-500">勝敗内訳</p>
            <p className="num text-[26px] font-extrabold"><span style={{ color: R.W.c }}>{stats.w}</span><span className="text-[15px] text-slate-500">勝 </span><span style={{ color: R.D.c }}>{stats.d}</span><span className="text-[15px] text-slate-500">分 </span><span style={{ color: R.L.c }}>{stats.l}</span><span className="text-[15px] text-slate-500">敗</span></p>
          </div>
          {stats.neutral > 0 && <p className="text-[12px] text-slate-500 text-right">ほかに勝敗なし（中立観戦など）{stats.neutral}試合・勝率の対象外</p>}
          <div className="flex h-4 rounded-full overflow-hidden mt-2 bg-slate-100" role="img" aria-label={`${stats.w}勝${stats.d}分${stats.l}敗`}>
            <span style={{ width: pct(stats.w) + '%', background: R.W.c }} /><span style={{ width: pct(stats.d) + '%', background: R.D.c }} /><span style={{ width: pct(stats.l) + '%', background: R.L.c }} />
          </div>
        </div>
        {!linked && accountCard("col-span-2")}
        <div className="bg-white rounded-3xl p-4 shadow-xs col-span-2">
          <div className="flex items-baseline justify-between">
            <p className="text-[13px] font-bold text-slate-500 flex items-center gap-1"><Icon n="flag" s={15} />スタジアム制覇</p>
            <p className="num text-[34px] font-extrabold leading-none">{stats.venueCount}<span className="text-[18px] text-slate-500"> / {homeVenueCount}会場</span></p>
          </div>
          <p className="text-[12px] text-slate-500 mt-0.5">J1〜J3全60クラブのホーム（味の素スタジアムは2クラブ共用）{stats.otherCount ? `＋その他会場 ${stats.otherCount}` : ''}</p>
          <div className="mt-3 space-y-2">
            {LEAGUES.map(lg => (
              <button key={lg} type="button" onClick={() => setConqLg(lg)} className="w-full flex items-center gap-2 text-left" aria-pressed={conqLg === lg}>
                <span className={`w-9 text-[14px] font-black ${conqLg === lg ? 'text-[#0f3d2e]' : 'text-slate-500'}`}>{lg}</span>
                <span className="flex-1 h-3 rounded-full bg-slate-100 overflow-hidden"><span className="block h-full rounded-full" style={{ width: (stats.byLeague[lg] / leagueVenues[lg] * 100) + '%', background: '#0f3d2e' }} /></span>
                <span className="num w-12 text-right text-[16px] font-extrabold">{stats.byLeague[lg]}<span className="text-slate-400 text-[13px]">/{leagueVenues[lg]}</span></span>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-4 gap-1.5 mt-3" role="group" aria-label="会場一覧のリーグ">
            {LEAGUE_TABS.map(lg => (
              <button key={lg} type="button" onClick={() => setConqLg(lg)} aria-pressed={conqLg === lg}
                className={`min-h-[36px] rounded-lg text-[13px] font-black ${conqLg === lg ? 'bg-[#0f3d2e] text-white' : 'bg-slate-100 text-slate-600'}`}>{lg}</button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {[...groupVenues(stadiumsOf(stadiums, conqLg))].map(([name, ids]) => {
              const n = logs.filter(l => ids.includes(l.stadiumId)).length;
              return <span key={name} className={`text-[12px] font-bold px-2.5 py-1 rounded-full ${n ? 'bg-[#0f3d2e] text-white' : 'bg-slate-100 text-slate-400'}`}>{n ? '✓ ' : ''}{name}{n ? ` ×${n}` : ''}</span>;
            })}
          </div>
        </div>
      </section>

      <section className="px-4 pt-4">
        <button type="button" onClick={() => setSeason(true)} className="w-full min-h-[56px] rounded-3xl bg-[#16325c] text-white px-4 py-3 flex items-center gap-3 text-left shadow-xs">
          <span className="w-10 h-10 rounded-xl bg-white/15 grid place-items-center shrink-0"><Icon n="cal" s={20} /></span>
          <span className="flex-1 min-w-0">
            <span className="block text-[15px] font-black">{SEASON_YEAR}年の観戦まとめを作る</span>
            <span className="block num text-[13px] font-extrabold tracking-wider text-white/70">{SEASON_YEAR} SEASON PASS</span>
          </span>
          <span className="num font-extrabold text-[16px]" aria-hidden="true">𝕏</span>
        </button>
      </section>

      <section className="px-4 pt-5 space-y-3">
        <h2 className="text-[18px] font-black">観戦ログ</h2>
        {err && <p className="text-red-700 bg-red-50 rounded-xl px-3 py-2 font-bold text-[14px]" role="alert">{err}</p>}
        {sorted.length === 0 && <p className="bg-white rounded-3xl p-6 text-center text-slate-500 font-bold">まだ記録がありません</p>}
        {sorted.map(l => {
          const r = l.result ? R[l.result] : NEUTRAL;
          return (
            <article key={l.id} className="bg-white rounded-3xl shadow-xs overflow-hidden flex">
              <div className="w-14 shrink-0 grid place-items-center text-white" style={{ background: r.c }}>
                {l.result ? <span className="text-[24px] font-black">{r.label}</span> : <span className="text-[13px] font-black text-center leading-tight">勝敗<br />なし</span>}
              </div>
              <div className="flex-1 min-w-0 p-3.5">
                <p className="text-[12px] text-slate-500 font-bold">{fmtDate(l.date)}・{venueName(stadiums[l.stadiumId])}</p>
                <div className="flex items-center gap-2 mt-1 flex-wrap">
                  <TeamChip id={l.home} /><span className="num text-[22px] font-extrabold">{l.hs} - {l.as}</span><TeamChip id={l.away} />
                </div>
                <div className="flex items-center gap-2 mt-1.5 text-[13px] text-slate-600 flex-wrap">
                  {l.weather && <WeatherChip w={l.weather} small />}{l.seatCategory && <span className="font-black text-slate-800">{l.seatCategory}</span>}{!isRoughSeat(l) && <span className="font-bold">{l.area}・{l.tier}</span>}<Stars v={l.view} s={13} />
                </div>
                {l.memo && <p className="text-[14px] text-slate-700 mt-1.5 leading-relaxed">{l.memo}</p>}
                {l.impressions && (
                  <div className="mt-2 bg-amber-50 rounded-xl px-3 py-2">
                    <p className="text-[11px] font-black text-amber-900">観戦メモ・感想</p>
                    <p className="text-[14px] text-slate-800 leading-relaxed whitespace-pre-wrap break-words">{l.impressions}</p>
                  </div>
                )}
                <div className="flex gap-2 mt-3">
                  <button onClick={() => setShare(l)} aria-label="シェア用カードを表示" className="flex-1 min-h-[44px] rounded-xl bg-[#14181f] text-white text-[14px] font-bold flex items-center justify-center gap-1.5">
                    <span className="num font-extrabold text-[16px]">𝕏</span>シェア
                  </button>
                  <button onClick={() => onEdit(l)} className="min-h-[44px] px-3 rounded-xl bg-slate-100 text-slate-800 text-[13px] font-bold flex items-center gap-1" aria-label={`${fmtDate(l.date)}のログを編集`}><Icon n="pen" s={14} />編集</button>
                  <button onClick={() => del(l.id)} className="min-h-[44px] px-3 rounded-xl bg-slate-100 text-slate-500 text-[13px] font-bold" aria-label="このログを削除">削除</button>
                </div>
              </div>
            </article>
          );
        })}
        {demo && <p className="text-[12px] text-slate-400 text-center">初期表示のログは試作用のサンプルです</p>}
      </section>

      {linked && accountCard("px-4 pt-5")}

      <footer className="px-4 pt-4 text-center">
        <Link href="/privacy" className="inline-flex items-center min-h-[44px] px-3 text-[13px] text-slate-500 underline">プライバシーポリシー</Link>
      </footer>

      <Sheet open={!!share} onClose={closeShare} title="シェア用カード" dark>
        {share && <SharePanel key={share.id} log={share} stats={stats} stadiums={stadiums} />}
      </Sheet>
      <Sheet open={season} onClose={closeSeason} title={`${SEASON_YEAR} SEASON PASS`} dark>
        <SeasonPassPanel logs={logs} stadiums={stadiums} myTeam={myTeam} />
      </Sheet>
    </div>
  );
}

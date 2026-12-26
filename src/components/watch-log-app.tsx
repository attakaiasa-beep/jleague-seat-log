"use client";

import { useEffect, useMemo, useState } from "react";
import { DEFAULT_STADIUM, DEFAULT_TEAM, T, toStadiumMap } from "@/lib/master-data";
import { store } from "@/lib/store";
import type { Account, AccountNotice, NewVenue, NewWatchLog, Review, StadiumMap, WatchLog } from "@/lib/types";
import { Icon } from "./icon";
import { MyTab } from "./my-tab";
import { RecordTab } from "./record-tab";
import { SeatsTab } from "./seats-tab";

const TEAM_KEY = "jlog-my-team";
const NAV = [
  { k: "seats", label: "座席を探す", i: "search" },
  { k: "record", label: "記録をつける", i: "pen" },
  { k: "my", label: "マイページ", i: "user" },
] as const;

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** この端末で選んだ応援クラブ。選んだことがなければ null */
function savedTeam() {
  try {
    const id = localStorage.getItem(TEAM_KEY);
    if (id && T[id]) return id;
  } catch {}
  return null;
}
function rememberTeam(id: string) {
  try { localStorage.setItem(TEAM_KEY, id); } catch {}
}

export function WatchLogApp() {
  const [tab, setTab] = useState<(typeof NAV)[number]["k"]>("seats");
  const [stadiums, setStadiums] = useState<StadiumMap | null>(null);
  const [logs, setLogs] = useState<WatchLog[]>([]);
  const [myTeam, setMyTeamState] = useState(DEFAULT_TEAM);
  const [stadiumId, setStadiumId] = useState(DEFAULT_STADIUM);
  const [editing, setEditing] = useState<WatchLog | null>(null);
  const [reviews, setReviews] = useState<{ stadiumId: string; list: Review[]; error: string | null } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [notice, setNotice] = useState<AccountNotice | null>(null);
  const [toast, setToast] = useState<{ log: WatchLog; edited: boolean } | null>(null);

  useEffect(() => {
    store.load().then(
      (d) => {
        const local = savedTeam();
        const cloud = d.team && T[d.team] ? d.team : null;
        setMyTeamState(cloud ?? local ?? DEFAULT_TEAM);
        if (cloud) rememberTeam(cloud);
        // 連携済みで未保存なら、この端末で選んだクラブを引き継ぐ。初期値のままの端末からは保存しない。失敗しても次に開いたときに再試行する
        else if (d.team === null && local) store.saveTeam(local).catch(() => {});
        setLogs(d.logs);
        setAccount(d.account);
        setNotice(d.notice);
        if (d.notice) setTab("my"); // Google から戻ってきた
        setStadiums(toStadiumMap(d.stadiums));
      },
      (e) => setLoadError(message(e)),
    );
  }, []);

  // 会場を切り替えたとき、または自分の記録が増減したときに読み直す
  useEffect(() => {
    let stale = false;
    store.reviews(stadiumId).then(
      (list) => { if (!stale) setReviews({ stadiumId, list, error: null }); },
      (e) => { if (!stale) setReviews({ stadiumId, list: [], error: message(e) }); },
    );
    return () => { stale = true; };
  }, [stadiumId, logs]);

  useEffect(() => { window.scrollTo(0, 0); }, [tab, editing]);

  const myLogIds = useMemo(() => new Set(logs.map((l) => l.id)), [logs]);

  const setMyTeam = (id: string) => {
    setMyTeamState(id);
    rememberTeam(id);
    return store.saveTeam(id);
  };
  // タブを移ると、編集中の内容は破棄する
  const openTab = (k: typeof tab) => {
    setEditing(null);
    setTab(k);
  };
  const edit = (log: WatchLog) => {
    setToast(null);
    setEditing(log);
    setTab("record");
  };
  const submit = async (input: NewWatchLog, venue: NewVenue | null) => {
    const { log, stadium } = editing ? await store.updateLog(editing.id, input, venue) : await store.createLog(input, venue);
    if (stadium) setStadiums((p) => ({ ...p, [stadium.id]: stadium }));
    if (editing) {
      setLogs((p) => p.map((l) => (l.id === log.id ? log : l)));
      setToast({ log, edited: true });
      return openTab("my");
    }
    setLogs((p) => [...p, log]);
    setAccount((p) => (p?.kind === "none" ? { kind: "anonymous" } : p)); // 最初の記録で匿名ユーザーができる
    setStadiumId(log.stadiumId);
    setToast({ log, edited: false });
    window.scrollTo(0, 0);
  };
  const del = async (id: string) => {
    await store.deleteLog(id);
    setLogs((p) => p.filter((l) => l.id !== id));
  };

  const signOut = async () => {
    await store.signOut();
    window.location.reload();
  };

  if (!stadiums) {
    return (
      <div className="max-w-md mx-auto min-h-screen bg-[#0f3d2e] text-white px-5 py-10 font-bold" role={loadError ? "alert" : "status"}>
        {loadError ? (
          <>
            <p>データを読み込めませんでした</p>
            <p className="text-[13px] text-white/75 mt-1 break-words">{loadError}</p>
            <button onClick={() => window.location.reload()} className="mt-4 min-h-[44px] px-5 rounded-xl bg-[#ffd60a] text-black font-black">再読み込み</button>
          </>
        ) : "観戦ログを読み込み中…"}
      </div>
    );
  }

  const current = reviews?.stadiumId === stadiumId ? reviews : null;

  return (
    <div className="max-w-md mx-auto min-h-screen bg-[#eef1ee] relative pb-[84px] shadow-2xl">
      {tab === 'seats' && <SeatsTab reviews={current && current.list} error={current && current.error} myLogIds={myLogIds} stadiums={stadiums} demo={store.demo} stadiumId={stadiumId} setStadiumId={setStadiumId} />}
      {tab === 'record' && <RecordTab key={editing?.id ?? "new"} stadiums={stadiums} myTeam={myTeam} editing={editing} onCancel={() => openTab("my")} onSubmit={submit} />}
      {tab === 'my' && <MyTab account={account} notice={notice} onConnect={store.connectGoogle} onSignOut={signOut} stadiums={stadiums} demo={store.demo} logs={logs} myTeam={myTeam} setMyTeam={setMyTeam} onEdit={edit} onDelete={del} />}

      {toast && (
        <div className="fixed left-0 right-0 bottom-[84px] z-40 px-4 max-w-md mx-auto" role="status">
          <div className="bg-[#14181f] text-white rounded-2xl p-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <span className="w-9 h-9 rounded-full bg-[#ffd60a] text-black grid place-items-center shrink-0"><Icon n="check" sw={3} /></span>
              <div className="flex-1">
                <p className="font-black">{toast.edited ? "記録を更新しました" : "記録しました"}</p>
                <p className="text-[13px] text-white/70">マイページの戦績と、{stadiums[toast.log.stadiumId].name}の座席レビューに反映済みです。</p>
              </div>
              <button onClick={() => setToast(null)} className="w-9 h-9 grid place-items-center" aria-label="閉じる"><Icon n="x" s={16} /></button>
            </div>
            {!toast.edited && <div className="grid grid-cols-2 gap-2 mt-3">
              <button onClick={() => { openTab('my'); setToast(null); }} className="min-h-[44px] rounded-xl bg-white/10 font-bold text-[14px]">戦績を見る</button>
              <button onClick={() => { setStadiumId(toast.log.stadiumId); openTab('seats'); setToast(null); }} className="min-h-[44px] rounded-xl bg-[#ffd60a] text-black font-black text-[14px]">レビューを見る</button>
            </div>}
          </div>
        </div>
      )}

      <nav className="fixed bottom-0 left-0 right-0 z-30 max-w-md mx-auto bg-white border-t border-slate-200 grid grid-cols-3 pb-[env(safe-area-inset-bottom)]" aria-label="メイン">
        {NAV.map(n => {
          const on = tab === n.k;
          return (
            <button key={n.k} onClick={() => { openTab(n.k); setToast(null); }} aria-current={on ? 'page' : undefined}
              className={`h-[76px] flex flex-col items-center justify-center gap-1 text-[12px] font-bold ${on ? 'text-[#0f3d2e]' : 'text-slate-400'}`}>
              {n.k === 'record'
                ? <span className={`w-12 h-12 -mt-5 rounded-2xl grid place-items-center shadow-lg ${on ? 'bg-[#0f3d2e] text-[#ffd60a]' : 'bg-[#ffd60a] text-black'}`}><Icon n={n.i} s={22} /></span>
                : <span className={`px-4 py-1 rounded-full ${on ? 'bg-[#ffd60a]/60' : ''}`}><Icon n={n.i} s={22} /></span>}
              {n.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

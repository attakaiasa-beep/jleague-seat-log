"use client";

import { useState } from "react";
import type { Account, AccountNotice } from "@/lib/types";

type Props = {
  account: Account;
  notice: AccountNotice | null;
  /** merge: この端末の匿名の記録を、既に使われている Google アカウントへまとめる */
  onConnect: (merge: boolean) => Promise<void>;
  onSignOut: () => Promise<void>;
  /** 置き場所に合わせた外側の余白・グリッド幅 */
  className?: string;
};

function GoogleMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

export function AccountCard({ account, notice, onConnect, onSignOut, className }: Props) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setErr("");
    try { await action(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  const conflict = notice?.tone === "conflict" && account.kind === "anonymous";

  return (
    <section className={className} aria-label="アカウント">
      <div className="bg-white rounded-3xl p-4 shadow-xs">
        {account.kind === "google" ? (
          <div className="flex items-center gap-3">
            <GoogleMark />
            <div className="flex-1 min-w-0">
              <p className="text-[14px] font-black">Googleアカウント連携中</p>
              <p className="text-[12px] text-slate-500 truncate">{account.email}</p>
            </div>
            <button onClick={() => run(onSignOut)} disabled={busy} className="min-h-[44px] px-3 rounded-xl bg-slate-100 text-slate-600 font-bold text-[13px] disabled:opacity-60">ログアウト</button>
          </div>
        ) : (
          <>
            <button onClick={() => run(() => onConnect(conflict))} disabled={busy}
              className="w-full min-h-[48px] px-3 rounded-xl border-2 border-slate-300 bg-white flex items-center justify-center gap-2 font-black text-[14px] disabled:opacity-60">
              <GoogleMark />{busy ? "Googleに接続中…" : conflict ? "記録をまとめてログイン" : "Googleアカウント連携（データ引き継ぎ）"}
            </button>
            {!conflict && (
              <p className="text-[12px] text-slate-500 mt-2">
                {account.kind === "anonymous"
                  ? "今の記録はこのブラウザだけに紐づいています。連携すると、機種変更後や別のブラウザでも同じ記録を見られます。"
                  : "連携済みの方は、同じGoogleアカウントで過去の記録を復元できます。連携しなくても記録できます。"}
              </p>
            )}
          </>
        )}
        {notice && !err && (
          <p role={notice.tone === "error" ? "alert" : "status"}
            className={`mt-2 rounded-xl px-3 py-2 font-bold text-[13px] ${notice.tone === "error" ? "text-red-700 bg-red-50" : notice.tone === "conflict" ? "text-amber-900 bg-amber-50" : "text-emerald-900 bg-emerald-50"}`}>{notice.text}</p>
        )}
        {err && <p role="alert" className="mt-2 text-red-700 bg-red-50 rounded-xl px-3 py-2 font-bold text-[13px] break-words">{err}</p>}
      </div>
    </section>
  );
}

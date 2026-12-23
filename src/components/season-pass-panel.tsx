"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { venueName } from "@/lib/master-data";
import { normalizeXId, renderSeasonCard, seasonFileName } from "@/lib/season-card";
import { matchLabel, seasonShareText, seasonSummary, SEASON_YEAR } from "@/lib/stats";
import type { StadiumMap, WatchLog } from "@/lib/types";
import { ShareCard } from "./share-panel";

const X_ID_KEY = "jlog-x-id";
const NONE = "";

function savedXId() {
  try {
    return localStorage.getItem(X_ID_KEY) ?? "";
  } catch {
    return "";
  }
}

/** 入力が落ち着いてから値を返す（1文字ごとに画像を作り直さない） */
function useDebounced<V>(value: V, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** 年間まとめカード（SEASON PASS）の設定とシェア */
export function SeasonPassPanel({ logs, stadiums, myTeam }: { logs: WatchLog[]; stadiums: StadiumMap; myTeam: string }) {
  const summary = useMemo(() => seasonSummary(logs, stadiums), [logs, stadiums]);
  // 初期値はその年の最新の試合
  const [bestId, setBestId] = useState(() => summary.matches[0]?.id ?? NONE);
  const [xId, setXIdState] = useState(savedXId);
  const cardXId = useDebounced(xId, 400);

  const setXId = (v: string) => {
    setXIdState(v);
    try { localStorage.setItem(X_ID_KEY, v); } catch {}
  };

  const best = summary.matches.find((m) => m.id === bestId) ?? null;
  const render = useCallback(
    () => renderSeasonCard({ summary, best, xId: cardXId, myTeam, stadiums }),
    [summary, best, cardXId, myTeam, stadiums],
  );

  if (!summary.n) {
    return (
      <p className="rounded-xl bg-white/10 p-4 text-[14px] leading-relaxed">
        {SEASON_YEAR}年の観戦記録がまだないため、SEASON PASS は作れません。{SEASON_YEAR}年の試合を記録すると作れるようになります。
      </p>
    );
  }

  const field = "mt-1 w-full min-h-[44px] rounded-xl bg-white/10 px-3 text-[14px] font-bold text-white";
  const preview = normalizeXId(xId);
  return (
    <>
      <div className="space-y-3 mb-4">
        <div>
          <label htmlFor="best-match" className="text-[12px] font-bold text-white/75">BEST MATCH {SEASON_YEAR}</label>
          <select id="best-match" value={bestId} onChange={(e) => setBestId(e.target.value)} className={field}>
            {summary.matches.map((m) => {
              const st = stadiums[m.stadiumId];
              return <option key={m.id} value={m.id} className="text-black">{matchLabel(m)}{st ? `（${venueName(st)}）` : ""}</option>;
            })}
            <option value={NONE} className="text-black">表示しない</option>
          </select>
        </div>
        <div>
          <label htmlFor="x-id" className="text-[12px] font-bold text-white/75">Xアカウント（任意）</label>
          <input id="x-id" value={xId} onChange={(e) => setXId(e.target.value)} placeholder="@your_id" maxLength={50}
            autoComplete="off" autoCapitalize="none" spellCheck={false} className={`${field} placeholder:text-white/40`} />
          <p className="mt-1 text-[12px] text-white/60">{preview ? `カードに ${preview} と表示します` : "空欄のときはカードに表示しません"}。この端末だけに保存します。</p>
        </div>
      </div>
      <ShareCard render={render} fileName={seasonFileName(SEASON_YEAR)} text={seasonShareText(summary, best)} />
    </>
  );
}

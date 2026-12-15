"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { AREAS, DISTS, LEAGUES, NEUTRAL, RESULTS, ROOFS, ROOF_ICON, T, TEAMS, TIERS, WEATHERS, WEATHER_ICON, homeClubOf } from "@/lib/master-data";
import { ROUGH_SEATS, ROUGH_SEAT_NAMES, isRoughSeat, seatGroupsOf, seatNamesOf } from "@/lib/seat-categories";
import { FIRST_MATCH_DAY, judgeResult, todayStr } from "@/lib/stats";
import type { MatchResult, NewVenue, NewWatchLog, StadiumMap, WatchLog, Weather } from "@/lib/types";
import { Icon } from "./icon";
import { NEW_VENUE, StadiumPicker } from "./stadium-picker";
import { Seg, Stars } from "./ui";

/** スコアは入力途中の空欄を扱うため文字列で持つ */
type Form = Omit<NewWatchLog, "hs" | "as" | "result" | "seatCategory" | "weather"> & {
  hs: string; as: string; result: MatchResult | ""; weather: Weather | "";
  /** 席種ドロップダウンの値。FREE_SEAT のときは seatFree の入力を使う */
  seat: string; seatFree: string;
  /** 大まかなエリアで指定する。seat には ROUGH_SEATS の名前が入る */
  rough: boolean;
  /** 会場を自分で選んだ。以後はホームクラブを変えても会場を動かさない（特別開催・中立開催のため） */
  stadiumPicked: boolean;
};
const FREE_SEAT = "__free";
const MAX_IMPRESSIONS = 400; // schema.sql の watch_logs.impressions と揃える
const SEAT_MODES = [{ k: "detail", label: "席種から選ぶ" }, { k: "rough", label: "大まかに選ぶ" }] as const;
/** 席種から選ぶときのエリアと階層の初期値 */
const DEFAULT_SEAT = { area: "メイン", tier: "1階中〜後列", seat: "", seatFree: "" } as const;

/** 新規の記録。応援クラブとその本拠地から始める */
function blankForm(myTeam: string): Form {
  const away = TEAMS.find(t => t.id !== myTeam)!.id;
  return { date: todayStr(), stadiumId: T[myTeam].home, stadiumPicked: false, home: myTeam, away, hs: "0", as: "0", result: judgeResult(myTeam, myTeam, away, 0, 0) ?? "", ...DEFAULT_SEAT, rough: false, weather: "", view: 0, roof: "屋根あり", distance: "標準", memo: "", impressions: "" };
}

/** 保存済みの記録を、そのままフォームに戻す */
function formOf(log: WatchLog, stadiums: StadiumMap): Form {
  const rough = isRoughSeat(log), seat = log.seatCategory ?? "";
  const listed = rough || !seat || seatNamesOf(stadiums[log.stadiumId]).includes(seat);
  return {
    date: log.date, stadiumId: log.stadiumId, stadiumPicked: true, home: log.home, away: log.away,
    hs: String(log.hs), as: String(log.as), result: log.result ?? "",
    area: log.area, tier: log.tier, rough, seat: listed ? seat : FREE_SEAT, seatFree: listed ? "" : seat,
    weather: log.weather ?? "", view: log.view, roof: log.roof, distance: log.distance, memo: log.memo, impressions: log.impressions,
  };
}

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="bg-white rounded-3xl p-4 shadow-xs">
      <div className="flex items-baseline justify-between mb-2"><p className="text-[14px] font-black">{label}</p>{hint && <p className="text-[12px] text-slate-500">{hint}</p>}</div>
      {children}
    </div>
  );
}

type Props = {
  myTeam: string;
  stadiums: StadiumMap;
  /** 渡すと、その記録の編集になる。対象を変えるときは key も変えること */
  editing: WatchLog | null;
  onCancel: () => void;
  onSubmit: (log: NewWatchLog, venue: NewVenue | null) => Promise<void>;
};

/** 会場が変わったら、前の会場の席種は選び直してもらう。大まかな区分は全会場共通なので残す */
function withStadium(prev: Form, next: Form): Form {
  return prev.rough || prev.stadiumId === next.stadiumId ? next : { ...next, seat: "", seatFree: "" };
}

export function RecordTab({ myTeam, stadiums, editing, onCancel, onSubmit }: Props) {
  const [f, setF] = useState(() => editing ? formOf(editing, stadiums) : blankForm(myTeam));
  const [nv, setNv] = useState<NewVenue>({ name: "", pref: "" });
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF(p => ({ ...p, [k]: v }));
  // 対戦カードかスコアが変わったら勝敗を自動判定（手動で変更も可）
  const setMatch = (patch: (p: Form) => Partial<Pick<Form, "home" | "away" | "hs" | "as" | "stadiumId" | "stadiumPicked">>) => setF(p => {
    const next = withStadium(p, { ...p, ...patch(p) });
    // 会場だけが変わったときは、手動で選んだ勝敗を残す
    if (next.home === p.home && next.away === p.away && next.hs === p.hs && next.as === p.as) return next;
    // 応援チームが出ない対戦カードに変えたら、前の勝敗は残さず「中立・なし」に戻す
    if ((next.home !== p.home || next.away !== p.away) && next.home !== myTeam && next.away !== myTeam) return { ...next, result: "" };
    if (next.hs === "" || next.as === "") return next;
    return { ...next, result: judgeResult(myTeam, next.home, next.away, +next.hs, +next.as) ?? next.result };
  });

  // 本拠地とするクラブが1つに決まる会場なら、ホームにセットする（手動で変更も可）
  const pickStadium = (stadiumId: string) => setMatch(p => {
    const home = homeClubOf(stadiums[stadiumId]) ?? p.home;
    // アウェイに選んでいたクラブがホームになるときは、ホームとアウェイを入れ替える
    return { stadiumId, stadiumPicked: true, home, away: home === p.away ? p.home : p.away };
  });
  const pickTeam = (side: "home" | "away", id: string) => setMatch(p => ({
    [side]: id,
    ...(side === "home" && !p.stadiumPicked && !stadiums[p.stadiumId]?.clubs.includes(id) ? { stadiumId: T[id].home } : {}),
  }));

  const seatGroups = seatGroupsOf(stadiums[f.stadiumId]);
  const pickSeat = (seat: string) => setF(p => ({ ...p, seat, area: seatGroups.find(g => g.seats.includes(seat))?.area ?? p.area }));
  const pickRough = (name: string) => {
    const { area, tier } = ROUGH_SEATS.find(s => s.name === name)!;
    setF(p => ({ ...p, seat: name, area, tier }));
  };
  // 大まかな区分の「エリア不明」などは席種側の選択肢にないので、切り替えたら選び直してもらう
  const setRough = (rough: boolean) => setF(p => p.rough === rough ? p : { ...p, ...DEFAULT_SEAT, rough });

  const sel = "w-full appearance-none bg-slate-50 border-2 border-slate-200 rounded-xl px-3 py-2.5 font-bold";
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!(f.date >= FIRST_MATCH_DAY && f.date <= todayStr())) return setErr("観戦日は、Jリーグ開幕（1993年5月15日）から今日までの日付にしてください");
    if (f.home === f.away) return setErr("ホームとアウェイに同じクラブは選べません");
    if (f.hs === "" || f.as === "") return setErr("スコアを入力してください");
    if (!f.weather) return setErr("当日の天気を選んでください");
    const seatCategory = f.seat === FREE_SEAT ? f.seatFree.trim() : f.seat;
    if (!seatCategory) return setErr(f.rough ? "大まかなエリアを選んでください" : f.seat === FREE_SEAT ? "席種・詳細エリアを入力してください" : "席種・詳細エリアを選んでください");
    if (seatCategory.length > 40 || f.memo.length > 140) return setErr("席種は40文字、メモは140文字までにしてください");
    if (f.impressions.length > MAX_IMPRESSIONS) return setErr(`観戦メモは${MAX_IMPRESSIONS}文字までにしてください`);
    if (!f.view) return setErr("見やすさを★で評価してください");
    const venue = f.stadiumId === NEW_VENUE ? { name: nv.name.trim(), pref: nv.pref.trim() } : null;
    if (venue && !venue.name) return setErr("「その他」の会場名を入力してください");
    if (venue && (venue.name.length > 40 || venue.pref.length > 30)) return setErr("会場名は40文字、所在地は30文字までにしてください");
    if (venue && Object.values(stadiums).some(s => s.venueGroup === venue.name)) return setErr(`「${venue.name}」はスタジアム一覧にあります。主催クラブに合うほうを選んでください`);
    setErr("");
    setSaving(true);
    try {
      const { date, home, away, area, tier, view, roof, distance } = f;
      await onSubmit({
        date, stadiumId: f.stadiumId, home, away, hs: +f.hs, as: +f.as, result: f.result || null,
        area, tier, seatCategory, weather: f.weather, view, roof, distance, memo: f.memo.trim(), impressions: f.impressions.trim(),
      }, venue);
      if (editing) return; // 画面はこのあと閉じられる
      setNv({ name: "", pref: "" });
      setF({ ...blankForm(myTeam), rough: f.rough });
    } catch (e) {
      setErr(`保存できませんでした。入力内容は残っています（${e instanceof Error ? e.message : e}）`);
    } finally {
      setSaving(false);
    }
  };
  const scoreBtn = (k: "hs" | "as", d: number) => setMatch(p => ({ [k]: String(Math.max(0, Math.min(20, (+p[k] || 0) + d))) }));

  return (
    <form onSubmit={submit} className="pb-6">
      <header className="bg-[#0f3d2e] text-white px-4 pt-5 pb-5">
        <p className="text-[13px] font-bold text-[#ffd60a]">{editing ? "保存済みの内容を修正できます" : "1試合 = 1ログ = 1レビュー"}</p>
        <h1 className="text-[28px] font-black leading-tight mt-0.5">{editing ? "観戦記録を編集" : "今日の観戦を記録"}</h1>
        <p className="text-[13px] text-white/75 mt-1">座席の項目は「座席を探す」に匿名レビューとしても掲載されます。</p>
      </header>

      <div className="px-4 pt-4 space-y-3">
        <Field label="試合">
          <label className="block"><span className="text-[12px] text-slate-500 font-bold">観戦日</span>
            <input type="date" min={FIRST_MATCH_DAY} max={todayStr()} value={f.date} onChange={e => set('date', e.target.value)} className={sel} required /></label>
          <div className="mt-3">
            <span className="text-[12px] text-slate-500 font-bold">スタジアム <span className="font-medium">・選ぶとホームクラブも切り替わります</span></span>
            <div className="mt-1"><StadiumPicker stadiums={stadiums} value={f.stadiumId} onChange={pickStadium} venue={{ value: nv, onChange: setNv }} /></div>
          </div>

          <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-2 items-end">
            {([["home", "hs", "ホーム"], null, ["away", "as", "アウェイ"]] as const).map(x => x === null ? (
              <span key="vs" className="num text-[22px] font-extrabold text-slate-400 pb-14">VS</span>
            ) : (
              <div key={x[0]}>
                <span className="text-[12px] text-slate-500 font-bold">{x[2]}</span>
                <div className="h-1.5 rounded-full mb-1 flex overflow-hidden"><span className="flex-1" style={{ background: T[f[x[0]]].c1 }} /><span className="flex-1" style={{ background: T[f[x[0]]].c2 }} /></div>
                <select value={f[x[0]]} onChange={e => pickTeam(x[0], e.target.value)} className={sel + ' text-[15px]'} aria-label={`${x[2]}クラブ`}>
                  {LEAGUES.map(lg => (
                    <optgroup key={lg} label={lg}>
                      {TEAMS.filter(t => t.league === lg).map(t => <option key={t.id} value={t.id}>{t.short}{t.id === myTeam ? '（応援）' : ''}</option>)}
                    </optgroup>
                  ))}
                </select>
                <div className="flex items-center mt-2 bg-slate-50 rounded-xl border-2 border-slate-200">
                  <button type="button" onClick={() => scoreBtn(x[1], -1)} className="w-11 h-12 text-[22px] font-black text-slate-500" aria-label={`${x[2]}のスコアを1減らす`}>−</button>
                  <input inputMode="numeric" value={f[x[1]]} onFocus={e => e.target.select()} onChange={e => { const v = e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 2); setMatch(() => ({ [x[1]]: v })); }} placeholder="-"
                    className="num w-full text-center bg-transparent text-[28px] font-extrabold" aria-label={`${x[2]}のスコア`} />
                  <button type="button" onClick={() => scoreBtn(x[1], 1)} className="w-11 h-12 text-[22px] font-black text-slate-500" aria-label={`${x[2]}のスコアを1増やす`}>＋</button>
                </div>
              </div>
            ))}
          </div>

          <p className="text-[12px] text-slate-500 font-bold mt-3 mb-1">応援チーム（{T[myTeam].short}）の勝敗 <span className="font-medium">・任意。出場した試合はスコアから自動入力</span></p>
          <Seg options={[...RESULTS, NEUTRAL]} value={f.result} onChange={v => set('result', v)}
            render={(o, on) => <span className={`font-black ${o.k ? "text-[18px]" : "text-[12px] whitespace-nowrap tracking-tight"}`} style={{ color: on ? '#fff' : o.c }}>{o.label}</span>} />

          <p className="text-[12px] text-slate-500 font-bold mt-3 mb-1">当日の天気</p>
          <Seg options={WEATHERS} value={f.weather} onChange={v => set('weather', v)} render={o => <span className="inline-flex items-center gap-1"><Icon n={WEATHER_ICON[o]} s={16} />{o}</span>} />
        </Field>

        <Field label="座席">
          <Seg options={SEAT_MODES} value={f.rough ? "rough" : "detail"} onChange={v => setRough(v === "rough")} render={o => o.label} />
          {f.rough ? (
            <div className="mt-3">
              <p className="text-[12px] text-slate-500 font-bold mb-1">大まかなエリア <span className="font-medium">・覚えている範囲で選べます</span></p>
              <Seg options={ROUGH_SEAT_NAMES} value={f.seat} onChange={pickRough} cols={2}
                render={o => o.split(/ |(?=（)/).map(t => <span key={t} className="inline-block mx-0.5">{t}</span>)} />
            </div>
          ) : (
            <div className="mt-3">
              <label htmlFor="seat" className="block text-[12px] text-slate-500 font-bold mb-1">席種・詳細エリア <span className="font-medium">・選ぶとエリアも切り替わります</span></label>
              <div className="relative">
                <select id="seat" value={f.seat} onChange={e => pickSeat(e.target.value)} className={sel + ' pr-9'}>
                  <option value="" disabled>選択してください</option>
                  {seatGroups.map(g => (
                    <optgroup key={g.label} label={g.label}>
                      {g.seats.map(s => <option key={s} value={s}>{s}</option>)}
                    </optgroup>
                  ))}
                  <option value={FREE_SEAT}>その他（自由入力）</option>
                </select>
                <Icon n="chev" className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-500" />
              </div>
              {f.seat === FREE_SEAT && (
                <input value={f.seatFree} onChange={e => set('seatFree', e.target.value.slice(0, 40))} placeholder="席種・エリア名（例：バックスタンド立見）"
                  className="mt-2 w-full bg-white border-2 border-slate-200 rounded-xl px-3 py-2.5 font-bold" aria-label="席種・詳細エリア名" />
              )}
              <p className="text-[12px] text-slate-500 font-bold mt-3 mb-1">エリア</p>
              <Seg options={AREAS} value={f.area} onChange={v => set('area', v)} cols={2} />
              <p className="text-[12px] text-slate-500 font-bold mt-3 mb-1">階層</p>
              <Seg options={TIERS} value={f.tier} onChange={v => set('tier', v)} />
            </div>
          )}
        </Field>

        <Field label="見やすさ" hint={f.view ? ['', 'かなり見づらい', 'やや見づらい', 'ふつう', '見やすい', '最高'][f.view] : 'タップで評価'}>
          <Stars v={f.view} onChange={v => set('view', v)} />
        </Field>

        <Field label="屋根・濡れやすさ">
          <Seg options={ROOFS} value={f.roof} onChange={v => set('roof', v)} render={o => <span className="inline-flex items-center gap-1"><Icon n={ROOF_ICON[o]} s={16} />{o}</span>} />
        </Field>

        <Field label="ピッチまでの距離">
          <Seg options={DISTS} value={f.distance} onChange={v => set('distance', v)} />
        </Field>

        <Field label="座席のひとことメモ" hint={<span className={f.memo.length > 140 ? 'text-red-600 font-bold' : ''}>{f.memo.length} / 140</span>}>
          <textarea value={f.memo} onChange={e => set('memo', e.target.value.slice(0, 140))} rows={3} maxLength={140}
            placeholder="例：前列は迫力満点。夏は西日が強いので帽子必須。"
            className="w-full bg-slate-50 border-2 border-slate-200 rounded-xl px-3 py-2.5 leading-relaxed" />
        </Field>

        <Field label="観戦メモ（試合・スタグルの感想）" hint={`${f.impressions.length} / ${MAX_IMPRESSIONS}`}>
          <textarea value={f.impressions} onChange={e => set('impressions', e.target.value.slice(0, MAX_IMPRESSIONS))} rows={4} maxLength={MAX_IMPRESSIONS} aria-label="観戦メモ・感想"
            placeholder="例：後半ATの逆転劇が最高だった！モツ煮が絶品でまた食べたい"
            className="w-full bg-slate-50 border-2 border-slate-200 rounded-xl px-3 py-2.5 leading-relaxed" />
          <p className="text-[12px] text-slate-500 mt-1">任意。座席レビューには掲載されません。マイページとシェア用カードに表示されます。</p>
        </Field>

        {err && <p className="text-red-700 bg-red-50 rounded-xl px-3 py-2 font-bold text-[14px]" role="alert">{err}</p>}
        <button type="submit" disabled={saving} className="disabled:opacity-60 w-full min-h-[56px] rounded-2xl bg-[#ffd60a] text-black text-[18px] font-black shadow-md active:scale-[.99] flex items-center justify-center gap-2">
          <Icon n="check" sw={3} />{saving ? "保存中…" : editing ? "更新する" : "記録してレビューを公開"}
        </button>
        {editing && (
          <button type="button" onClick={onCancel} disabled={saving} className="disabled:opacity-60 w-full min-h-[48px] rounded-2xl bg-white border-2 border-slate-200 text-slate-700 font-black">キャンセル（変更を破棄）</button>
        )}
      </div>
    </form>
  );
}

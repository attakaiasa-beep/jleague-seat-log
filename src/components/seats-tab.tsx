"use client";

import { useCallback, useMemo, useState } from "react";
import { AREAS, DIST_TONE, ROOFS, ROOF_ICON, ROOF_TONE, TIERS, UNKNOWN_AREA, WEATHERS, WEATHER_ICON, clubLabel, venueName } from "@/lib/master-data";
import { ROUGH_SEAT_NAMES, isRoughSeat, seatGroupsOf, seatNamesOf } from "@/lib/seat-categories";
import { fmtDate } from "@/lib/stats";
import type { Area, Review, StadiumMap, Tier, Weather } from "@/lib/types";
import { Icon } from "./icon";
import { StadiumPicker } from "./stadium-picker";
import { Sheet, Stars, WeatherChip } from "./ui";

const ALL = "すべて";
const FREE_SEAT = "__free"; // 選択肢にない席種（自由入力）
const hasMemo = (r: Review) => (r.memo ?? "").trim().length > 0;

type Props = {
  /** 表示中の会場のレビュー。null は読み込み中 */
  reviews: Review[] | null;
  error: string | null;
  myLogIds: Set<string>;
  stadiums: StadiumMap;
  stadiumId: string;
  setStadiumId: (id: string) => void;
  demo: boolean;
};

export function SeatsTab({ reviews, error, myLogIds, stadiums, stadiumId, setStadiumId, demo }: Props) {
  const [area, setArea] = useState<Area | typeof ALL>(ALL);
  const [tier, setTier] = useState<Tier | typeof ALL>(ALL);
  const [weather, setWeather] = useState<Weather | typeof ALL>(ALL);
  const [seatPick, setSeatPick] = useState({ stadiumId, seat: ALL });
  const [sort, setSort] = useState("new");
  const [guide, setGuide] = useState(false);
  const closeGuide = useCallback(() => setGuide(false), []);
  const st = stadiums[stadiumId];
  const place = encodeURIComponent(`${venueName(st)} ${st.pref}`.trim());
  // 席種は会場ごとに違うので、会場を変えたら絞り込みを外す
  const seat = seatPick.stadiumId === stadiumId ? seatPick.seat : ALL;

  const inStadium = useMemo(() => reviews ?? [], [reviews]);
  const seatNames = useMemo(() => [...seatNamesOf(st), ...ROUGH_SEAT_NAMES], [st]);
  const isFreeSeat = (s: string | null) => s !== null && !seatNames.includes(s);
  const seatCount = (s: string) => inStadium.filter(r => s === FREE_SEAT ? isFreeSeat(r.seatCategory) : r.seatCategory === s).length;
  const list = inStadium
    .filter(r => (area === ALL || r.area === area) && (tier === ALL || r.tier === tier) && (weather === ALL || r.weather === weather)
      && (seat === ALL || (seat === FREE_SEAT ? isFreeSeat(r.seatCategory) : r.seatCategory === seat)))
    // 感想文（メモ）のあるレビューを先に、その中では選んだ並び順のまま
    .sort((a, b) => Number(hasMemo(b)) - Number(hasMemo(a)) || (sort === "view" ? b.view - a.view : 0) || b.date.localeCompare(a.date));

  const avg = inStadium.length ? (inStadium.reduce((s, r) => s + r.view, 0) / inStadium.length) : 0;
  const roofDry = inStadium.length ? Math.round(inStadium.filter(r => r.roof === '屋根あり').length / inStadium.length * 100) : 0;
  const areaAvg = AREAS.map(a => {
    const rs = inStadium.filter(r => r.area === a);
    return { a, n: rs.length, v: rs.length ? rs.reduce((s, r) => s + r.view, 0) / rs.length : 0 };
  });

  const unknownArea = inStadium.filter(r => r.area === UNKNOWN_AREA).length;

  return (
    <div>
      <header className="bg-[#0f3d2e] text-white px-4 pt-5 pb-5 relative overflow-hidden">
        <svg className="pointer-events-none absolute -right-10 -top-6 opacity-[.12]" width="220" height="160" viewBox="0 0 220 160" aria-hidden="true">
          <rect x="2" y="2" width="216" height="156" fill="none" stroke="#fff" strokeWidth="3" /><line x1="110" y1="2" x2="110" y2="158" stroke="#fff" strokeWidth="3" />
          <circle cx="110" cy="80" r="30" fill="none" stroke="#fff" strokeWidth="3" /><rect x="2" y="40" width="36" height="80" fill="none" stroke="#fff" strokeWidth="3" /><rect x="182" y="40" width="36" height="80" fill="none" stroke="#fff" strokeWidth="3" />
        </svg>
        <p className="text-[13px] font-bold text-[#ffd60a]">初めて行く人のための座席ガイド</p>
        <h1 className="text-[24px] font-black leading-tight mt-0.5 mb-3">{venueName(st)}{st.venueGroup && <span className="block text-[16px]">{st.name.replace(st.venueGroup, "")}</span>}</h1>
        <StadiumPicker id="stadium" stadiums={stadiums} value={stadiumId} onChange={setStadiumId} dark />
        <p className="mt-2 text-[13px] text-white/75 flex items-center gap-1 flex-wrap"><Icon n="pin" s={14} />{st.pref || '所在地未登録'}・{st.clubs.length ? 'ホーム：' + clubLabel(st) : clubLabel(st)}{st.station ? `・最寄り ${st.station}` : ''}</p>

        <div className="grid grid-cols-3 gap-2 mt-4">
          <div className="bg-white/10 rounded-2xl px-3 py-2">
            <p className="text-[12px] text-white/70">平均見やすさ</p>
            <p className="num text-[30px] leading-none font-extrabold text-[#ffd60a]">{avg ? avg.toFixed(1) : '–'}<span className="text-[15px] text-white/70"> /5</span></p>
          </div>
          <div className="bg-white/10 rounded-2xl px-3 py-2">
            <p className="text-[12px] text-white/70">屋根ありの声</p>
            <p className="num text-[30px] leading-none font-extrabold">{roofDry}<span className="text-[15px] text-white/70">%</span></p>
          </div>
          <div className="bg-white/10 rounded-2xl px-3 py-2">
            <p className="text-[12px] text-white/70">レビュー数</p>
            <p className="num text-[30px] leading-none font-extrabold">{inStadium.length}<span className="text-[15px] text-white/70"> 件</span></p>
          </div>
        </div>
      </header>

      {/* エリア別ミニ俯瞰図 */}
      <section className="px-4 pt-4">
        <div className="bg-white rounded-3xl p-4 shadow-xs">
          <p className="text-[13px] font-bold text-slate-500 mb-2">エリアをタップして絞り込み</p>
          <div className="grid gap-1.5" style={{ gridTemplateColumns: '1fr 2.4fr 1fr', gridTemplateRows: 'auto auto auto' }}>
            {([
              { a: 'バック', style: { gridColumn: '2', gridRow: '1' } },
              { a: 'ホームゴール裏', style: { gridColumn: '1', gridRow: '2' } },
              { a: 'ビジターゴール裏', style: { gridColumn: '3', gridRow: '2' } },
              { a: 'メイン', style: { gridColumn: '2', gridRow: '3' } },
            ] as const).map(({ a, style }) => {
              const info = areaAvg.find(x => x.a === a)!;
              const on = area === a;
              return (
                <button key={a} style={style} onClick={() => setArea(on ? ALL : a)} aria-pressed={on}
                  className={`rounded-xl px-1.5 py-2 min-h-[52px] text-center border-2 transition ${on ? 'bg-[#ffd60a] border-[#0f3d2e]' : 'bg-slate-50 border-slate-200'}`}>
                  <span className="block text-[12px] font-black leading-tight">{a.replace('ゴール裏', '\nゴール裏').split('\n').map((t, i) => <span key={i} className="block">{t}</span>)}</span>
                  <span className="num block text-[15px] font-extrabold text-slate-700">{info.n ? `★${info.v.toFixed(1)}` : '—'}<span className="text-[12px] text-slate-500 font-semibold"> ({info.n})</span></span>
                </button>
              );
            })}
            <div style={{ gridColumn: '2', gridRow: '2' }} className="rounded-lg bg-[#1f7a4d] relative min-h-[70px] overflow-hidden" aria-hidden="true">
              <div className="absolute inset-1.5 border-2 border-white/70 rounded-xs" />
              <div className="absolute left-1/2 top-1.5 bottom-1.5 border-l-2 border-white/70" />
              <div className="absolute left-1/2 top-1/2 w-7 h-7 -ml-3.5 -mt-3.5 border-2 border-white/70 rounded-full" />
              <div className="absolute left-1.5 top-1/2 w-3 h-7 -mt-3.5 border-2 border-l-0 border-white/70" />
              <div className="absolute right-1.5 top-1/2 w-3 h-7 -mt-3.5 border-2 border-r-0 border-white/70" />
            </div>
          </div>
          {unknownArea > 0 && <p className="text-[12px] text-slate-500 mt-2">ほかに、エリア不明のレビューが{unknownArea}件あります</p>}
        </div>
      </section>

      {/* フィルター */}
      <section className="px-4 pt-4 space-y-2">
        <div className="flex gap-2 overflow-x-auto noscroll -mx-4 px-4">
          {([ALL, ...AREAS] as const).map(a => (
            <button key={a} onClick={() => setArea(a)} aria-pressed={area === a}
              className={`shrink-0 min-h-[40px] px-4 rounded-full text-[14px] font-bold border-2 ${area === a ? 'bg-[#0f3d2e] text-white border-[#0f3d2e]' : 'bg-white border-slate-200 text-slate-700'}`}>{a}</button>
          ))}
        </div>
        <div className="relative">
          <select value={seat} onChange={e => setSeatPick({ stadiumId, seat: e.target.value })} aria-label="席種・詳細エリアで絞り込み"
            className={`w-full appearance-none border-2 rounded-xl pl-3 pr-9 min-h-[44px] font-bold ${seat === ALL ? 'bg-white border-slate-200 text-slate-700' : 'bg-[#ffd60a] border-[#0f3d2e] text-black'}`}>
            <option value={ALL}>すべての席種・詳細エリア</option>
            {seatGroupsOf(st).map(g => (
              <optgroup key={g.label} label={g.label}>
                {g.seats.map(s => <option key={s} value={s}>{s}（{seatCount(s)}）</option>)}
              </optgroup>
            ))}
            <optgroup label="大まかなエリア（席種の記録なし）">
              {ROUGH_SEAT_NAMES.map(s => <option key={s} value={s}>{s}（{seatCount(s)}）</option>)}
            </optgroup>
            <option value={FREE_SEAT}>その他・自由入力（{seatCount(FREE_SEAT)}）</option>
          </select>
          <Icon n="chev" className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-500" />
        </div>
        <div className="flex gap-1.5 overflow-x-auto noscroll -mx-4 px-4" role="group" aria-label="天気で絞り込み">
          {([ALL, ...WEATHERS] as const).map(w => (
            <button key={w} onClick={() => setWeather(w)} aria-pressed={weather === w}
              className={`shrink-0 min-h-[36px] px-3 rounded-full text-[13px] font-bold inline-flex items-center gap-1 ${weather === w ? 'bg-[#ffd60a] text-black' : 'bg-white text-slate-600'}`}>
              {w === ALL ? '全天候' : <><Icon n={WEATHER_ICON[w]} s={14} />{w === '雨' ? '雨の日のみ' : w}</>}
            </button>
          ))}
        </div>
        <div className="flex gap-2 items-center">
          <div className="flex gap-1.5 overflow-x-auto noscroll flex-1">
            {([ALL, ...TIERS] as const).map(t => (
              <button key={t} onClick={() => setTier(t)} aria-pressed={tier === t}
                className={`shrink-0 min-h-[36px] px-3 rounded-full text-[13px] font-bold ${tier === t ? 'bg-[#ffd60a] text-black' : 'bg-white text-slate-600'}`}>{t === ALL ? '全階層' : t}</button>
            ))}
          </div>
          <label htmlFor="sort" className="sr-only">並び替え</label>
          <select id="sort" value={sort} onChange={e => setSort(e.target.value)} className="shrink-0 bg-white rounded-full px-3 min-h-[36px] text-[13px] font-bold border border-slate-200" style={{ fontSize: 13 }}>
            <option value="new">新しい順</option><option value="view">見やすい順</option>
          </select>
        </div>
      </section>

      {/* レビュー一覧 */}
      <section className="px-4 pt-3 pb-4 space-y-3">
        {error
          ? <p className="text-red-700 bg-red-50 rounded-xl px-3 py-2 font-bold text-[14px]" role="alert">レビューを読み込めませんでした（{error}）</p>
          : <p className="text-[13px] text-slate-500 font-bold">{reviews ? `${list.length}件のレビュー` : "読み込み中…"}</p>}
        {(weather === '雨' || weather === '雪') && list.length > 0 && (
          <p className="text-[13px] font-bold bg-white rounded-2xl px-3 py-2 text-slate-700">{weather}の日の屋根：{ROOFS.map(r => `${r} ${list.filter(x => x.roof === r).length}件`).join(' / ')}</p>
        )}
        {reviews && !error && list.length === 0 && (
          <div className="bg-white rounded-3xl p-6 text-center text-slate-500">
            <p className="font-bold">この条件のレビューはまだありません</p>
            <p className="text-[14px] mt-1">「記録をつける」から最初のレビューを投稿できます。</p>
          </div>
        )}
        {list.map(r => {
          const mine = r.logId !== null && myLogIds.has(r.logId);
          return (
          <article key={r.id} className={`bg-white rounded-3xl p-4 shadow-xs ${mine ? 'ring-2 ring-[#ffd60a]' : ''}`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                {isRoughSeat(r) ? <h3 className="text-[17px] font-black leading-snug">{r.seatCategory}</h3> : <>
                  <h3 className="text-[17px] font-black leading-snug">{r.area}{r.area.includes('ゴール裏') ? '' : 'スタンド'} <span className="text-slate-500 font-bold">{r.tier}</span></h3>
                  {r.seatCategory && <p className="text-[14px] font-bold text-[#0f3d2e] leading-snug">{r.seatCategory}</p>}
                </>}
                <p className="text-[12px] text-slate-500 mt-0.5">{fmtDate(r.date)}・{r.by}{mine && <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#ffd60a] text-black font-bold">あなたの投稿</span>}</p>
              </div>
              <div className="text-right shrink-0">
                <Stars v={r.view} />
                <p className="num text-[13px] text-slate-500 font-semibold mt-0.5">見やすさ {r.view}.0</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 mt-3">
              {r.weather && <WeatherChip w={r.weather} />}
              <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[13px] font-bold ${ROOF_TONE[r.roof]}`}><Icon n={ROOF_ICON[r.roof]} s={14} />{r.roof}</span>
              <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[13px] font-bold ${DIST_TONE[r.distance]}`}><Icon n="dist" s={14} />ピッチ{r.distance}</span>
            </div>
            <p className="mt-2.5 text-[15px] leading-relaxed text-slate-800">{r.memo || "（メモなし）"}</p>
          </article>
          );
        })}
        {demo && <p className="text-[12px] text-slate-400 text-center pt-1">表示中のレビューは試作用のサンプルです</p>}
      </section>

      {/* アクセス情報 */}
      <div className="sticky bottom-[76px] px-4 pb-3 pt-2 bg-linear-to-t/srgb from-[#eef1ee] via-[#eef1ee] to-transparent">
        <button onClick={() => setGuide(true)} className="w-full min-h-[56px] rounded-2xl bg-[#14181f] text-white flex items-center gap-3 px-4 shadow-lg active:scale-[.99]">
          <span className="flex -space-x-1"><span className="w-9 h-9 rounded-full bg-[#ffd60a] text-black grid place-items-center"><Icon n="train" s={18} /></span><span className="w-9 h-9 rounded-full bg-white text-black grid place-items-center"><Icon n="pin" s={18} /></span></span>
          <span className="text-left flex-1 leading-tight"><span className="block text-[15px] font-black">スタジアム周辺・アクセス情報</span><span className="block text-[12px] text-white/60">行き方と周辺の宿・食事を地図で確認</span></span>
        </button>
      </div>

      <Sheet open={guide} onClose={closeGuide} title={`${venueName(st)} 周辺・アクセス`}>
        {st.station && (
          <dl className="text-[14px] bg-slate-50 rounded-2xl p-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            <dt className="text-slate-500 font-bold">最寄り駅</dt><dd className="font-black">{st.station}</dd>
            {st.shinkansen && <><dt className="text-slate-500 font-bold">新幹線</dt><dd className="font-black">{st.shinkansen}</dd></>}
          </dl>
        )}
        <div className="mt-3 space-y-3">
          {([
            { i: 'train', t: '電車・バスでの行き方', d: '現在地からの経路と所要時間', href: `https://www.google.com/maps/dir/?api=1&destination=${place}&travelmode=transit` },
            { i: 'pin', t: 'スタジアムの場所', d: st.pref || '地図で確認', href: `https://www.google.com/maps/search/?api=1&query=${place}` },
            { i: 'hotel', t: '周辺のホテル', d: 'ナイトゲームや遠征の宿泊先に', href: `https://www.google.com/maps/search/?api=1&query=${place}${encodeURIComponent(' 周辺 ホテル')}` },
            { i: 'search', t: '周辺の飲食店', d: '試合前後の食事に', href: `https://www.google.com/maps/search/?api=1&query=${place}${encodeURIComponent(' 周辺 飲食店')}` },
          ] as const).map(x => (
            <a key={x.t} href={x.href} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 border-2 border-slate-200 rounded-2xl p-3 active:bg-slate-50">
              <span className="w-11 h-11 rounded-xl bg-slate-100 grid place-items-center shrink-0"><Icon n={x.i} /></span>
              <span className="flex-1"><span className="block font-black">{x.t}</span><span className="block text-[13px] text-slate-500">{x.d}</span></span>
              <Icon n="ext" s={16} className="text-slate-400" />
            </a>
          ))}
        </div>
        <p className="text-[12px] text-slate-500 mt-3">Googleマップが開きます。試合日の臨時バスや規制は、クラブの公式サイトでご確認ください。</p>
      </Sheet>
    </div>
  );
}

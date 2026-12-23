"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { CARD_HEIGHT, CARD_WIDTH, cardFileName, download, renderCard } from "@/lib/card-image";
import { shareText, type Stats } from "@/lib/stats";
import type { StadiumMap, WatchLog } from "@/lib/types";
import { Icon } from "./icon";

type Job = { render: () => Promise<Blob>; name: string; attempt: number };
type CardImage = { file: File; url: string; job: Job };

function Spinner() {
  return <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />;
}

/** 1試合のシェア用カード（MATCHDAY MEMORY / SEAT PASS） */
export function SharePanel({ log, stats, stadiums }: { log: WatchLog; stats: Stats; stadiums: StadiumMap }) {
  const stadium = stadiums[log.stadiumId];
  const render = useCallback(() => renderCard(log, stadium), [log, stadium]);
  return <ShareCard render={render} fileName={cardFileName(log, stadium)} text={shareText(log, stats, stadiums)} />;
}

/** アプリのトップURL。サーバーでは分からないので空にしておく */
const useAppUrl = () => useSyncExternalStore(() => () => {}, () => window.location.origin, () => "");

/**
 * カード画像のプレビューと、保存・Xシェア・投稿文コピーのボタン。
 * render が変わるたびに画像を作り直す（作り直している間は前の画像を出しておく）。
 */
export function ShareCard({ render, fileName: name, text }: { render: () => Promise<Blob>; fileName: string; text: string }) {
  const [image, setImage] = useState<CardImage | null>(null);
  const [failedJob, setFailedJob] = useState<Job | null>(null);
  const [attempt, setAttempt] = useState(0);
  const job = useMemo(() => ({ render, name, attempt }), [render, name, attempt]);
  const [sharing, setSharing] = useState(false);
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);

  // 共有ダイアログはタップの直後にしか開けないので、押される前に画像を作っておく
  useEffect(() => {
    let stale = false;
    job.render().then(
      (blob) => { if (!stale) setImage({ file: new File([blob], job.name, { type: "image/png" }), url: URL.createObjectURL(blob), job }); },
      (e) => {
        console.error(e);
        if (!stale) setFailedJob(job);
      },
    );
    return () => { stale = true; };
  }, [job]);
  // 画像を差し替えたとき・閉じたときに、前の画像の URL を捨てる
  useEffect(() => () => { if (image) URL.revokeObjectURL(image.url); }, [image]);

  const appUrl = useAppUrl();
  const postText = appUrl ? `${text}\n${appUrl}` : text; // 投稿文の末尾にアプリのトップURLを付ける
  const openX = () => window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(postText)}`, "_blank", "noopener,noreferrer");
  const save = () => {
    if (!image) return;
    download(image.url, name);
    setNotice("画像を保存しました。見つからないときは「ダウンロード」フォルダを確認するか、上のカードを長押しして保存してください。");
  };
  const share = async () => {
    if (!image || sharing) return;
    const data = { files: [image.file], text: postText };
    if (!navigator.canShare?.(data)) {
      download(image.url, name);
      openX();
      return setNotice("この環境では画像を直接添付できないため、画像を保存してXの投稿画面を開きました。保存した画像を添付して投稿してください。");
    }
    setNotice("");
    setSharing(true);
    try {
      await navigator.share(data);
    } catch (e) {
      // AbortError は利用者が共有をやめただけ
      if (!(e instanceof DOMException && e.name === "AbortError")) setNotice("共有画面を開けませんでした。もう一度押すか、「画像として保存」した画像をXの投稿に添付してください。");
    } finally {
      setSharing(false);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(postText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setNotice("コピーできませんでした。下の投稿文を長押しして選択してください。");
    }
  };

  const failed = failedJob === job;
  const busy = !failed && image?.job !== job; // 作り直している間は、古い画像を保存・共有しないようにする
  const main = "min-h-[52px] rounded-xl px-2 text-[14px] font-black leading-tight flex items-center justify-center gap-1.5 disabled:opacity-60";
  const sub = "min-h-[44px] rounded-xl bg-white/10 text-[13px] font-bold flex items-center justify-center gap-1.5";
  return (
    <>
      {/* できあがった原寸（1200×675）の画像を、画面幅に縮めて見せる。長押しでも保存できる */}
      <div className="-mx-2.5 aspect-video">
        {image
          // eslint-disable-next-line @next/next/no-img-element -- ブラウザ内で作った画像なので最適化の対象外
          ? <img src={image.url} alt={`シェア用カード：${text}`} width={CARD_WIDTH} height={CARD_HEIGHT} className={`block h-auto w-full transition-opacity ${busy ? "opacity-70" : ""}`} />
          : <div className={`h-full rounded-xl bg-white/10 ${busy ? "animate-pulse" : ""}`} />}
      </div>

      {failed ? (
        <div className="mt-4 rounded-xl bg-red-950 p-3 text-[13px]" role="alert">
          <p>画像を作れませんでした。通信状況を確認して、もう一度お試しください。</p>
          <button onClick={() => setAttempt(n => n + 1)} className={`${sub} mt-2 w-full`}>もう一度作る</button>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-2" aria-busy={busy}>
          <button onClick={save} disabled={busy} className={`${main} bg-[#ffd60a] text-black`}>
            {busy ? <><Spinner />画像を生成中...</> : <><Icon n="download" s={18} />画像として保存</>}
          </button>
          <button onClick={share} disabled={busy || sharing} className={`${main} bg-white text-black`}>
            {busy ? <><Spinner />画像を生成中...</> : sharing ? <><Spinner />共有中...</> : <span>𝕏 でシェア<span className="block text-[11px] font-bold">（画像付き）</span></span>}
          </button>
        </div>
      )}
      <p className="text-[13px] text-white/75 mt-2 empty:hidden" role="status">{notice}</p>

      <pre className="mt-3 bg-white/5 rounded-xl p-3 text-[13px] whitespace-pre-wrap break-all font-sans text-white/85">{postText}</pre>
      <div className="grid grid-cols-2 gap-2 mt-2">
        <button onClick={copy} className={sub}><Icon n={copied ? "check" : "copy"} s={15} />{copied ? "コピーしました" : "投稿文をコピー"}</button>
        <button onClick={openX} className={sub}>𝕏へ文章だけ投稿<Icon n="ext" s={14} /></button>
      </div>
    </>
  );
}

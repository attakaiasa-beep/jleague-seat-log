"use client";

import { useEffect, useState } from "react";
import { CARD_HEIGHT, CARD_WIDTH, cardFileName, download, renderCard } from "@/lib/card-image";
import { shareText, type Stats } from "@/lib/stats";
import type { StadiumMap, WatchLog } from "@/lib/types";
import { Icon } from "./icon";

type CardImage = { file: File; url: string };

function Spinner() {
  return <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />;
}

export function SharePanel({ log, stats, stadiums }: { log: WatchLog; stats: Stats; stadiums: StadiumMap }) {
  const [image, setImage] = useState<CardImage | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [sharing, setSharing] = useState(false);
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);

  const stadium = stadiums[log.stadiumId];
  const name = cardFileName(log, stadium);
  const text = shareText(log, stats, stadiums);

  // 共有ダイアログはタップの直後にしか開けないので、押される前に画像を作っておく
  useEffect(() => {
    let stale = false;
    let url = "";
    renderCard(log, stadium).then(
      (blob) => {
        if (stale) return;
        url = URL.createObjectURL(blob);
        setImage({ file: new File([blob], name, { type: "image/png" }), url });
      },
      (e) => {
        console.error(e);
        if (!stale) setFailed(true);
      },
    );
    return () => {
      stale = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [log, stadium, name, attempt]);

  const postText = () => `${text}\n${window.location.origin}`;
  const openX = () => window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(postText())}`, "_blank", "noopener,noreferrer");
  const save = () => {
    if (!image) return;
    download(image.url, name);
    setNotice("画像を保存しました。見つからないときは「ダウンロード」フォルダを確認するか、上のカードを長押しして保存してください。");
  };
  const share = async () => {
    if (!image || sharing) return;
    const data = { files: [image.file], text: postText() };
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
      await navigator.clipboard.writeText(postText());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setNotice("コピーできませんでした。下の投稿文を長押しして選択してください。");
    }
  };

  const busy = !image && !failed;
  const main = "min-h-[52px] rounded-xl px-2 text-[14px] font-black leading-tight flex items-center justify-center gap-1.5 disabled:opacity-60";
  const sub = "min-h-[44px] rounded-xl bg-white/10 text-[13px] font-bold flex items-center justify-center gap-1.5";
  return (
    <>
      {/* できあがった画像そのものを見せる。長押しでも保存できる */}
      <div className="-mx-2.5 aspect-video">
        {image
          // eslint-disable-next-line @next/next/no-img-element -- ブラウザ内で作った画像なので最適化の対象外
          ? <img src={image.url} alt={`シェア用カード：${text}`} width={CARD_WIDTH} height={CARD_HEIGHT} className="block h-auto w-full" />
          : <div className={`h-full rounded-xl bg-white/10 ${busy ? "animate-pulse" : ""}`} />}
      </div>

      {failed ? (
        <div className="mt-4 rounded-xl bg-red-950 p-3 text-[13px]" role="alert">
          <p>画像を作れませんでした。通信状況を確認して、もう一度お試しください。</p>
          <button onClick={() => { setFailed(false); setAttempt(n => n + 1); }} className={`${sub} mt-2 w-full`}>もう一度作る</button>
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

      <pre className="mt-3 bg-white/5 rounded-xl p-3 text-[13px] whitespace-pre-wrap font-sans text-white/85">{text}</pre>
      <div className="grid grid-cols-2 gap-2 mt-2">
        <button onClick={copy} className={sub}><Icon n={copied ? "check" : "copy"} s={15} />{copied ? "コピーしました" : "投稿文をコピー"}</button>
        <button onClick={openX} className={sub}>𝕏へ文章だけ投稿<Icon n="ext" s={14} /></button>
      </div>
    </>
  );
}

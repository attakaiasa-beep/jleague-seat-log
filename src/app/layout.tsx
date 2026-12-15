import type { Metadata } from "next";
import { Barlow_Condensed, Zen_Kaku_Gothic_New } from "next/font/google";
import "./globals.css";

// 日本語フォントは分割数が多いので preload せず、必要な文字だけ読み込ませる
const zenKaku = Zen_Kaku_Gothic_New({ weight: ["500", "700", "900"], preload: false, variable: "--font-zen-kaku" });
const barlow = Barlow_Condensed({ weight: ["600", "800"], subsets: ["latin"], variable: "--font-barlow" });

export const metadata: Metadata = {
  title: "観戦ログ＆座席レビュー",
  description: "Jリーグの観戦記録と座席レビューを一体にしたWebアプリ。J1〜J3全60クラブのホームスタジアムの見やすさ・屋根・ピッチ距離を、観戦した人の記録から探せます。",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja" className={`${zenKaku.variable} ${barlow.variable}`}>
      <body>{children}</body>
    </html>
  );
}

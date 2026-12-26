# 観戦ログ＆座席レビュー

Jリーグの観戦記録と座席レビューを一体にしたスマホ向けWebアプリ。Next.js (App Router) + Tailwind CSS + Supabase。

## 起動

```sh
npm install
npm run dev   # http://localhost:3000
```

`.env.local` が空のままなら**デモモード**で動く（サンプルデータ、保存先はそのブラウザの localStorage）。

## Supabase につなぐ

1. [Supabase](https://supabase.com/dashboard) でプロジェクトを作る
2. SQL Editor で `supabase/schema.sql` を全文実行する（テーブル・権限・全会場の登録）
3. Authentication の設定で **Anonymous sign-ins** を有効にする（無効だと記録を保存できない）
4. `.env.local`（雛形は `.env.example`）に URL と Publishable key を入れて `npm run dev` を再起動する
5. Google ログイン（データ引き継ぎ）を使うなら、次を設定する
   - Google Cloud の OAuth クライアント（ウェブ アプリケーション）の承認済みリダイレクト URI に `https://<project-ref>.supabase.co/auth/v1/callback`
   - Supabase の Authentication → Sign In / Providers で Google を有効化し、クライアント ID とシークレットを入れる。同じ画面の **Allow manual linking** も有効にする
   - Authentication → URL Configuration の Site URL と Redirect URLs に公開 URL（開発用は `http://localhost:3000/**`）
6. 任意: サンプルレビューが欲しければ `supabase/sample_reviews.sql` を実行する

連続投稿は DB のトリガーで1ユーザー30秒に1回までに制限している（`schema.sql` の「投稿の制限」）。匿名ユーザーの作り直しは Supabase の Authentication → Rate Limits（IP ごと）で抑える。

**匿名ユーザーを Authentication → Users や SQL でまとめて削除しないこと。** 連携していない人の記録とレビューも一緒に消える。

## 管理者ダッシュボード（`/admin`）

累計ユーザー・投稿数、直近30日の推移、人気スタジアム、最新の投稿を見られる。`ADMIN_EMAIL` の Google アカウントと連携した人だけが開け、ほかの人はトップへ戻される。

1. `supabase/schema.sql` を実行する（集計用の関数 `admin_dashboard` を作る）
2. サーバーの環境変数に `ADMIN_EMAIL` と `SUPABASE_SERVICE_ROLE_KEY` を入れて再デプロイする（`NEXT_PUBLIC_` は付けない）
3. アプリのマイページで、`ADMIN_EMAIL` の Google アカウントと連携してから `/admin` を開く

権限の確認は `src/app/api/admin/route.ts` で行う。観戦メモとメールアドレスは集計に含めない。

## データの扱い

| テーブル | 内容 | 読める人 |
| --- | --- | --- |
| `stadiums` | 会場マスター＋ユーザー登録会場 | 全員 |
| `watch_logs` | 試合・スコア・勝敗・観戦メモ（試合やスタグルの感想） | 本人のみ |
| `seat_reviews` | 座席の評価（1ログにつき1件） | 全員。投稿者のユーザー id は含まない |
| `user_settings` | 応援クラブ（Google 連携済みの人だけ） | 本人のみ |

- 最初の記録時に匿名ユーザーを発行する。マイページで Google と連携（`linkIdentity`）すると、ユーザー id はそのままで、別の端末からも同じ記録に戻れる。**連携しないままブラウザのデータを消すと戻れない。**
- 連携先の Google アカウントに既に記録がある場合は、確認のうえ `issue_transfer` → Google ログイン → `claim_transfer` で、この端末の記録をそのアカウントへまとめる。
- 勝敗は任意。応援チームが出ない試合などは `watch_logs.result` が null になり、観戦数と制覇数には数えるが、勝率の分母には入れない。
- 記録は本人だけが `update_watch_log` で修正できる。座席レビューも同時に書き換わる。
- 応援クラブの設定はブラウザに保存し、Google 連携済みなら `user_settings` にも保存して別の端末と同期する。両方にあれば `user_settings` を優先し、`user_settings` になければブラウザで選んだクラブを引き継ぐ。
- 席種・詳細エリアと天気は `seat_reviews` の `seat_category`（自由入力あり）と `weather` に入る。
- 席種を覚えていない記録は、全会場共通の大まかな区分（`seat-categories.ts` の `ROUGH_SEATS`）で保存できる。区分名を `seat_category` に入れ、`area` は「エリア不明」、`tier` は「1階」も取りうる。エリア不明のレビューは俯瞰図のエリア別平均に入れない。
- クラブと会場は `src/lib/master-data.ts`、会場ごとの席種は `src/lib/seat-categories.ts` にある。直したら `npm run db:sql` で `supabase/` の SQL に反映し、`schema.sql` を再実行する。
- 味の素スタジアムは主催クラブで席種が違うため、`stadiums` では2件（FC東京ホーム／東京ヴェルディホーム）に分けている。`venue_group` が同じ会場は、制覇数・観戦ログ・シェア用カードで1会場として扱う。
- セレッソ大阪のヤンマースタジアム長居のように、本拠地以外でホームゲームを開催する会場は `master-data.ts` の `SUB_HOME` でクラブと結び付ける。制覇数では本拠地と別の1会場として数える。
- 席種はJ1〜J3の全ホームスタジアムと、ヤンマースタジアム長居・国立競技場に定義済み（2026年12月時点。出典は `seat-categories.ts` の各会場のコメント）。ユーザー登録会場は標準の選択肢になる。
- スタンドの場所を公式の座席図で確認できない席種や、複数のスタンドにまたがる席種は、`area` を null にする（エリアは利用者が選ぶ）。
- **昇格・降格**は `master-data.ts` の `TEAM_ROWS` のリーグを書き換えて `npm run db:sql` を実行し、`schema.sql` を再実行する。席種は会場に付いているので触らなくてよい。

## 構成

- `src/components/` 画面（`watch-log-app.tsx` が全体、`seats-tab` / `record-tab` / `my-tab` が各タブ）
- `src/lib/store.ts` データの出入口。環境変数の有無で `supabase-store.ts` と `local-store.ts` を切り替える
- `src/lib/card-image.ts` シェア用カードの画像（1200×675 の PNG）を Canvas で描く。HTML を画像化するライブラリは Safari で文字が欠けるので使わない
- `prototype.html` 移植元の試作品

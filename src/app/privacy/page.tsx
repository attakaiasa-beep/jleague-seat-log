export default function PrivacyPolicy() {
  return (
    <main className="max-w-2xl mx-auto p-6 space-y-4">
      <h1 className="text-2xl font-bold">プライバシーポリシー</h1>
      <p>
        当サービス（Jリーグ観戦ログ App）は、Googleログイン認証によるアカウント識別、およびユーザーが登録した観戦ログ・座席レビューデータの保存・表示のみを目的としてユーザー情報（メールアドレス・プロフィール情報）を取得・利用します。
      </p>
      <p>
        取得した個人情報は、法令に基づく場合を除き、第三者への提供や上記目的以外での利用は一切行いません。
      </p>
      <p className="text-sm text-gray-500">
        お問い合わせ：
        <a href="https://github.com/attakaiasa-beep/jleague-seat-log/issues" target="_blank" rel="noopener noreferrer" className="underline">GitHubのIssuesページ</a>
        （投稿内容は公開されます。個人情報は書かないでください）
      </p>
    </main>
  );
}

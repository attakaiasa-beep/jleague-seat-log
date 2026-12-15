import type { Review, Stadium, WatchLog } from "./types";

// Supabase 未接続時（デモモード）だけで使うサンプルデータ
const REVIEWS: Omit<Review, "logId">[] = [
  { id: 'r1', stadiumId: 'nissan', area: 'メイン', tier: '2階以上', seatCategory: '2階メイン', weather: '晴れ', view: 4, roof: '屋根あり', distance: '標準', memo: '全体の陣形がよく見える。トラック分の距離は高さでカバー。', date: '2026-08-10', by: 'ハマの観戦人' },
  { id: 'r2', stadiumId: 'nissan', area: 'バック', tier: '1階前列', seatCategory: '1階バック', weather: '雨', view: 2, roof: '濡れる', distance: '遠い', memo: '陸上トラック越しで遠く、目線も低い。雨の日はカッパ必須。', date: '2026-06-02', by: 'りく' },
  { id: 'r3', stadiumId: 'nissan', area: 'ビジターゴール裏', tier: '2階以上', seatCategory: 'ビジターサポーターズシート', weather: '雨', view: 3, roof: '風向き次第', distance: '遠い', memo: '2階後方は屋根がかかるが、横殴りの雨だと前の方は濡れる。', date: '2026-05-25', by: 'アウェイ遠征組' },
  { id: 'r4', stadiumId: 'kokuritsu', area: 'メイン', tier: '1階中〜後列', seatCategory: '1層', weather: '雨', view: 4, roof: '屋根あり', distance: '標準', memo: '大屋根でほぼ濡れない。傾斜がゆるめなので前の人の頭が少し気になる。', date: '2026-09-14', by: 'ゆう' },
  { id: 'r5', stadiumId: 'kokuritsu', area: 'バック', tier: '2階以上', seatCategory: '3層', weather: '曇り', view: 5, roof: '屋根あり', distance: '遠い', memo: '3層目でも見下ろしで戦術がわかる。初観戦の家族連れにおすすめ。', date: '2026-07-06', by: 'さとみ' },
  { id: 'r6', stadiumId: 'kokuritsu', area: 'ホームゴール裏', tier: '1階前列', seatCategory: '1層', weather: '雨', view: 2, roof: '濡れる', distance: '遠い', memo: '最前列は屋根の外。反対側のゴール前はほぼ見えない。', date: '2026-04-19', by: 'ケン' },
  { id: 'r7', stadiumId: 'saitama', area: 'メイン', tier: '1階中〜後列', seatCategory: 'メインロアー', weather: '晴れ', view: 5, roof: '屋根あり', distance: '近い', memo: '専用スタジアムで選手の声まで聞こえる。迷ったらここ。', date: '2026-10-04', by: 'みその' },
  { id: 'r8', stadiumId: 'saitama', area: 'バック', tier: '2階以上', seatCategory: 'バックアッパー', weather: '曇り', view: 4, roof: '屋根あり', distance: '標準', memo: '上段は傾斜がきつくて見やすい。階段が多いので早めに着席を。', date: '2026-08-30', by: 'たかし' },
  { id: 'r9', stadiumId: 'saitama', area: 'ホームゴール裏', tier: '1階前列', seatCategory: '北ゴール裏', weather: '雨', view: 3, roof: '風向き次第', distance: '近い', memo: 'ゴール前の迫力は最高。前列は風で雨が吹き込むことあり。', date: '2026-05-03', by: '赤い北側' },
  { id: 'r10', stadiumId: 'saitama', area: 'ビジターゴール裏', tier: '2階以上', seatCategory: 'ビジター指定席', weather: '曇り', view: 4, roof: '屋根あり', distance: '標準', memo: 'アウェイ席でも屋根の下。駅から遠いのでシャトルバスの確認を。', date: '2026-03-08', by: '遠征ノート' },
  { id: 'r11', stadiumId: 'suita', area: 'メイン', tier: '1階前列', seatCategory: 'カテゴリー1フロントビュー', weather: '晴れ', view: 5, roof: '屋根あり', distance: '近い', memo: 'ピッチとの距離が本当に近い。ベンチの指示も聞こえる。', date: '2026-09-21', by: 'ばんぱく' },
  { id: 'r12', stadiumId: 'suita', area: 'バック', tier: '1階中〜後列', seatCategory: 'カテゴリー2', weather: '雨', view: 4, roof: '屋根あり', distance: '近い', memo: '全面屋根で雨でも安心。夕方は西日がまぶしいので帽子があると楽。', date: '2026-07-12', by: 'なにわ観戦部' },
  { id: 'r13', stadiumId: 'suita', area: 'ホームゴール裏', tier: '2階以上', seatCategory: 'ガンバサポーターシート', weather: '晴れ', view: 4, roof: '屋根あり', distance: '標準', memo: '上から見るとサイドチェンジが気持ちいい。応援の一体感もある。', date: '2026-04-27', by: 'あお' },
  { id: 'r14', stadiumId: 'ajista-tokyo', area: 'バック', tier: '2階以上', seatCategory: 'バックセンター指定席', weather: '雨', view: 4, roof: '屋根あり', distance: '標準', memo: '上層は屋根の下で雨でも落ち着いて見られた。トラックの分だけピッチは離れる。', date: '2026-09-06', by: '飛田給から徒歩' },
  { id: 'r15', stadiumId: 'ajista-verdy', area: 'メイン', tier: '1階中〜後列', seatCategory: 'メインSS指定 ホーム1階', weather: '晴れ', view: 4, roof: '屋根あり', distance: '標準', memo: 'ベンチの動きがよく見える。後列のほうが全体を見渡しやすい。', date: '2026-08-22', by: 'みどりの週末' },
];
export const SEED_REVIEWS: Review[] = REVIEWS.map((r) => ({ ...r, logId: null }));

export const SEED_LOGS: WatchLog[] = [
  { id: 'm1', date: '2026-03-01', stadiumId: 'saitama', home: 'urawa', away: 'yokohama', hs: 1, as: 2, result: 'W', area: 'ビジターゴール裏', tier: '1階中〜後列', seatCategory: 'ビジター指定席', weather: '晴れ', view: 4, roof: '屋根あり', distance: '近い', memo: '開幕戦で逆転勝ち。ビジター席でも屋根があって快適。', impressions: '後半ATの逆転劇が最高だった！モツ煮が絶品でまた食べたい。' },
  { id: 'm2', date: '2026-04-12', stadiumId: 'nissan', home: 'yokohama', away: 'kawasaki', hs: 2, as: 2, result: 'D', area: 'ホームゴール裏', tier: '1階前列', seatCategory: 'サポーターズシート', weather: '雨', view: 3, roof: '濡れる', distance: '遠い', memo: '雨でびしょ濡れ。最前列はトラック分ゴールが遠い。', impressions: '' },
  { id: 'm3', date: '2026-05-17', stadiumId: 'nissan', home: 'yokohama', away: 'kashima', hs: 3, as: 1, result: 'W', area: 'メイン', tier: '2階以上', seatCategory: '2階メイン', weather: '曇り', view: 4, roof: '屋根あり', distance: '標準', memo: '2階からだとビルドアップの形がよく見えた。', impressions: '' },
  { id: 'm4', date: '2026-07-20', stadiumId: 'suita', home: 'gamba', away: 'yokohama', hs: 1, as: 0, result: 'L', area: 'ビジターゴール裏', tier: '1階前列', seatCategory: 'ビジター指定席', weather: '雨', view: 5, roof: '風向き次第', distance: '近い', memo: '負けたけど距離感は最高。前列は風で少し吹き込む。', impressions: '' },
  { id: 'm6', date: '2026-10-12', stadiumId: 'v-univ', home: 'kobe', away: 'yokohama', hs: 1, as: 1, result: 'D', area: 'メイン', tier: '1階中〜後列', seatCategory: 'メイン1階', weather: '晴れ', view: 2, roof: '濡れる', distance: '遠い', memo: '天皇杯で初めての会場。トラックが広くて遠いが、メイン中央は日陰。', impressions: '' },
  { id: 'm5', date: '2026-09-06', stadiumId: 'nissan', home: 'yokohama', away: 'nagoya', hs: 2, as: 0, result: 'W', area: 'バック', tier: '1階中〜後列', seatCategory: '1階バック', weather: '晴れ', view: 3, roof: '濡れる', distance: '遠い', memo: '夏の夜は風が気持ちいい。目線が低めで逆サイドは見づらい。', impressions: '' },
];

export const SEED_VENUES: Stadium[] = [
  { id: "v-univ", name: "ユニバー記念競技場", pref: "兵庫・神戸市", clubs: [], league: "その他", custom: true },
];

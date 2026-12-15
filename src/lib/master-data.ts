import type { Distance, League, MatchResult, Roof, Stadium, StadiumMap, Team, Weather } from "./types";

// 2026/27シーズン J1〜J3 全60クラブ
// 昇格・降格は「リーグ」の列を書き換えるだけでよい。会場のリーグと制覇数の分母はここから決まり、席種は会場idに付いている
// id|リーグ|正式名|略称|色1|色2|ホームスタジアムid   ※色は近似チームカラー
const TEAM_ROWS = `
kashima|J1|鹿島アントラーズ|鹿島|#b5001e|#1a2a5c|kashima
mito|J1|水戸ホーリーホック|水戸|#1d3c8f|#e60012|mito
urawa|J1|浦和レッズ|浦和|#d7002a|#111111|saitama
chiba|J1|ジェフユナイテッド千葉|千葉|#f2c700|#00843d|fukuari
kashiwa|J1|柏レイソル|柏|#f2c700|#111111|hitachi
tokyo|J1|FC東京|FC東京|#1b3f8f|#d7001a|ajista-tokyo
verdy|J1|東京ヴェルディ|東京V|#00843d|#111111|ajista-verdy
machida|J1|FC町田ゼルビア|町田|#1d2a6b|#c9a24a|machida
kawasaki|J1|川崎フロンターレ|川崎F|#1f9bd7|#111111|todoroki
yokohama|J1|横浜F・マリノス|横浜FM|#0a3d9c|#e60012|nissan
shimizu|J1|清水エスパルス|清水|#f29100|#1d2a5c|aisuta
nagoya|J1|名古屋グランパス|名古屋|#d6000f|#f39800|toyota
kyoto|J1|京都サンガF.C.|京都|#5b2c8a|#c8102e|sanga
gamba|J1|ガンバ大阪|G大阪|#0b4ea2|#111111|suita
cerezo|J1|セレッソ大阪|C大阪|#e0478f|#1d2a5a|yodoko
kobe|J1|ヴィッセル神戸|神戸|#8b1538|#222222|noevir
okayama|J1|ファジアーノ岡山|岡山|#8a1538|#1d2a5c|okayama
hiroshima|J1|サンフレッチェ広島|広島|#5b2c8a|#9a9a9a|pwing
fukuoka|J1|アビスパ福岡|福岡|#1d2a6b|#9aa0a6|besuden
nagasaki|J1|V・ファーレン長崎|長崎|#0047ab|#f39800|peace
sapporo|J2|北海道コンサドーレ札幌|札幌|#d7001a|#111111|sapporo
hachinohe|J2|ヴァンラーレ八戸|八戸|#00843d|#1d2a6b|hachinohe
sendai|J2|ベガルタ仙台|仙台|#f2c700|#1d2a5c|yurtec
akita|J2|ブラウブリッツ秋田|秋田|#0a5bb5|#c9cdd3|soyu
yamagata|J2|モンテディオ山形|山形|#0a3d9c|#c9cdd3|ndsoft
iwaki|J2|いわきFC|いわき|#d7001a|#1d2a5c|iwaki
tochigic|J2|栃木シティ|栃木C|#1d2a6b|#9aa0a6|cityfs
omiya|J2|RB大宮アルディージャ|大宮|#f27b00|#1d2a6b|nack5
yokohamafc|J2|横浜FC|横浜FC|#29a3e0|#111111|mitsuzawa
shonan|J2|湘南ベルマーレ|湘南|#7ac142|#1f5aa8|hiratsuka
kofu|J2|ヴァンフォーレ甲府|甲府|#1d3c8f|#c8102e|kofu
niigata|J2|アルビレックス新潟|新潟|#f27b00|#0a3d9c|bigswan
toyama|J2|カターレ富山|富山|#1d3c8f|#e60012|toyama
iwata|J2|ジュビロ磐田|磐田|#5fb0e5|#1d2a6b|yamaha
fujieda|J2|藤枝MYFC|藤枝|#5b2c8a|#c9cdd3|fujieda
tokushima|J2|徳島ヴォルティス|徳島|#1d3c8f|#2e9d48|pocari
imabari|J2|FC今治|今治|#1d2a6b|#c9a24a|satoyama
tosu|J2|サガン鳥栖|鳥栖|#3fa9f5|#e0478f|tosu
oita|J2|大分トリニータ|大分|#1d3c8f|#f2c700|oita
miyazaki|J2|テゲバジャーロ宮崎|宮崎|#e60012|#f2c700|miyazaki
fukushima|J3|福島ユナイテッドFC|福島|#e60012|#1d2a5c|fukushima
tochigi|J3|栃木SC|栃木|#f2c700|#1d2a6b|kanseki
gunma|J3|ザスパ群馬|群馬|#1d2a6b|#c9cdd3|shoda
sagamihara|J3|SC相模原|相模原|#00843d|#111111|sagamihara
matsumoto|J3|松本山雅FC|松本|#005c3a|#c9cdd3|alwin
nagano|J3|AC長野パルセイロ|長野|#f27b00|#1d2a6b|nagano
kanazawa|J3|ツエーゲン金沢|金沢|#e60012|#111111|kanazawa
gifu|J3|FC岐阜|岐阜|#00843d|#c9cdd3|nagaragawa
shiga|J3|レイラック滋賀FC|滋賀|#2a6fb0|#e60012|hikone
fcosaka|J3|FC大阪|FC大阪|#3fa9f5|#1d2a6b|hanazono
nara|J3|奈良クラブ|奈良|#1d2a6b|#9aa0a6|nara
tottori|J3|ガイナーレ鳥取|鳥取|#00843d|#c9cdd3|axis
yamaguchi|J3|レノファ山口FC|山口|#f27b00|#1d2a6b|ishin
sanuki|J3|カマタマーレ讃岐|讃岐|#29a3e0|#1d2a6b|pikara
ehime|J3|愛媛FC|愛媛|#f39800|#1d2a6b|ningineer
kochi|J3|高知ユナイテッドSC|高知|#e60012|#111111|haruno
kitakyushu|J3|ギラヴァンツ北九州|北九州|#f2c700|#e60012|mikuni
kumamoto|J3|ロアッソ熊本|熊本|#e60012|#111111|egao
kagoshima|J3|鹿児島ユナイテッドFC|鹿児島|#1d2a6b|#3fa9f5|shiranami
ryukyu|J3|FC琉球|琉球|#8b1538|#c9a24a|okinawa`;
const STADIUM_ROWS = `
kashima|メルカリスタジアム|茨城・鹿嶋市
mito|水戸信用金庫スタジアム|茨城・那珂市
saitama|埼玉スタジアム2002|埼玉・さいたま市
fukuari|フクダ電子アリーナ|千葉・千葉市
hitachi|三協フロンテア柏スタジアム|千葉・柏市
ajista-tokyo|味の素スタジアム（FC東京ホーム）|東京・調布市|味の素スタジアム
ajista-verdy|味の素スタジアム（東京ヴェルディホーム）|東京・調布市|味の素スタジアム
machida|町田GIONスタジアム|東京・町田市
todoroki|Uvanceとどろきスタジアム by Fujitsu|神奈川・川崎市
nissan|日産スタジアム|神奈川・横浜市
aisuta|IAIスタジアム日本平|静岡・静岡市
toyota|豊田スタジアム|愛知・豊田市
sanga|サンガスタジアム by KYOCERA|京都・亀岡市
suita|パナソニック スタジアム 吹田|大阪・吹田市
yodoko|YANMAR HANASAKA STADIUM|大阪・大阪市
nagai|ヤンマースタジアム長居|大阪・大阪市東住吉区
noevir|ノエビアスタジアム神戸|兵庫・神戸市
okayama|JFE晴れの国スタジアム|岡山・岡山市
pwing|エディオンピースウイング広島|広島・広島市
besuden|ベスト電器スタジアム|福岡・福岡市
peace|PEACE STADIUM Connected by SoftBank|長崎・長崎市
sapporo|大和ハウス プレミストドーム|北海道・札幌市
hachinohe|プライフーズスタジアム|青森・八戸市
yurtec|ユアテックスタジアム仙台|宮城・仙台市
soyu|ソユースタジアム|秋田・秋田市
ndsoft|NDソフトスタジアム山形|山形・天童市
iwaki|ハワイアンズスタジアムいわき|福島・いわき市
cityfs|CITY FOOTBALL STATION|栃木・栃木市
nack5|NACK5スタジアム大宮|埼玉・さいたま市
mitsuzawa|ニッパツ三ツ沢球技場|神奈川・横浜市
hiratsuka|レモンガススタジアム平塚|神奈川・平塚市
kofu|JIT リサイクルインク スタジアム|山梨・甲府市
bigswan|デンカビッグスワンスタジアム|新潟・新潟市
toyama|富山県総合運動公園陸上競技場|富山・富山市
yamaha|ヤマハスタジアム(磐田)|静岡・磐田市
fujieda|藤枝総合運動公園サッカー場|静岡・藤枝市
pocari|鳴門・大塚スポーツパーク ポカリスエットスタジアム|徳島・鳴門市
satoyama|アシックス里山スタジアム|愛媛・今治市
tosu|駅前不動産スタジアム|佐賀・鳥栖市
oita|クラサスドーム大分|大分・大分市
miyazaki|いちご宮崎新富サッカー場|宮崎・新富町
fukushima|とうほう・みんなのスタジアム|福島・福島市
kanseki|カンセキスタジアムとちぎ|栃木・宇都宮市
shoda|正田醤油スタジアム群馬|群馬・前橋市
sagamihara|相模原ギオンスタジアム|神奈川・相模原市
alwin|サンプロ アルウィン|長野・松本市
nagano|長野Uスタジアム|長野・長野市
kanazawa|金沢ゴーゴーカレースタジアム|石川・金沢市
nagaragawa|ヒマラヤスタジアム岐阜|岐阜・岐阜市
hikone|平和堂HATOスタジアム|滋賀・彦根市
hanazono|東大阪市花園ラグビー場|大阪・東大阪市
nara|ロートフィールド奈良|奈良・奈良市
axis|Axisバードスタジアム|鳥取・鳥取市
ishin|維新みらいふスタジアム|山口・山口市
pikara|四国化成MEGLIOスタジアム|香川・丸亀市
ningineer|ニンジニアスタジアム|愛媛・松山市
haruno|GIKENスタジアム|高知・高知市
mikuni|ミクニワールドスタジアム北九州|福岡・北九州市
egao|えがお健康スタジアム|熊本・熊本市
shiranami|白波スタジアム|鹿児島・鹿児島市
okinawa|沖縄県総合運動公園陸上競技場|沖縄・沖縄市
kokuritsu|MUFGスタジアム（国立競技場）|東京・新宿区`;

export const LEAGUES = ["J1", "J2", "J3"] as const;
export const OTHER = "その他";
export const LEAGUE_TABS: League[] = [...LEAGUES, OTHER];

export const TEAMS: Team[] = TEAM_ROWS.trim().split("\n").map((r) => {
  const [id, league, name, short, c1, c2, home] = r.split("|");
  return { id, league: league as League, name, short, c1, c2, home };
});
export const T: Record<string, Team> = Object.fromEntries(TEAMS.map((t) => [t.id, t]));
export const DEFAULT_TEAM = "yokohama";
export const DEFAULT_STADIUM = "nissan";

// TEAM_ROWS のホームスタジアムとは別に、ホームゲームを開催する会場。会場id → クラブid
const SUB_HOME: Record<string, string[]> = {
  nagai: ["cerezo"],
};

// 駅情報は一部会場のみ
const ACCESS: Record<string, { station: string; shinkansen: string }> = {
  nissan: { station: '新横浜駅・小机駅', shinkansen: '新横浜駅' },
  kokuritsu: { station: '千駄ケ谷駅・国立競技場駅', shinkansen: '東京駅・品川駅' },
  saitama: { station: '浦和美園駅', shinkansen: '大宮駅' },
  suita: { station: '万博記念公園駅', shinkansen: '新大阪駅' },
};

// Supabase 未接続時に使う会場マスター。supabase/schema.sql の投入データと同じ内容。
export const BASE_STADIUMS: Stadium[] = STADIUM_ROWS.trim().split("\n").map((r) => {
  const [id, name, pref, venueGroup] = r.split("|"); // venueGroup は主催クラブ別に分けた会場だけ
  const clubs = TEAMS.filter((t) => t.home === id || SUB_HOME[id]?.includes(t.id));
  const league = LEAGUES.find((l) => clubs.some((c) => c.league === l)) ?? OTHER;
  return { id, name, pref, clubs: clubs.map((c) => c.id), league, venueGroup, custom: false, ...ACCESS[id] };
});

export function toStadiumMap(list: Stadium[]): StadiumMap {
  return Object.fromEntries(list.map((s) => [s.id, s]));
}
export function stadiumsOf(stadiums: StadiumMap, league: League) {
  return Object.values(stadiums).filter((s) => s.league === league);
}
/** 物理的な会場の名前。主催クラブ別に分けた会場は、まとめた名前になる */
export function venueName(st: Stadium) {
  return st.venueGroup ?? st.name;
}
/** 物理的に同じ会場を1つにまとめる。値はその会場に属する stadium の id */
export function groupVenues(list: Stadium[]): Map<string, string[]> {
  const venues = new Map<string, string[]>();
  for (const st of list) venues.set(venueName(st), [...(venues.get(venueName(st)) ?? []), st.id]);
  return venues;
}
/** この会場を本拠地とするクラブ。1つに決まらない会場（共用・その他・ユーザー登録）は null */
export function homeClubOf(st: Stadium | undefined) {
  return st?.clubs.length === 1 && T[st.clubs[0]] ? st.clubs[0] : null;
}
export function clubLabel(st: Stadium) {
  if (st.clubs.length) return st.clubs.map((c) => T[c].short).join("・");
  return st.custom ? "ユーザー登録" : "共用会場";
}

export const AREAS = ["メイン", "バック", "ホームゴール裏", "ビジターゴール裏"] as const;
export const TIERS = ["1階前列", "1階中〜後列", "2階以上"] as const;
/** 大まかな座席指定（seat-categories.ts の ROUGH_SEATS）だけで使う値。絞り込みやフォームの選択肢には出さない */
export const UNKNOWN_AREA = "エリア不明";
export const ROUGH_FIRST_TIER = "1階"; // 前列か中〜後列かは不明
export const ROOFS = ["屋根あり", "濡れる", "風向き次第"] as const;
export const WEATHERS = ["晴れ", "曇り", "雨", "雪"] as const;
export const DISTS = ["近い", "標準", "遠い"] as const;
export const RESULTS = [
  { k: "W", label: "勝", c: "#e60023" },
  { k: "D", label: "分", c: "#6b7280" },
  { k: "L", label: "敗", c: "#1d4ed8" },
] as const;
export const R = Object.fromEntries(RESULTS.map((r) => [r.k, r])) as Record<MatchResult, (typeof RESULTS)[number]>;
/** 勝敗を付けない試合の表示。k の空文字はフォーム上の値で、保存時は null になる */
export const NEUTRAL = { k: "", label: "中立・なし", c: "#64748b" } as const;
export const ROOF_ICON = { 屋根あり: "umbrella", 濡れる: "rain", 風向き次第: "wind" } as const satisfies Record<Roof, string>;
export const WEATHER_ICON = { 晴れ: "sun", 曇り: "cloud", 雨: "rainy", 雪: "snow" } as const satisfies Record<Weather, string>;
export const WEATHER_TONE: Record<Weather, string> = {
  晴れ: "bg-orange-100 text-orange-900",
  曇り: "bg-slate-200 text-slate-800",
  雨: "bg-blue-100 text-blue-900",
  雪: "bg-cyan-100 text-cyan-900",
};
export const ROOF_TONE: Record<Roof, string> = {
  屋根あり: "bg-emerald-100 text-emerald-900",
  濡れる: "bg-sky-100 text-sky-900",
  風向き次第: "bg-amber-100 text-amber-900",
};
export const DIST_TONE: Record<Distance, string> = {
  近い: "bg-rose-100 text-rose-900",
  標準: "bg-slate-100 text-slate-800",
  遠い: "bg-violet-100 text-violet-900",
};

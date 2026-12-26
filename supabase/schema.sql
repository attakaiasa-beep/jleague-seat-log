-- 観戦ログ＆座席レビュー: テーブル・権限・会場マスター
-- Supabase ダッシュボードの SQL Editor に全文を貼り付けて実行する。何度実行しても安全。
-- ただし旧版（venue_group / seat_category / weather がないもの）を実行済みの場合は、先に3テーブルと create_watch_log を削除すること。

-- ---------- テーブル ----------

create table if not exists public.stadiums (
  id         text primary key default 'v-' || gen_random_uuid(),
  name       text not null unique check (char_length(name) between 1 and 60),
  pref       text not null default '' check (char_length(pref) <= 30),
  league     text not null default 'その他' check (league in ('J1', 'J2', 'J3', 'その他')),
  clubs      text[] not null default '{}',   -- ホームクラブの id（src/lib/master-data.ts の TEAM_ROWS）
  venue_group text,  -- 同じ建物を主催クラブ別に分けた会場の、まとめ先の名前。null は単独の会場
  station    text,
  shinkansen text,
  seat_categories jsonb check (jsonb_typeof(seat_categories) = 'array'), -- 固有の席種 [{label, area, seats}]。null は標準の選択肢
  is_custom  boolean not null default false, -- ユーザーが登録した会場
  sort_order integer not null default 10000,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

-- 観戦記録。本人だけが読める
create table if not exists public.watch_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  match_date date not null,
  stadium_id text not null references public.stadiums (id),
  home_team  text not null,
  away_team  text not null,
  home_score smallint not null check (home_score between 0 and 99),
  away_score smallint not null check (away_score between 0 and 99),
  result     text check (result in ('W', 'D', 'L')), -- 応援チームから見た勝敗。null は中立観戦など勝敗なし
  impressions text not null default '' constraint watch_logs_impressions_check check (char_length(impressions) <= 400), -- 試合・スタグルなどの感想
  created_at timestamptz not null default now(),
  check (home_team <> away_team)
);
alter table public.watch_logs alter column result drop not null; -- 勝敗が必須だった版からの更新用
-- 観戦メモがなかった版からの更新用
alter table public.watch_logs
  add column if not exists impressions text not null default '' constraint watch_logs_impressions_check check (char_length(impressions) <= 400);
create index if not exists watch_logs_user_idx on public.watch_logs (user_id, match_date);
create index if not exists watch_logs_stadium_idx on public.watch_logs (stadium_id);

-- 座席レビュー。全員に公開されるので、投稿者のユーザー id は持たせない。
-- 持ち主は watch_log_id から判定する（watch_logs は本人しか読めない）
create table if not exists public.seat_reviews (
  id           uuid primary key default gen_random_uuid(),
  watch_log_id uuid unique references public.watch_logs (id) on delete cascade, -- null は運営が入れたレビュー
  stadium_id   text not null references public.stadiums (id),
  match_date   date not null,
  author_name  text not null default '観戦ログ投稿',
  area         text not null check (area in ('メイン', 'バック', 'ホームゴール裏', 'ビジターゴール裏', 'エリア不明')),
  tier         text not null check (tier in ('1階前列', '1階中〜後列', '2階以上', '1階')), -- '1階' は大まかな指定（前列か後列か不明）
  seat_category text not null check (char_length(btrim(seat_category)) between 1 and 40), -- 席種・詳細エリア（自由入力あり）
  weather      text not null check (weather in ('晴れ', '曇り', '雨', '雪')),
  view_rating  smallint not null check (view_rating between 1 and 5),
  roof         text not null check (roof in ('屋根あり', '濡れる', '風向き次第')),
  distance     text not null check (distance in ('近い', '標準', '遠い')),
  memo         text not null default '' check (char_length(memo) <= 140),
  created_at   timestamptz not null default now()
);
-- 大まかな座席指定（エリア不明・1階）がなかった版からの更新用
alter table public.seat_reviews
  drop constraint if exists seat_reviews_area_check,
  add constraint seat_reviews_area_check check (area in ('メイン', 'バック', 'ホームゴール裏', 'ビジターゴール裏', 'エリア不明')),
  drop constraint if exists seat_reviews_tier_check,
  add constraint seat_reviews_tier_check check (tier in ('1階前列', '1階中〜後列', '2階以上', '1階'));
create index if not exists seat_reviews_stadium_idx on public.seat_reviews (stadium_id, match_date desc);

-- ---------- 権限（必要なものだけ許可） ----------

revoke all on public.stadiums, public.watch_logs, public.seat_reviews from anon, authenticated;

-- created_by は読ませない
grant select (id, name, pref, league, clubs, venue_group, station, shinkansen, seat_categories, is_custom, sort_order)
  on public.stadiums to anon, authenticated;
grant insert (name, pref, is_custom) on public.stadiums to authenticated;

grant select, delete on public.watch_logs to authenticated;
grant insert (match_date, stadium_id, home_team, away_team, home_score, away_score, result, impressions)
  on public.watch_logs to authenticated;
-- 持ち主（user_id）と投稿日時は変えさせない
grant update (match_date, stadium_id, home_team, away_team, home_score, away_score, result, impressions)
  on public.watch_logs to authenticated;

grant select on public.seat_reviews to anon, authenticated;
grant insert (watch_log_id, stadium_id, match_date, area, tier, seat_category, weather, view_rating, roof, distance, memo)
  on public.seat_reviews to authenticated;
-- どの記録のレビューか（watch_log_id）は変えさせない
grant update (stadium_id, match_date, area, tier, seat_category, weather, view_rating, roof, distance, memo)
  on public.seat_reviews to authenticated;

-- ---------- 行レベルセキュリティ ----------

alter table public.stadiums enable row level security;
alter table public.watch_logs enable row level security;
alter table public.seat_reviews enable row level security;

drop policy if exists "stadiums: 誰でも閲覧" on public.stadiums;
create policy "stadiums: 誰でも閲覧" on public.stadiums
  for select to anon, authenticated using (true);

drop policy if exists "stadiums: ユーザー登録会場のみ追加" on public.stadiums;
create policy "stadiums: ユーザー登録会場のみ追加" on public.stadiums
  for insert to authenticated
  with check (is_custom and league = 'その他' and created_by = (select auth.uid()));

drop policy if exists "watch_logs: 本人のみ閲覧" on public.watch_logs;
create policy "watch_logs: 本人のみ閲覧" on public.watch_logs
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "watch_logs: 本人のみ追加" on public.watch_logs;
create policy "watch_logs: 本人のみ追加" on public.watch_logs
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "watch_logs: 本人のみ更新" on public.watch_logs;
create policy "watch_logs: 本人のみ更新" on public.watch_logs
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "watch_logs: 本人のみ削除" on public.watch_logs;
create policy "watch_logs: 本人のみ削除" on public.watch_logs
  for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists "seat_reviews: 誰でも閲覧" on public.seat_reviews;
create policy "seat_reviews: 誰でも閲覧" on public.seat_reviews
  for select to anon, authenticated using (true);

drop policy if exists "seat_reviews: 自分の観戦ログにだけ追加" on public.seat_reviews;
create policy "seat_reviews: 自分の観戦ログにだけ追加" on public.seat_reviews
  for insert to authenticated
  with check (exists (
    select 1 from public.watch_logs w
    where w.id = watch_log_id
      and w.user_id = (select auth.uid())
      and w.stadium_id = seat_reviews.stadium_id
      and w.match_date = seat_reviews.match_date
  ));

drop policy if exists "seat_reviews: 自分の観戦ログの分だけ更新" on public.seat_reviews;
create policy "seat_reviews: 自分の観戦ログの分だけ更新" on public.seat_reviews
  for update to authenticated
  using (exists (
    select 1 from public.watch_logs w where w.id = watch_log_id and w.user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.watch_logs w
    where w.id = watch_log_id
      and w.user_id = (select auth.uid())
      and w.stadium_id = seat_reviews.stadium_id
      and w.match_date = seat_reviews.match_date
  ));

-- ---------- 利用者の設定（応援クラブ） ----------
-- Google 連携済みの人の設定を、別の端末でも使えるようにする。本人だけが読み書きできる

create table if not exists public.user_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  my_team text not null check (char_length(my_team) between 1 and 40) -- クラブの id（src/lib/master-data.ts の TEAM_ROWS）
);
alter table public.user_settings enable row level security;
revoke all on public.user_settings from anon, authenticated;
grant select on public.user_settings to authenticated;
grant insert (my_team), update (my_team) on public.user_settings to authenticated; -- 持ち主（user_id）は指定させない

drop policy if exists "user_settings: 本人のみ閲覧" on public.user_settings;
create policy "user_settings: 本人のみ閲覧" on public.user_settings
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "user_settings: 本人のみ追加" on public.user_settings;
create policy "user_settings: 本人のみ追加" on public.user_settings
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "user_settings: 本人のみ更新" on public.user_settings;
create policy "user_settings: 本人のみ更新" on public.user_settings
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------- 記録の登録（会場・ログ・レビューを1トランザクションで） ----------

-- 観戦メモ（p_impressions）がなかった版を消す。残すと同名の関数が2つになり、呼び分けられない
drop function if exists public.create_watch_log(date, text, text, text, smallint, smallint, text, text, text, text, text, smallint, text, text, text, text, text);

create or replace function public.create_watch_log(
  p_match_date date, p_stadium_id text,
  p_home_team text, p_away_team text, p_home_score smallint, p_away_score smallint, p_result text,
  p_area text, p_tier text, p_seat_category text, p_weather text, p_view_rating smallint, p_roof text, p_distance text, p_memo text,
  p_venue_name text default null, p_venue_pref text default null,
  p_impressions text default null
)
returns table (log_id uuid, stadium_id text)
language plpgsql
security invoker -- 上の権限と RLS がそのまま効く
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_stadium_id text := p_stadium_id;
  v_log_id uuid;
begin
  if p_venue_name is not null then
    insert into public.stadiums (name, pref, is_custom)
    values (p_venue_name, coalesce(p_venue_pref, ''), true)
    on conflict do nothing; -- 同名の会場があればそれを使う
    select s.id into strict v_stadium_id from public.stadiums s where s.name = p_venue_name;
  end if;

  insert into public.watch_logs (match_date, stadium_id, home_team, away_team, home_score, away_score, result, impressions)
  values (p_match_date, v_stadium_id, p_home_team, p_away_team, p_home_score, p_away_score, p_result, coalesce(p_impressions, ''))
  returning id into v_log_id;

  insert into public.seat_reviews (watch_log_id, stadium_id, match_date, area, tier, seat_category, weather, view_rating, roof, distance, memo)
  values (v_log_id, v_stadium_id, p_match_date, p_area, p_tier, p_seat_category, p_weather, p_view_rating, p_roof, p_distance, coalesce(p_memo, ''));

  return query select v_log_id, v_stadium_id;
end;
$$;

revoke execute on function public.create_watch_log from public, anon;
grant execute on function public.create_watch_log to authenticated;

-- ---------- 記録の更新（本人の記録だけ。会場・ログ・レビューを1トランザクションで） ----------

create or replace function public.update_watch_log(
  p_log_id uuid, p_match_date date, p_stadium_id text,
  p_home_team text, p_away_team text, p_home_score smallint, p_away_score smallint, p_result text,
  p_area text, p_tier text, p_seat_category text, p_weather text, p_view_rating smallint, p_roof text, p_distance text, p_memo text,
  p_venue_name text default null, p_venue_pref text default null,
  p_impressions text default null
)
returns table (log_id uuid, stadium_id text)
language plpgsql
security invoker -- 上の権限と RLS がそのまま効く
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_stadium_id text := p_stadium_id;
begin
  if p_venue_name is not null then
    insert into public.stadiums (name, pref, is_custom)
    values (p_venue_name, coalesce(p_venue_pref, ''), true)
    on conflict do nothing; -- 同名の会場があればそれを使う
    select s.id into strict v_stadium_id from public.stadiums s where s.name = p_venue_name;
  end if;

  -- 他人の記録は RLS で見えないので、0件になる
  update public.watch_logs w set
    match_date = p_match_date, stadium_id = v_stadium_id, home_team = p_home_team, away_team = p_away_team,
    home_score = p_home_score, away_score = p_away_score, result = p_result, impressions = coalesce(p_impressions, '')
  where w.id = p_log_id;
  if not found then
    raise exception using errcode = 'PT404', message = '更新する記録が見つかりません';
  end if;

  update public.seat_reviews r set
    stadium_id = v_stadium_id, match_date = p_match_date, area = p_area, tier = p_tier, seat_category = p_seat_category,
    weather = p_weather, view_rating = p_view_rating, roof = p_roof, distance = p_distance, memo = coalesce(p_memo, '')
  where r.watch_log_id = p_log_id;
  if not found then
    raise exception using errcode = 'PT404', message = '更新する座席レビューが見つかりません';
  end if;

  return query select p_log_id, v_stadium_id;
end;
$$;

revoke execute on function public.update_watch_log from public, anon;
grant execute on function public.update_watch_log to authenticated;

-- ---------- 投稿の制限（連続投稿・不正値） ----------
-- テーブルのトリガーで行うので、RPC を通さず直接 insert しても効く。
-- auth.uid() がない実行（SQL Editor での運営作業）は対象外。

-- 記録を消しても制限を回避できないよう、最後の投稿時刻は別に持つ
create table if not exists public.post_limits (
  user_id      uuid not null references auth.users (id) on delete cascade,
  kind         text not null,
  last_post_at timestamptz not null,
  primary key (user_id, kind)
);
alter table public.post_limits enable row level security; -- ポリシーなし = 利用者からは一切見えない
revoke all on public.post_limits from anon, authenticated;

create or replace function public.touch_post_limit(p_kind text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.post_limits as p (user_id, kind, last_post_at)
  values (auth.uid(), p_kind, now())
  on conflict (user_id, kind) do update set last_post_at = excluded.last_post_at
    where p.last_post_at <= now() - interval '30 seconds'; -- src/lib/supabase-store.ts の POST_INTERVAL と揃える
  if not found then
    raise exception using errcode = 'PT429', message = '続けて投稿するには、30秒ほどお待ちください'; -- HTTP 429 になる
  end if;
end;
$$;
revoke execute on function public.touch_post_limit from public, anon, authenticated;

create or replace function public.guard_watch_log() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then return new; end if;
  -- 海外からの記録は日付が先に進むことがあるので1日だけ余裕を持たせる
  if new.match_date < date '1993-05-15' or new.match_date > (now() at time zone 'Asia/Tokyo')::date + 1 then
    raise exception using errcode = 'PT400', message = '観戦日が正しくありません';
  end if;
  if (select count(distinct c) from public.stadiums s, unnest(s.clubs) c
      where not s.is_custom and c in (new.home_team, new.away_team)) <> 2 then
    raise exception using errcode = 'PT400', message = '対戦クラブが正しくありません';
  end if;
  if tg_op = 'INSERT' then perform public.touch_post_limit('watch_logs'); end if; -- 修正は件数が増えないので制限しない
  return new;
end;
$$;
revoke execute on function public.guard_watch_log from public, anon, authenticated;
drop trigger if exists guard_watch_log on public.watch_logs;
-- claim_transfer の user_id の付け替えでは動かさない
create trigger guard_watch_log before insert or update of match_date, home_team, away_team on public.watch_logs
  for each row execute function public.guard_watch_log();

create or replace function public.guard_stadium() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then return new; end if;
  if btrim(new.name, E' 　\t\r\n') = '' or char_length(new.name) > 40 or new.name || new.pref ~ '[[:cntrl:]]' then
    raise exception using errcode = 'PT400', message = '会場名が正しくありません';
  end if;
  perform public.touch_post_limit('stadiums');
  return new;
end;
$$;
revoke execute on function public.guard_stadium from public, anon, authenticated;
drop trigger if exists guard_stadium on public.stadiums;
create trigger guard_stadium before insert on public.stadiums
  for each row execute function public.guard_stadium();

-- 席種は一覧に出るので、空白だけ・改行入りを弾く（長さと選択肢は seat_reviews の check 制約）
create or replace function public.guard_seat_review() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then return new; end if;
  if btrim(new.seat_category, E' 　\t\r\n') = '' or new.seat_category ~ '[[:cntrl:]]' then
    raise exception using errcode = 'PT400', message = '席種・詳細エリアが正しくありません';
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_seat_review from public, anon, authenticated;
drop trigger if exists guard_seat_review on public.seat_reviews;
create trigger guard_seat_review before insert or update of seat_category on public.seat_reviews
  for each row execute function public.guard_seat_review();

-- ---------- 匿名の記録を、既にある Google アカウントへまとめる ----------
-- 通常の連携（linkIdentity）はユーザー id が変わらないので不要。
-- 連携先の Google アカウントが別ユーザーで使われているときだけ使う:
--   匿名のまま issue_transfer で引換券をもらう → Google でログイン → claim_transfer で記録を移す

create table if not exists public.data_transfers (
  token      uuid primary key default gen_random_uuid(),
  user_id    uuid not null unique references auth.users (id) on delete cascade,
  expires_at timestamptz not null default now() + interval '1 day'
);
alter table public.data_transfers enable row level security; -- ポリシーなし = 関数からだけ触れる
revoke all on public.data_transfers from anon, authenticated;

create or replace function public.issue_transfer() returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_token uuid;
begin
  if not exists (select 1 from auth.users u where u.id = auth.uid() and u.is_anonymous) then
    raise exception using errcode = 'PT403', message = '匿名の記録だけを引き継げます';
  end if;
  insert into public.data_transfers as t (user_id) values (auth.uid())
  on conflict (user_id) do update set token = excluded.token, expires_at = excluded.expires_at
  returning t.token into v_token;
  return v_token;
end;
$$;
revoke execute on function public.issue_transfer from public, anon;
grant execute on function public.issue_transfer to authenticated;

-- 移した件数を返す。引換券が使用済み・期限切れなら null
create or replace function public.claim_transfer(p_token uuid) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_from uuid;
  v_count integer;
begin
  if not exists (select 1 from auth.users u where u.id = auth.uid() and not u.is_anonymous) then
    raise exception using errcode = 'PT403', message = 'Googleアカウントでのログインが必要です';
  end if;
  delete from public.data_transfers t using auth.users u
  where t.token = p_token and t.expires_at > now() and u.id = t.user_id and u.is_anonymous
  returning t.user_id into v_from;
  if v_from is null then return null; end if;

  update public.stadiums set created_by = auth.uid() where created_by = v_from;
  -- seat_reviews は watch_log_id でつながっているので一緒に移る
  update public.watch_logs set user_id = auth.uid() where user_id = v_from;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke execute on function public.claim_transfer from public, anon;
grant execute on function public.claim_transfer to authenticated;

-- ---------- 管理者ダッシュボード（/admin）の集計 ----------
-- サーバーが service_role で呼ぶ。利用者からは実行できない。日付は日本時間。
-- 観戦メモとメールアドレスは返さない（本人にしか見せない約束のため）。

create or replace function public.admin_dashboard() returns jsonb
language sql stable security definer set search_path = ''
as $$
with u as (
  select (x.created_at at time zone 'Asia/Tokyo')::date as day, x.id, coalesce(x.is_anonymous, false) as anon,
    exists (select 1 from auth.identities i where i.user_id = x.id and i.provider = 'google') as google
  from auth.users x
), p as (
  select (w.created_at at time zone 'Asia/Tokyo')::date as day, w.* from public.watch_logs w
), d as (
  select (now() at time zone 'Asia/Tokyo')::date - n as day from generate_series(0, 29) n
)
select jsonb_build_object(
  'users', (select jsonb_build_object('total', count(*), 'google', count(*) filter (where google), 'anonymous', count(*) filter (where anon and not google)) from u),
  'posts', (select count(*) from p),
  'days', (select jsonb_agg(jsonb_build_object(
      'day', d.day,
      'newUsers', (select count(*) from u where u.day = d.day),
      'totalUsers', (select count(*) from u where u.day <= d.day),
      'posts', (select count(*) from p where p.day = d.day),
      'activeUsers', (select count(distinct p.user_id) from p where p.day = d.day)
    ) order by d.day) from d),
  'stadiums', (select coalesce(jsonb_agg(t order by t.posts desc, t.name), '[]') from (
      select coalesce(s.venue_group, s.name) as name, count(*) as posts
      from p join public.stadiums s on s.id = p.stadium_id group by 1 order by 2 desc, 1 limit 10
    ) t),
  'latest', (select coalesce(jsonb_agg(t order by t."createdAt" desc), '[]') from (
      select p.id, p.created_at as "createdAt", p.match_date as date, coalesce(s.venue_group, s.name) as stadium,
        p.home_team as home, p.away_team as away, p.home_score as hs, p.away_score as "as",
        r.seat_category as seat, r.view_rating as view, u.google
      from p join public.stadiums s on s.id = p.stadium_id
        left join public.seat_reviews r on r.watch_log_id = p.id left join u on u.id = p.user_id
      order by p.created_at desc limit 20
    ) t)
);
$$;
revoke execute on function public.admin_dashboard from public, anon, authenticated;
grant execute on function public.admin_dashboard to service_role;

-- ---------- 会場マスター（ここから下は npm run db:sql で自動生成。直接編集しない） ----------

-- 利用者が「その他」に同じ名前の会場を登録済みなら、記録ごとマスターの会場へ付け替える（名前の重複で失敗しないように）
update public.stadiums set name = left(name, 50) || '（移行中）' where is_custom and name in ('メルカリスタジアム', '水戸信用金庫スタジアム', '埼玉スタジアム2002', 'フクダ電子アリーナ', '三協フロンテア柏スタジアム', '味の素スタジアム（FC東京ホーム）', '味の素スタジアム（東京ヴェルディホーム）', '町田GIONスタジアム', 'Uvanceとどろきスタジアム by Fujitsu', '日産スタジアム', 'IAIスタジアム日本平', '豊田スタジアム', 'サンガスタジアム by KYOCERA', 'パナソニック スタジアム 吹田', 'YANMAR HANASAKA STADIUM', 'ヤンマースタジアム長居', 'ノエビアスタジアム神戸', 'JFE晴れの国スタジアム', 'エディオンピースウイング広島', 'ベスト電器スタジアム', 'PEACE STADIUM Connected by SoftBank', '大和ハウス プレミストドーム', 'プライフーズスタジアム', 'ユアテックスタジアム仙台', 'ソユースタジアム', 'NDソフトスタジアム山形', 'ハワイアンズスタジアムいわき', 'CITY FOOTBALL STATION', 'NACK5スタジアム大宮', 'ニッパツ三ツ沢球技場', 'レモンガススタジアム平塚', 'JIT リサイクルインク スタジアム', 'デンカビッグスワンスタジアム', '富山県総合運動公園陸上競技場', 'ヤマハスタジアム(磐田)', '藤枝総合運動公園サッカー場', '鳴門・大塚スポーツパーク ポカリスエットスタジアム', 'アシックス里山スタジアム', '駅前不動産スタジアム', 'クラサスドーム大分', 'いちご宮崎新富サッカー場', 'とうほう・みんなのスタジアム', 'カンセキスタジアムとちぎ', '正田醤油スタジアム群馬', '相模原ギオンスタジアム', 'サンプロ アルウィン', '長野Uスタジアム', '金沢ゴーゴーカレースタジアム', 'ヒマラヤスタジアム岐阜', '平和堂HATOスタジアム', '東大阪市花園ラグビー場', 'ロートフィールド奈良', 'Axisバードスタジアム', '維新みらいふスタジアム', '四国化成MEGLIOスタジアム', 'ニンジニアスタジアム', 'GIKENスタジアム', 'ミクニワールドスタジアム北九州', 'えがお健康スタジアム', '白波スタジアム', '沖縄県総合運動公園陸上競技場', 'MUFGスタジアム（国立競技場）');

insert into public.stadiums (id, name, pref, league, clubs, venue_group, station, shinkansen, seat_categories, sort_order) values
  ('kashima', 'メルカリスタジアム', '茨城・鹿嶋市', 'J1', '{kashima}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["カテゴリー1・指定","カテゴリー3・指定","カテゴリー5・指定","ウエストゾーン・指定","エグゼクティブ","特別観戦BOX"]},{"label":"バック","area":"バック","seats":["カテゴリー2・指定","カテゴリー4・指定","カテゴリー6・指定","イーストゾーン・自由","ゆったりシート","ソファシート","VIEW BOX","車椅子席"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ホームサポーターズシート・指定"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジター専用シート・指定"]},{"label":"コーナー・北側","area":null,"seats":["ホームサポーターズシートコーナー・指定","ホームゴール裏北・指定"]}]', 1),
  ('mito', '水戸信用金庫スタジアム', '茨城・那珂市', 'J1', '{mito}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["プラチナシート","SS指定席","S指定席","メインサイド自由席"]},{"label":"バック","area":"バック","seats":["バックホーム自由席","バックビジター自由席"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ゴール裏ホーム自由席"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ゴール裏ビジター自由席"]},{"label":"共通","area":null,"seats":["車椅子席"]}]', 2),
  ('saitama', '埼玉スタジアム2002', '埼玉・さいたま市', 'J1', '{urawa}', null, '浦和美園駅', '大宮駅', '[{"label":"メイン","area":"メイン","seats":["メインロアー","メインアッパー","プレミアムシート","SS指定席","S指定席ロアー","S指定席アッパー","SAメイン北指定席","SAメイン南指定席"]},{"label":"バック","area":"バック","seats":["バックロアー","バックアッパー","レッズシート","SAバック指定席","SB指定席","パノラマシート","ウェルカムシート"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["北ゴール裏"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジター指定席","ビジター自由席"]},{"label":"その他のエリア","area":null,"seats":["南ゴール裏","ファミリーシート","テーブルシート","サッカーのまち浦和シート","車いす席"]}]', 3),
  ('fukuari', 'フクダ電子アリーナ', '千葉・千葉市', 'J1', '{chiba}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["ジェフシート","SS指定席","Sメイン指定席"]},{"label":"バック","area":"バック","seats":["Sバック指定席","SA指定席"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ホーム指定席北側"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジター指定席"]},{"label":"コーナー・南側","area":null,"seats":["ホームコーナー指定席","メイン南コーナー指定席","ビジターコーナー指定席","ホーム指定席南側"]},{"label":"共通","area":null,"seats":["安心シート","車いす席"]}]', 4),
  ('hitachi', '三協フロンテア柏スタジアム', '千葉・柏市', 'J1', '{kashiwa}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["SS指定席","MRホーム指定席","ビジター（ミックス）指定席"]},{"label":"バック","area":"バック","seats":["SDホーム指定席","SFホーム指定席","ALホーム指定席","ARホーム指定席"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["柏熱地帯（立見自由）","サンライズシート（座席指定）"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジターゴール裏（立見指定）"]},{"label":"共通","area":null,"seats":["コーナーシート","車椅子席"]}]', 5),
  ('ajista-tokyo', '味の素スタジアム（FC東京ホーム）', '東京・調布市', 'J1', '{tokyo}', '味の素スタジアム', null, null, '[{"label":"メイン","area":"メイン","seats":["メインSSS指定席","メインSS指定席","メインS指定席"]},{"label":"バック","area":"バック","seats":["バックセンターUF指定席","バックセンター指定席","バックUF指定席","バック指定席"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ホームUF指定席","ホーム自由席"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジター指定席"]},{"label":"その他のエリア","area":null,"seats":["南サイド自由席","ユニバーサル席","車椅子席"]}]', 6),
  ('ajista-verdy', '味の素スタジアム（東京ヴェルディホーム）', '東京・調布市', 'J1', '{verdy}', '味の素スタジアム', null, null, '[{"label":"メイン","area":"メイン","seats":["メインペア指定ホーム","メインSS指定 ホーム1階","メインSS指定 ホーム2階","メインSS指定 ミックス1階","メインSS指定 ミックス2階","メインS指定 ホーム1階","メインS指定 ミックス1階","メインS指定 ミックス2階","メインホーム自由（2階）"]},{"label":"バック","area":"バック","seats":["バックホーム指定センター","バックホーム自由"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ゴール裏ホーム自由"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ゴール裏ビジター指定"]},{"label":"その他のエリア","area":null,"seats":["サイドホーム自由","ピッチサイドシート","車いす席"]}]', 7),
  ('machida', '町田GIONスタジアム', '東京・町田市', 'J1', '{machida}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["カテゴリー1東","カテゴリー1西","カテゴリー2東","カテゴリー2西","メイン車イス席"]},{"label":"バック","area":"バック","seats":["プレミアムシート","カテゴリー3","カテゴリー4","ボックスシート","カウンターグループシート","カウンターペアシート","バック車イス席"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ゼルビアサポーターズシート"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジターサポーターズシート"]},{"label":"サイド","area":null,"seats":["カテゴリー5"]}]', 8),
  ('todoroki', 'Uvanceとどろきスタジアム by Fujitsu', '神奈川・川崎市', 'J1', '{kawasaki}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["SSS指定","メインSS指定 下層北側","メインSS指定 下層南側","メインSS指定 上層中央","メインS指定 北側","メインS指定 南側","ビジターS指定","ピッチサイドシート","ファミリーシート","グループシート","ペアシート","テーブル付ペアシート","パーティーシート","メイン車椅子席"]},{"label":"バック","area":"バック","seats":["バックSS指定","バックS指定 北側","バックS指定 南側","ホームA指定","バック車椅子席"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジターSA指定","ビジターA自由"]},{"label":"サイド・バックにまたがる席","area":null,"seats":["SG指定","SA指定 北側","SA指定 南側","ホームA自由"]}]', 9),
  ('nissan', '日産スタジアム', '神奈川・横浜市', 'J1', '{yokohama}', null, '新横浜駅・小机駅', '新横浜駅', '[{"label":"メイン","area":"メイン","seats":["1階メイン","2階メイン","デラックスシート","カウンターシート","ペアシート","メインSSS","メインSS","メインSA","メインサイド"]},{"label":"バック","area":"バック","seats":["1階バック","2階バック","バックSB","バックSC","バックアッパー","バックサイド","ファミリーシート","ファミリーシートサイド"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["サポーターズシート"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジターサポーターズシート"]},{"label":"共通","area":null,"seats":["ピッチサイドシート","車椅子席"]}]', 10),
  ('aisuta', 'IAIスタジアム日本平', '静岡・静岡市', 'J1', '{shimizu}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["SSS指定席"]},{"label":"メイン・バック共通","area":null,"seats":["SS指定席","S指定席","A指定席","B指定席","ボックスシート","立見席","車椅子席"]},{"label":"東西サイドスタンド","area":null,"seats":["1F指定席","2F指定席","ペアシート","ファミリーシート"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジター2F指定席"]}]', 11),
  ('toyota', '豊田スタジアム', '愛知・豊田市', 'J1', '{nagoya}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["ロイヤルシート","SS指定席","A指定席","メイン3階指定席","メイン4階指定席"]},{"label":"バック","area":"バック","seats":["S指定席","バック3階指定席","バック4階指定席","最前列シート"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ゴール裏指定席 北側1階","ゴール裏指定席 北側2階"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["アウェイ指定席"]},{"label":"その他のエリア","area":null,"seats":["ゴール裏指定席 南側1階","B指定席","C指定席","テーブル付きシート","車椅子席"]}]', 12),
  ('sanga', 'サンガスタジアム by KYOCERA', '京都・亀岡市', 'J1', '{kyoto}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["サンガプレミアムシート","エキサイティングシート","サンガシート","メインS指定席"]},{"label":"バック","area":"バック","seats":["バックエキサイティングシート","バックS指定席","バックA指定席","バック上層フロントシート","バック上層S指定席","バック上層A指定席"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ホーム指定席（立見可能）","ホーム上層指定席"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジター指定席"]},{"label":"コーナー・南側・共通","area":null,"seats":["バルコニー指定席","バルコニー上層指定席","南サイド指定席","南サイドホーム上層自由席","車いす席"]}]', 13),
  ('suita', 'パナソニック スタジアム 吹田', '大阪・吹田市', 'J1', '{gamba}', null, '万博記念公園駅', '新大阪駅', '[{"label":"メイン","area":"メイン","seats":["エキサイティングシート","カテゴリー1フロントビュー","カテゴリー1","カテゴリー4フロントビュー","カテゴリー4","カテゴリー4ミックスフロントビュー","カテゴリー4ミックス","カテゴリー4テーブルシート","車椅子席","車椅子ミックス席"]},{"label":"バック","area":"バック","seats":["カテゴリー2フロントビュー","カテゴリー2","カテゴリー5フロントビュー","カテゴリー5","ユニバーサル席"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ガンバサポーターシート"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジター指定席"]},{"label":"コーナー・南側","area":null,"seats":["カテゴリー3","カテゴリー6指定席フロントビュー（下層）","カテゴリー6指定席（下層）","カテゴリー6自由席（上層）","ワイドシート"]}]', 14),
  ('yodoko', 'YANMAR HANASAKA STADIUM', '大阪・大阪市', 'J1', '{cerezo}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["エキサイティングシート（ホーム）","ホームメイン北SS指定席","ホームメイン南SS指定席","ホームメイン北S指定席","ミックスメイン南S指定席","ホームメインセンターA指定席","ホームメイン北A指定席","ホームメイン南A指定席"]},{"label":"バック","area":"バック","seats":["バックセンターシート下段","バックセンターシート上段","ホームバック北A指定席下段","ホームバック北A指定席上段","ホームバック南A指定席下段","ホームバック南A指定席上段","ホームバック北B指定席下段","ホームバック北B指定席上段","ホームバック南B指定席下段","ホームバック南B指定席上段","ホームバックペアシート","グループシート","フォトサポシート","車いす席"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ホームサポーター指定席（前段）","ホームサポーター自由席（後段）"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジターサポーター指定席"]},{"label":"その他のエリア","area":null,"seats":["ホーム南スタンド自由席","バリュープライスシート","ユニバーサルシート"]}]', 15),
  ('nagai', 'ヤンマースタジアム長居', '大阪・大阪市東住吉区', 'J1', '{cerezo}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["エキサイティングシート（ホーム）","ホームメイン北SS指定席","ミックスメイン南SS指定席","ホームメイン北S指定席","ホームメイン北A指定席","ホームメイン南A指定席","ホームメイン北B指定席","ホームメインバリュープライス指定席","ビジターメイン下段指定席","ビジターメイン上段指定席","テーブルシート","ユニバーサルシート","メイン車いす席（ホーム）","メイン車いす席（ミックス）"]},{"label":"バック","area":"バック","seats":["ホームバックセンター下段指定席","ホームバックセンター中段指定席","ホームバックセンター上段指定席","ホームバック北下段指定席","ホームバック北中段指定席","ホームバック北上段指定席","ホームバック南下段指定席","ホームバック南中段指定席","ホームバック南上段指定席","ホームバックバリュープライス指定席","バック車いす席（ホーム）"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ホームサポーター指定席","ホームバリュープライス指定席"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジターサポーター指定席"]},{"label":"その他のエリア","area":null,"seats":["セブン-イレブンシート","1階車いす席（ホーム）","1階車いす席（ビジター）"]}]', 16),
  ('noevir', 'ノエビアスタジアム神戸', '兵庫・神戸市', 'J1', '{kobe}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["THE PITCH","ヴィッセルシート","メインSS指定席","メインS指定席","メイン上段指定席","メインサポーター指定席","プレミアム4","ボックス8（メインスタンド）","ボックス4（メインスタンド）"]},{"label":"バック","area":"バック","seats":["ビッグSS指定席","ビッグS指定席 中央","ビッグS指定席 南北","ビッグA指定席 南北","ビッグ上段指定席 中央","ビッグ上段指定席","ルーキーシート","ビッグサポーター指定席","ボックス4（ビッグスタンド前段）","ボックス4（ビッグスタンド後段）"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["サポーターズシート"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジターシート"]},{"label":"その他のエリア","area":null,"seats":["ホーム指定席（北）","車椅子席"]}]', 17),
  ('okayama', 'JFE晴れの国スタジアム', '岡山・岡山市', 'J1', '{okayama}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["FAGIシート","SS指定席","S指定席（北）","S指定席（南）","SA指定席","SB指定席","メインミックス指定席","テーブル付きシート","車いす席"]},{"label":"バック","area":"バック","seats":["バック指定席（ホーム）","ピッチサイドシート"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ホーム応援エリア"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジター指定席"]}]', 18),
  ('pwing', 'エディオンピースウイング広島', '広島・広島市', 'J1', '{hiroshima}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["プライムシート","プレイヤーズアイシート（メインA）","プレイヤーズアイシート（メインB）","カテゴリー1","アッパースペシャルシート（メイン）","プレミアムVIPシート","プレミアムテラスシート"]},{"label":"バック","area":"バック","seats":["プレイヤーズアイシート（バックA）","プレイヤーズアイシート（バックB）","カテゴリー4","アッパースペシャルシート（バック）"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["サポーターシート（指定席）","サポーターシート（自由席）"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジターシート（指定席）"]},{"label":"メイン・バックのカテゴリー席","area":null,"seats":["カテゴリー2","カテゴリー3","カテゴリー5","カテゴリー6","カテゴリー7","カテゴリー8","カテゴリー9"]},{"label":"コーナー・北側","area":null,"seats":["南コーナーシート・西側","南コーナーシート・東側","北コーナーシート・西側","ミックスシート（指定席）","ノースサイドシート（ホーム指定席）"]},{"label":"バラエティーシート・その他","area":null,"seats":["プレミアムシート","ペアシート","カウンターシート","テーブルテラス","リビングテラス","パーティーテラス","ノーステラスシート","コーナービューシート","車いす席","思いやりシート"]}]', 19),
  ('besuden', 'ベスト電器スタジアム', '福岡・福岡市', 'J1', '{fukuoka}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["プレミアムシート指定","アビスパシート指定","メインスタンド指定（M5）","メインスタンド指定（M2）","メインスタンド指定（M6）","メインスタンド自由（M6）","メインスタンド指定（M1）","メインスタンド自由（M1）","車いす席自由"]},{"label":"バック","area":"バック","seats":["エキサイティングシート指定","ピッチサイドシート指定（B2）","ピッチサイドシート指定（B6）","バックスタンド指定","バックスタンド自由（B1）","バックスタンド自由（B7）"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ホームゴール裏自由"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["アウェイゴール裏自由"]},{"label":"南側","area":null,"seats":["ウェルカムシート自由"]}]', 20),
  ('peace', 'PEACE STADIUM Connected by SoftBank', '長崎・長崎市', 'J1', '{nagasaki}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["プレイヤーズスイート","SSシート","SKYシート","Pairシート"]},{"label":"バック","area":"バック","seats":["Sシート","MSCクルーズテラス","ホテルビュースイート","車いすシート"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["熱狂V・ファーレンシート","V・ファーレンシート"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["熱狂ビジターシート","ビジターシート"]},{"label":"メイン・バック共通・その他","area":null,"seats":["Aシート","Bシート","Cシート","クッションシート","立見席"]}]', 21),
  ('sapporo', '大和ハウス プレミストドーム', '北海道・札幌市', 'J2', '{sapporo}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["ゴールドシート","カテゴリー1","カテゴリー1アッパー","テーブル付きパノラマシート","カテゴリー2（北側）","カテゴリー2（南側）","クローズアップシート","車いす指定席"]},{"label":"バック","area":"バック","seats":["カテゴリー3","ファミリーシート","ピッチサイドシート","松山光プロジェクトパートナー招待シート"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["カテゴリー5（熱狂エリア）","カテゴリー5（ホームゴール裏）"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["アウェイゾーン"]},{"label":"コーナー・南側","area":null,"seats":["カテゴリー4（北側）","カテゴリー4（南側）","カテゴリー6","スカイボックスシート6","スカイボックスシート4","ベビーカー乗ったままシート","車いす自由席"]}]', 22),
  ('hachinohe', 'プライフーズスタジアム', '青森・八戸市', 'J2', '{hachinohe}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["メインスタンド ホーム指定","メインスタンド ミックス自由","車椅子席"]},{"label":"バック","area":"バック","seats":["芝生席 バックスタンド"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["芝生席 ホームゴール裏"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["芝生席 ビジターゴール裏"]}]', 23),
  ('yurtec', 'ユアテックスタジアム仙台', '宮城・仙台市', 'J2', '{sendai}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["SSS指定席","SS＋指定席","SS指定席","S指定席 メイン北","S指定席 メイン南","A指定席 北","A指定席 南","メインボックスシート（テーブル付き）","車椅子席SS指定席"]},{"label":"バック","area":"バック","seats":["S指定席 バック","A指定席 バック","サポーター応援エリア・ホーム","バックボックスシート（テーブル付き）"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ゴール裏北・ホーム"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ゴール裏・ビジター","ビジター指定席"]},{"label":"その他のエリア","area":null,"seats":["ゴール裏南・ホーム","ファミリー指定席","エキサイティングシート","車椅子席S指定席"]}]', 24),
  ('soyu', 'ソユースタジアム', '秋田・秋田市', 'J2', '{akita}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["SS指定席","背もたれ付きSS指定席","S指定席","メインスタンド自由席","かえる堂絆シート（ピッチサイドシート）"]},{"label":"バック","area":"バック","seats":["バックスタンド自由席"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ホームゴール裏自由席"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジターゴール裏自由席"]},{"label":"共通","area":null,"seats":["車いす席"]}]', 25),
  ('ndsoft', 'NDソフトスタジアム山形', '山形・天童市', 'J2', '{yamagata}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["メインスタンドSS＋＋指定席","メインスタンドSS＋指定席","メインスタンドSS指定席","メインスタンドS北指定席","メインスタンドS北指定席ペア","メインスタンドS南指定席","メインスタンドSA北指定席","メインスタンドSA南指定席","メインスタンドテラスシート5"]},{"label":"バック","area":"バック","seats":["バックスタンドS指定席","バックスタンド指定席ゾーン1","バックスタンド指定席ゾーン2","バックスタンド指定席ゾーン3","バックスタンド指定席ゾーン4","ピッチサイドシート"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ホーム自由席"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジター自由席"]},{"label":"その他のエリア","area":null,"seats":["ホーム自由南席","ダイユーシート","エキサイティングゴールシート"]}]', 26),
  ('iwaki', 'ハワイアンズスタジアムいわき', '福島・いわき市', 'J2', '{iwaki}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["メインS指定席","メインA指定席","ホームメイン自由席","メイン自由席（ミックス）","ペアシート","UAシート","メイン車イスエリア","メイン車イスエリア（ミックス）"]},{"label":"バック","area":"バック","seats":["ホームバックB指定席","ホームバックC指定席","ホームバック自由席","ビジターバックC指定席","ビジターバック自由席","ピッチサイドシート","ホームバック車イスエリア"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ホームゴール裏エリア"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジターゴール裏エリア"]},{"label":"その他のエリア","area":null,"seats":["ゆったり芝生シート","ピッチサイド車イスエリア","ピッチサイド車イスエリア（ビジター）"]}]', 27),
  ('cityfs', 'CITY FOOTBALL STATION', '栃木・栃木市', 'J2', '{tochigic}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["HOMEゴールドシート","HOMEダイヤモンドシート","HOMEブラックシート","VISITORメイン指定席"]},{"label":"バック","area":"バック","seats":["HOMEバック指定席SS","HOMEバック指定席SA","HOMEバック指定席A","VISITORバック指定席SS","VISITORバック指定席SA"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["HOMEゴール裏指定席"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["VISITORゴール裏自由席"]},{"label":"共通","area":null,"seats":["車いす席"]}]', 28),
  ('nack5', 'NACK5スタジアム大宮', '埼玉・さいたま市', 'J2', '{omiya}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["ホームメインS指定","ホームメインA指定","ホームメインB指定"]},{"label":"バック","area":"バック","seats":["ホームバックS指定","ホームバックA指定","ホームバックB指定"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ホームW1階立見自由","ホームW2階指定"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジターE1階立見自由","ビジターE2階指定"]},{"label":"その他のエリア","area":null,"seats":["ホームE自由","車椅子席"]}]', 29),
  ('mitsuzawa', 'ニッパツ三ツ沢球技場', '神奈川・横浜市', 'J2', '{yokohamafc}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["メイン特別指定席","メイン中央指定席","メインホーム前段指定席","メインホーム後段指定席","メイン前段指定席","メイン後段指定席","メインホーム車椅子席","メインアウェイ車椅子席"]},{"label":"バック","area":"バック","seats":["HAMABLUEシート","バックホーム中央指定席","バックホームエンド指定席"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ホームゴール裏指定席"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["アウェイゴール裏指定席"]},{"label":"コーナー","area":null,"seats":["ホームコーナー車椅子席"]}]', 30),
  ('hiratsuka', 'レモンガススタジアム平塚', '神奈川・平塚市', 'J2', '{shonan}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["特別席","メインSS指定席","メインS指定席（ホーム）","メインS指定席","メインA指定席（ホーム）","メインA指定席","ベンチサイドシート"]},{"label":"バック","area":"バック","seats":["バックSS指定席","バックS指定席","バックA指定席（ホーム）","バックA指定席","エキサイトシート","車いす席"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ホームサポーター立見指定席","ホームサポーター立見自由席"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["アウェイサポーター立見指定席"]},{"label":"北側","area":null,"seats":["B指定席"]}]', 31),
  ('kofu', 'JIT リサイクルインク スタジアム', '山梨・甲府市', 'J2', '{kofu}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["メイン指定席","メイン自由席"]},{"label":"バック","area":"バック","seats":["バック指定席","バック自由席"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ホーム自由席"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジター自由席"]},{"label":"共通","area":null,"seats":["車椅子席"]}]', 32),
  ('bigswan', 'デンカビッグスワンスタジアム', '新潟・新潟市', 'J2', '{niigata}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["W1プレミアム指定席","W1センター指定席","W1ミックス指定席","W1サイド自由席","W2スワン指定席","W2ペア指定席","W2指定席","W2ミックス指定席","W2自由席","W2ファミリーゾーン"]},{"label":"バック","area":"バック","seats":["E1センター指定席","E1サイド自由席（N側）","E1サイド自由席（S側）","E2フロント指定席","E2センター指定席","E2アッパー指定席","E2サイド自由席（N側）","E2サイド自由席（S側）"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["N自由席"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジター指定席"]},{"label":"その他のエリア","area":null,"seats":["S自由席","砂かぶりシート","CAPTAIN STAGシート","プレミアムビューボックス","ハッピーシート","車いす席"]}]', 33),
  ('toyama', '富山県総合運動公園陸上競技場', '富山・富山市', 'J2', '{toyama}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["メインSS指定席","メインSS自由席","メインS指定席（北側）","メインS指定席（南側）","メインS自由席","メインA自由席","ビジターメインA自由席","ベンチサイドシートホーム指定席","ベンチサイドシートビジター指定席"]},{"label":"バック","area":"バック","seats":["バック自由席","エキサイティングシート指定席"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ホームゴール裏自由席"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジターゴール裏自由席"]},{"label":"共通","area":null,"seats":["車椅子席"]}]', 34),
  ('yamaha', 'ヤマハスタジアム(磐田)', '静岡・磐田市', 'J2', '{iwata}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["ロイヤルシート","メインSS指定席","メインS指定席"]},{"label":"バック","area":"バック","seats":["バックJ指定席","バックA指定席","バックB指定席","バックD指定席"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["熱烈応援シート","サポーターズシート","ホームゴール裏指定席"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジターゴール裏指定席"]},{"label":"その他のエリア","area":null,"seats":["ゴール裏B指定席","ジュビロデビューシート","ボックスシート5","車いす席"]}]', 35),
  ('fujieda', '藤枝総合運動公園サッカー場', '静岡・藤枝市', 'J2', '{fujieda}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["蹴っとばシート","S指定席","SA指定席","A指定席 北側","A指定席 南側","B指定席 北側","B指定席 南側"]},{"label":"バック","area":"バック","seats":["C自由席","D自由席 北側","D自由席 南側"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ホーム芝生席"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジター芝生席"]},{"label":"共通","area":null,"seats":["車椅子席"]}]', 36),
  ('pocari', '鳴門・大塚スポーツパーク ポカリスエットスタジアム', '徳島・鳴門市', 'J2', '{tokushima}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["SS指定席","メインS指定席","メインA自由席","メイン車いす席"]},{"label":"バック","area":"バック","seats":["バックS指定席","バックA自由席","バック車いす席"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["北ホーム自由席"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジター自由席"]},{"label":"その他のエリア","area":null,"seats":["南ホーム自由席","セブン-イレブン ピッチサイドシート"]}]', 37),
  ('satoyama', 'アシックス里山スタジアム', '愛媛・今治市', 'J2', '{imabari}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["メイン1階プレミアム","メイン1階S","メイン1階A","メイン2階プレミアム","メイン2階S","メイン2階A","メイン1階車いす"]},{"label":"バック","area":"バック","seats":["バック中央","バックサイド"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ゴール裏南1階ホーム","ゴール裏南2階中央","ゴール裏南2階サイド","ゴール裏南1階車いす"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ゴール裏北ビジター","ゴール裏北ビジター車いす"]},{"label":"コーナー・北側","area":null,"seats":["コーナー","セブン-イレブン デッキ","セブン-イレブン カウンター","ネッツ愛媛 デッキ","ネッツ愛媛 カウンター","ゴール裏北ミックス","ゴール裏北ミックス車いす","ユニバーサル"]}]', 38),
  ('tosu', '駅前不動産スタジアム', '佐賀・鳥栖市', 'J2', '{tosu}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["SA席メイン指定北","SA席メイン指定南","A席メイン指定北","A席メイン指定南","B席メイン自由北","B席メイン自由南"]},{"label":"バック","area":"バック","seats":["SA席バック指定北","SA席バック指定南","A席バック指定北","A席バック指定南","B席バック自由"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ホーム立見指定"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジター立見指定"]},{"label":"その他のエリア","area":null,"seats":["サガンクリスタルシート（前方）","サガンクリスタルシート（後方）","SS席指定","S席指定","C席サイド自由北","C席サイド自由南","車椅子席"]}]', 39),
  ('oita', 'クラサスドーム大分', '大分・大分市', 'J2', '{oita}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["ロイヤルシート","メインSS指定席","メインS指定席","メインSA指定席","CROファミリーシート","トリニータシート2階"]},{"label":"バック","area":"バック","seats":["バックS指定席","バックA席"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["トリニータシート"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジターシート"]},{"label":"その他のエリア","area":null,"seats":["ミックスシート","ピッチサイドシート","車いす席"]}]', 40),
  ('miyazaki', 'いちご宮崎新富サッカー場', '宮崎・新富町', 'J2', '{miyazaki}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["メインSSS指定席","メインSS指定席（北）","メインSS指定席（南）","メインSS自由席","メインSAホーム自由席","メインSAミックス自由席"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ホームゴール裏A席"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジターゴール裏A席"]},{"label":"その他のエリア","area":null,"seats":["桝席","車いす席"]}]', 41),
  ('fukushima', 'とうほう・みんなのスタジアム', '福島・福島市', 'J3', '{fukushima}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["メインスタンドS指定席","メインスタンドA席"]},{"label":"バック","area":"バック","seats":["ピッチサイドシート"]},{"label":"ビジター","area":"メイン","seats":["ビジター指定席"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジター自由席"]}]', 42),
  ('kanseki', 'カンセキスタジアムとちぎ', '栃木・宇都宮市', 'J3', '{tochigi}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["メインSS指定席","パノラマシート","メインS指定席","メインS自由席","テーブル席","パーティーシート"]},{"label":"バック","area":"バック","seats":["バック自由席"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ホームゴール裏自由席"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジターゴール裏自由席"]},{"label":"その他のエリア","area":null,"seats":["プレミアムビューボックス","車椅子席"]}]', 43),
  ('shoda', '正田醤油スタジアム群馬', '群馬・前橋市', 'J3', '{gunma}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["指定席","メイン自由席","車いすエリア"]},{"label":"バック","area":"バック","seats":["バック自由席","ピッチサイドシート"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ホーム自由席"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジター自由席"]}]', 44),
  ('sagamihara', '相模原ギオンスタジアム', '神奈川・相模原市', 'J3', '{sagamihara}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["SS指定席","S指定席","A自由席","車椅子・ユニバーサルエリア"]},{"label":"バック","area":"バック","seats":["B自由席"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ホームゴール裏芝生席"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジターゴール裏芝生席"]}]', 45),
  ('alwin', 'サンプロ アルウィン', '長野・松本市', 'J3', '{matsumoto}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["SS席","S席","B席"]},{"label":"バック","area":"バック","seats":["A席","エキサイティングピッチシート","ちょっとピッチシート"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["アウェイ自由席"]},{"label":"ゴール裏・バック共通","area":null,"seats":["ホーム自由席"]}]', 46),
  ('nagano', '長野Uスタジアム', '長野・長野市', 'J3', '{nagano}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["メインSS指定席","メインSホーム指定席","メインS指定席"]},{"label":"バック","area":"バック","seats":["バックS自由席"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ホーム自由席"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジター自由席"]},{"label":"その他のエリア","area":null,"seats":["テラスデッキ","車イス席"]}]', 47),
  ('kanazawa', '金沢ゴーゴーカレースタジアム', '石川・金沢市', 'J3', '{kanazawa}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["プレミアムラウンジ席","フィールドシート","メインSS指定席","メインS指定席","メインA指定席","ビジターベンチサイド","キッズテラス付メイン上段自由席","ラウンジ付メイン上段自由席","ロイヤルVIP席"]},{"label":"バック","area":"バック","seats":["バックSS指定席","バックS指定席（ホーム）","バックS指定席（ミックス）","バックA指定席（ホーム）","バックA指定席（ミックス）","バック上段自由席","カウンター席","テーブルシート","ソファシート","畳シート","ファミリーシート","バック車いす・ベビーカー席"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ホームゴール裏立ち見自由席","ホームゴール裏車いす・ベビーカー席"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジターゴール裏立ち見自由席"]},{"label":"バック・ホームゴール裏共通","area":null,"seats":["シングルテーブル席"]}]', 48),
  ('nagaragawa', 'ヒマラヤスタジアム岐阜', '岐阜・岐阜市', 'J3', '{gifu}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["スーパーシート","メイン自由席","メイン自由車椅子席"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ホームゴール裏自由席"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジターゴール裏自由席"]},{"label":"バック・ホーム側共通","area":null,"seats":["バック・ホーム自由席","バック自由車椅子席"]}]', 49),
  ('hikone', '平和堂HATOスタジアム', '滋賀・彦根市', 'J3', '{shiga}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["メインS席","メインA席"]},{"label":"サポーター席","area":null,"seats":["レイラックサポーター席","ビジター席"]}]', 50),
  ('hanazono', '東大阪市花園ラグビー場', '大阪・東大阪市', 'J3', '{fcosaka}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["カテゴリー1","カテゴリー2 ホーム","カテゴリー2 ミックス","カテゴリー3 ホーム","カテゴリー3 ミックス","車いす席（カテゴリー2）"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["車いす席（ホームゴール裏）"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["アウェイゴール裏","車いす席（アウェイゴール裏）"]},{"label":"バック・ホームゴール裏共通","area":null,"seats":["カテゴリー4"]}]', 51),
  ('nara', 'ロートフィールド奈良', '奈良・奈良市', 'J3', '{nara}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["SS自由席","S自由席","A自由席","B自由席（ホーム）","B自由席（ミックス）","バリアフリー席"]},{"label":"バック","area":"バック","seats":["ホーム芝生自由席","ファミマシート（芝かぶり）"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジター芝生自由席"]}]', 52),
  ('axis', 'Axisバードスタジアム', '鳥取・鳥取市', 'J3', '{tottori}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["ロイヤルA自由席","メインスタンド自由席"]},{"label":"バック","area":"バック","seats":["バックスタンド自由席"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ゴール裏自由席（ホーム）"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ゴール裏自由席（アウェイ）"]},{"label":"その他のエリア","area":null,"seats":["エキサイティングシート"]}]', 53),
  ('ishin', '維新みらいふスタジアム', '山口・山口市', 'J3', '{yamaguchi}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["VIP指定席","SS指定席","S指定席","Sミックス指定席","A指定席","B指定席","Bミックス指定席","車いす指定席"]},{"label":"バック","area":"バック","seats":["バック自由席","ピッチサイドシート"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ホームゴール裏自由席"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジターゴール裏自由席"]},{"label":"その他のエリア","area":null,"seats":["ゆったり観戦シート","テーブル付ペアシート指定席"]}]', 54),
  ('pikara', '四国化成MEGLIOスタジアム', '香川・丸亀市', 'J3', '{sanuki}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["プリメーラ指定席","A席（上層）","A席（下層）","車椅子席"]},{"label":"バック","area":"バック","seats":["B席（ホームサポーター席）"]},{"label":"ビジター","area":"バック","seats":["アウェイ席"]}]', 55),
  ('ningineer', 'ニンジニアスタジアム', '愛媛・松山市', 'J3', '{ehime}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["P指定席","S自由席","A自由席"]},{"label":"バック","area":"バック","seats":["B自由席"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ホーム自由席"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジター自由席"]},{"label":"その他のエリア","area":null,"seats":["ピッチサイドシート","車いす自由席"]}]', 56),
  ('haruno', 'GIKENスタジアム', '高知・高知市', 'J3', '{kochi}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["メイン指定席","メイン自由席（ホーム）","メイン自由席（ミックス）"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["アウェイ自由席"]},{"label":"バック・ホームゴール裏共通","area":null,"seats":["ホーム自由席"]}]', 57),
  ('mikuni', 'ミクニワールドスタジアム北九州', '福岡・北九州市', 'J3', '{kitakyushu}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["ビジネスシート","G指定席","SS指定席","S自由席","A自由席","テーブルシート","車いす席"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["Bビジター自由席","Bビジター自由席車いすエリア"]},{"label":"バック・サイドスタンド共通","area":null,"seats":["Bホーム自由席","Bホーム自由席車いすエリア"]}]', 58),
  ('egao', 'えがお健康スタジアム', '熊本・熊本市', 'J3', '{kumamoto}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["火の国プレミアシート","SSミックス指定席","Sホーム指定席","Sミックス指定席","SAホーム自由席","SAミックス自由席","パートナー企業シート"]},{"label":"バック","area":"バック","seats":["Aホーム自由席","Cホーム自由席","Cミックス自由席"]},{"label":"ホームゴール裏","area":"ホームゴール裏","seats":["ホームゴール裏自由席"]},{"label":"ビジター","area":"ビジターゴール裏","seats":["ビジターゴール裏自由席"]}]', 59),
  ('shiranami', '白波スタジアム', '鹿児島・鹿児島市', 'J3', '{kagoshima}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["メインSS指定席","メインS指定席（北側）","メインS指定席（南側ミックス）","メインサイド自由席（北側）","メインサイド自由席（南側ミックス）","メイン車椅子席（ミックス）"]},{"label":"バック","area":"バック","seats":["ホーム指定席","ホーム自由席（立見推奨）"]},{"label":"ビジター","area":"バック","seats":["ビジター自由席"]},{"label":"その他のエリア","area":null,"seats":["エキサイティングシート","ゴール裏車椅子席（南側ミックス）"]}]', 60),
  ('okinawa', '沖縄県総合運動公園陸上競技場', '沖縄・沖縄市', 'J3', '{ryukyu}', null, null, null, '[{"label":"メイン","area":"メイン","seats":["メインSS指定席","メインS指定席","メイン自由席"]},{"label":"バック","area":"バック","seats":["バック自由席","ピッチサイドシート"]},{"label":"ビジター","area":"バック","seats":["ビジター"]}]', 61),
  ('kokuritsu', 'MUFGスタジアム（国立競技場）', '東京・新宿区', 'その他', '{}', null, '千駄ケ谷駅・国立競技場駅', '東京駅・品川駅', '[{"label":"階層","area":null,"seats":["1層","2層","3層"]}]', 62)
on conflict (id) do update set
  name = excluded.name,
  pref = excluded.pref,
  league = excluded.league,
  clubs = excluded.clubs,
  venue_group = excluded.venue_group,
  station = excluded.station,
  shinkansen = excluded.shinkansen,
  seat_categories = excluded.seat_categories,
  sort_order = excluded.sort_order;

with moved as (
  select c.id as old_id, m.id as new_id from public.stadiums c join public.stadiums m on not m.is_custom and c.name = left(m.name, 50) || '（移行中）' where c.is_custom
), logs as (
  update public.watch_logs w set stadium_id = moved.new_id from moved where w.stadium_id = moved.old_id
)
update public.seat_reviews r set stadium_id = moved.new_id from moved where r.stadium_id = moved.old_id;
delete from public.stadiums where is_custom and name like '%（移行中）';

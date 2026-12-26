import { localStore } from "./local-store";
import { createSupabaseStore } from "./supabase-store";
import type { Account, AccountNotice, NewVenue, NewWatchLog, Review, Stadium, WatchLog } from "./types";

export interface Store {
  /** true: Supabase 未接続。サンプルデータとブラウザ内保存で動く */
  demo: boolean;
  /** account が null なら、アカウント連携を使えない（デモモード） */
  load(): Promise<{
    stadiums: Stadium[]; logs: WatchLog[]; account: Account | null; notice: AccountNotice | null;
    /** アカウントに保存した応援クラブ。null は連携済みで未保存、undefined は未連携または読み込めなかった */
    team?: string | null;
  }>;
  /** 応援クラブをアカウントに保存する。Google 未連携なら何もしない */
  saveTeam(id: string): Promise<void>;
  reviews(stadiumId: string): Promise<Review[]>;
  /** venue を渡すと、その会場を登録（同名があれば再利用）してから記録する */
  createLog(log: NewWatchLog, venue: NewVenue | null): Promise<{ log: WatchLog; stadium: Stadium | null }>;
  /** 自分の記録を上書きする */
  updateLog(id: string, log: NewWatchLog, venue: NewVenue | null): Promise<{ log: WatchLog; stadium: Stadium | null }>;
  deleteLog(id: string): Promise<void>;
  /** Google の画面へ移動する。merge は匿名の記録を、既に使われている Google アカウントへまとめるとき */
  connectGoogle(merge: boolean): Promise<void>;
  signOut(): Promise<void>;
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const store: Store = url && key ? createSupabaseStore(url, key) : localStore;

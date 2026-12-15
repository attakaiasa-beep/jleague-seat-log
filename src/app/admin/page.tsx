import type { Metadata } from "next";
import { AdminDashboard } from "@/components/admin-dashboard";

export const metadata: Metadata = { title: "管理者ダッシュボード", robots: { index: false, follow: false } };

// ログイン情報はブラウザにしかないので、ここにはデータを含めない。権限の確認と集計は /api/admin が行う
export default function AdminPage() {
  return <AdminDashboard />;
}

import type { Metadata } from "next";
import { Share2 } from "lucide-react";
import { EmptyState } from "@/components/Feedback/EmptyState";
import { Header } from "@/components/Header/Header";
import { NavigationBar } from "@/components/Navigation/NavigationBar";

export const metadata: Metadata = { title: "共有" };

export default function SharePage() {
  return (
    <div className="page-shell">
      <Header title="共有" />
      <main className="page-content">
        <EmptyState
          icon={<Share2 size={32} strokeWidth={1.6} />}
          title="まだ共有できるものがありません。"
          description="クエストを完了すると、進捗を共有できます。"
        />
      </main>
      <NavigationBar />
    </div>
  );
}

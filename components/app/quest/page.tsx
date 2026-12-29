import type { Metadata } from "next";
import { Flag } from "lucide-react";
import { EmptyState } from "@/components/Feedback/EmptyState";
import { Header } from "@/components/Header/Header";
import { NavigationBar } from "@/components/Navigation/NavigationBar";

export const metadata: Metadata = { title: "クエスト" };

export default function QuestPage() {
  return (
    <div className="page-shell">
      <Header title="クエスト" />
      <main className="page-content">
        <EmptyState
          icon={<Flag size={32} strokeWidth={1.6} />}
          title="クエストが選ばれていません。"
          description="記録したクエストはフィードに表示されます。"
        />
      </main>
      <NavigationBar />
    </div>
  );
}

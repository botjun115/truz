import Link from "next/link";

export default function NotFound() {
  return (
    <div className="page-shell">
      <main className="flex flex-1 flex-col items-center justify-center px-6 text-center">
        <p className="font-display text-2xl font-semibold text-ink">ページが見つかりません</p>
        <p className="mt-2 text-sm text-soft">URLを確認するか、ホームに戻ってください。</p>
        <Link href="/" className="btn-primary mt-6">
          ホームへ戻る
        </Link>
      </main>
    </div>
  );
}

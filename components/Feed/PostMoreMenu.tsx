"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { MoreHorizontal } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { db } from "@/lib/firebase/firebase";
import { deleteOwnFeedPost } from "@/lib/textPost";

export function PostMoreMenu({
  postId,
  authorId,
  size = 28,
  className = "",
  onDeleted,
}: {
  postId: string;
  authorId: string;
  size?: number;
  className?: string;
  onDeleted?: () => void;
}) {
  const { user } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user?.id || user.id !== authorId) return null;

  const closeAll = () => {
    if (busy) return;
    setMenuOpen(false);
    setConfirmOpen(false);
    setError(null);
  };

  const handleDelete = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await deleteOwnFeedPost(db, postId, user.id);
      setConfirmOpen(false);
      setMenuOpen(false);
      onDeleted?.();
    } catch {
      setError("投稿を削除できませんでした。");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        aria-label="投稿メニュー"
        onClick={() => {
          setError(null);
          setMenuOpen(true);
        }}
        className={`flex items-center ${className}`}
      >
        <MoreHorizontal size={size} strokeWidth={2} />
      </button>

      <AnimatePresence>
        {menuOpen && !confirmOpen ? (
          <motion.div
            className="fixed inset-0 z-[70] flex items-end justify-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.button
              type="button"
              aria-label="閉じる"
              onClick={closeAll}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="投稿メニュー"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 38 }}
              className="relative w-full max-w-md rounded-t-[28px] border-t border-line bg-surface px-5 pb-10 pt-5"
            >
              <div className="mx-auto mb-5 h-1 w-10 rounded-full bg-line" />
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setConfirmOpen(true);
                }}
                className="flex h-12 w-full items-center justify-center text-sm text-[#ff3b30]"
              >
                削除
              </button>
              <button
                type="button"
                onClick={closeAll}
                className="mt-3 flex h-12 w-full items-center justify-center rounded-[16px] border border-line bg-surface text-sm font-semibold text-ink"
              >
                閉じる
              </button>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {confirmOpen ? (
          <motion.div
            className="fixed inset-0 z-[80] flex items-center justify-center px-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.button
              type="button"
              aria-label="閉じる"
              onClick={closeAll}
              className="absolute inset-0 bg-black/55 backdrop-blur-md"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="本当に消しますか？"
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="relative w-full max-w-sm rounded-[24px] border border-line bg-surface px-5 py-6"
            >
              <h2 className="text-center font-display text-lg font-semibold text-ink">
                本当に消しますか？
              </h2>
              <p className="mt-2 text-center text-sm leading-6 text-soft">
                この投稿は元に戻せません。
              </p>
              {error ? (
                <p className="mt-3 text-center text-sm text-[#ff3b30]">{error}</p>
              ) : null}
              <div className="mt-5 flex gap-2.5">
                <button
                  type="button"
                  onClick={closeAll}
                  disabled={busy}
                  className="flex h-12 flex-1 items-center justify-center rounded-[16px] border border-line bg-surface text-sm font-semibold text-ink disabled:opacity-40"
                >
                  キャンセル
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  disabled={busy}
                  className="flex h-12 flex-1 items-center justify-center text-sm text-[#ff3b30] disabled:opacity-40"
                >
                  {busy ? "削除中…" : "削除"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}

"use client";

import { AnimatePresence, motion } from "framer-motion";

export function CreateMenu({
  open,
  onClose,
  onTextPost,
  onQuest,
}: {
  open: boolean;
  onClose: () => void;
  onTextPost: () => void;
  onQuest: () => void;
}) {
  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="absolute inset-0 bg-black/50"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 380, damping: 38 }}
            className="relative w-full max-w-md rounded-t-card border-t border-line bg-surface px-5 pb-10 pt-4"
          >
            <div className="mx-auto mb-6 h-1 w-10 rounded-full bg-line" />
            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={onTextPost}
                className="h-12 rounded-control bg-ink text-sm font-semibold text-bg"
              >
                テキストを投稿
              </button>
              <button
                type="button"
                onClick={onQuest}
                className="h-12 rounded-control border border-line text-sm font-semibold text-ink"
              >
                クエストを始める
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

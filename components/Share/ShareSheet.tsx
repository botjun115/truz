"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Instagram, Link2, MessageCircle, Share2 } from "lucide-react";
import { auth, db } from "@/lib/firebase/firebase";
import { recordProfileShare } from "@/lib/profileShares";
import type { SharePayload } from "@/lib/share";

function rememberShare() {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  void recordProfileShare(db, uid).catch(() => undefined);
}

export function ShareSheet({
  open,
  payload,
  onClose,
}: {
  open: boolean;
  payload: SharePayload | null;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);

  useEffect(() => {
    setCanNativeShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
  }, []);

  useEffect(() => {
    if (!open) setCopied(false);
  }, [open]);

  const encodedText = encodeURIComponent(payload?.text ?? "");
  const encodedUrl = encodeURIComponent(payload?.url ?? "");

  const openIntent = useCallback((url: string) => {
    if (typeof window !== "undefined") {
      window.open(url, "_blank", "noopener,noreferrer");
      rememberShare();
    }
  }, []);

  const handleNativeShare = useCallback(async () => {
    if (!payload) return;
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({ title: payload.title, text: payload.text, url: payload.url });
        rememberShare();
      }
    } catch {
      // キャンセルは無視する
    }
  }, [payload]);

  const handleCopy = useCallback(async () => {
    if (!payload) return;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(`${payload.text} ${payload.url}`);
        rememberShare();
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      }
    } catch {
      // コピー失敗は無視する
    }
  }, [payload]);

  return (
    <AnimatePresence>
      {open && payload ? (
        <motion.div
          className="fixed inset-0 z-[70] flex items-end justify-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.button
            type="button"
            aria-label="閉じる"
            onClick={onClose}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="共有"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 380, damping: 38 }}
            className="relative w-full max-w-md rounded-t-[28px] border-t border-line bg-surface px-5 pb-10 pt-5"
          >
            <div className="mx-auto mb-5 h-1 w-10 rounded-full bg-line" />
            <h2 className="mb-4 font-display text-lg font-semibold text-ink">共有</h2>

            {canNativeShare ? (
              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="mb-3 flex h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-ink text-sm font-semibold text-bg"
              >
                <Share2 size={18} />
                共有…
              </button>
            ) : null}

            <div className="flex flex-col gap-2.5">
              <ShareRow
                icon={<Instagram size={18} />}
                label="Instagram"
                onClick={() => void handleNativeShare()}
              />
              <ShareRow
                icon={<XLogo />}
                label="X"
                onClick={() =>
                  openIntent(`https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`)
                }
              />
              <ShareRow
                icon={<MessageCircle size={18} />}
                label="LINE"
                onClick={() =>
                  openIntent(`https://social-plugins.line.me/lineit/share?url=${encodedUrl}`)
                }
              />
              <ShareRow
                icon={copied ? <Check size={18} /> : <Link2 size={18} />}
                label={copied ? "コピーしました" : "リンクをコピー"}
                onClick={() => void handleCopy()}
              />
            </div>

            <button
              type="button"
              onClick={onClose}
              className="mt-4 flex h-12 w-full items-center justify-center rounded-[16px] border border-line bg-surface text-sm font-semibold text-ink"
            >
              閉じる
            </button>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

function ShareRow({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.97 }}
      onClick={onClick}
      className="flex h-[54px] items-center gap-3 rounded-[16px] border border-line bg-surface px-4 text-left text-sm font-semibold text-ink"
    >
      {icon}
      <span className="flex-1">{label}</span>
    </motion.button>
  );
}

function XLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24h-6.66l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

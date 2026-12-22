"use client";

import { useState } from "react";
import { FirebaseError } from "firebase/app";
import { addDoc, serverTimestamp } from "firebase/firestore";
import { AnimatePresence, motion } from "framer-motion";
import { useAuth } from "@/context/AuthContext";
import { useUserProfile } from "@/hooks/useUserProfile";
import { db } from "@/lib/firebase/firebase";
import {
  AUTHOR_NAME_MAX_LENGTH,
  TEXT_POST_MAX_LENGTH,
  textPostsCollection,
} from "@/lib/textPost";
import { claimProfileName } from "@/lib/uniqueName";

export function TextPostComposer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { user, status, authError } = useAuth();
  const { profile } = useUserProfile();
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const trimmed = text.trim();
    if (!trimmed || saving) return;
    if (status !== "authenticated" || !user) {
      setError(authError ?? "ログインしていないため投稿できません。");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const authorName = (profile.name.trim() || "You").slice(0, AUTHOR_NAME_MAX_LENGTH);
      await claimProfileName(db, authorName, user.id);
      await addDoc(textPostsCollection(db), {
        authorId: user.id,
        authorName,
        text: trimmed.slice(0, TEXT_POST_MAX_LENGTH),
        createdAt: serverTimestamp(),
      });
      setText("");
      onClose();
    } catch (submitError) {
      if (submitError instanceof Error && !(submitError instanceof FirebaseError)) {
        setError(submitError.message);
      } else {
        const code = submitError instanceof FirebaseError ? submitError.code : "unknown";
        setError(
          code === "permission-denied"
            ? "投稿を保存できません (permission-denied)。ログイン済みユーザーへの作成がルールで許可されていません。"
            : `投稿を保存できません (${code})`,
        );
      }
    } finally {
      setSaving(false);
    }
  };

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
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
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
            <h2 className="mb-4 font-display text-xl font-semibold text-ink">投稿</h2>
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value.slice(0, TEXT_POST_MAX_LENGTH))}
              rows={5}
              placeholder="テキストを入力"
              className="w-full resize-none rounded-control border border-line bg-black/20 px-4 py-3 text-base text-ink outline-none placeholder:text-faint"
            />
            <p className="mt-2 text-right text-xs text-faint">
              {text.trim().length}/{TEXT_POST_MAX_LENGTH}
            </p>
            {error ? <p className="mt-3 text-sm text-soft">{error}</p> : null}
            <button
              type="button"
              onClick={() => void submit()}
              disabled={!text.trim() || saving || status !== "authenticated"}
              className="mt-4 flex h-12 w-full items-center justify-center rounded-control bg-ink text-sm font-semibold text-bg disabled:opacity-50"
            >
              {saving ? "投稿中…" : "投稿する"}
            </button>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

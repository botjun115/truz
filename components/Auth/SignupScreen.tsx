"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { APP_NAME } from "@/constants/config";
import { DURATION, EASE } from "@/constants/animation";
import { useAuth } from "@/context/AuthContext";

export function SignupScreen({ onBack }: { onBack: () => void }) {
  const { signUpWithEmail } = useAuth();
  const reduceMotion = useReducedMotion();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fade = reduceMotion
    ? { duration: 0 }
    : { duration: DURATION.slow, ease: EASE.out };

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      if (password !== confirmPassword) {
        throw new Error("パスワードが一致しません。");
      }
      await signUpWithEmail(email, password);
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : "アカウントを作成できませんでした。",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page-shell">
      <motion.main
        className="flex flex-1 flex-col justify-center px-6 pb-10 pt-[calc(env(safe-area-inset-top)+28px)]"
        initial={{ opacity: 0, y: reduceMotion ? 0 : 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={fade}
      >
        <motion.p
          className="font-sans text-[28px] font-bold leading-none tracking-[2px] text-ink"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ ...fade, delay: reduceMotion ? 0 : 0.04 }}
        >
          {APP_NAME} <span className="text-accent">•</span>
        </motion.p>

        <h1 className="mt-8 font-display text-2xl font-semibold text-ink">アカウントを作成</h1>
        <p className="mt-2 text-sm leading-6 text-soft">
          メールアドレスとパスワードを登録すると、別の端末でも同じ記録を使えます。
        </p>

        <form
          className="mt-8 space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <label className="block">
            <span className="sr-only">メールアドレス</span>
            <input
              type="email"
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="メールアドレス"
              className="h-12 w-full rounded-control border border-line bg-surface px-4 text-sm text-ink outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-faint focus:border-ink/40 focus:shadow-[0_0_0_3px_rgba(0,255,102,0.12)]"
            />
          </label>
          <label className="block">
            <span className="sr-only">パスワード</span>
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="パスワード（6文字以上）"
              className="h-12 w-full rounded-control border border-line bg-surface px-4 text-sm text-ink outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-faint focus:border-ink/40 focus:shadow-[0_0_0_3px_rgba(0,255,102,0.12)]"
            />
          </label>
          <label className="block">
            <span className="sr-only">パスワード（確認）</span>
            <input
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="パスワード（確認）"
              className="h-12 w-full rounded-control border border-line bg-surface px-4 text-sm text-ink outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-faint focus:border-ink/40 focus:shadow-[0_0_0_3px_rgba(0,255,102,0.12)]"
            />
          </label>

          {error ? (
            <motion.p
              initial={{ opacity: 0, y: reduceMotion ? 0 : 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-control bg-danger/15 px-3 py-2 text-sm text-danger"
            >
              {error}
            </motion.p>
          ) : null}

          <motion.button
            type="submit"
            disabled={busy}
            whileTap={reduceMotion || busy ? undefined : { scale: 0.98 }}
            className="btn-primary mt-2 w-full disabled:opacity-60"
          >
            {busy ? "作成中…" : "アカウントを作成"}
          </motion.button>
        </form>

        <button
          type="button"
          onClick={onBack}
          className="mt-5 w-full text-center text-sm font-semibold text-ink"
        >
          ログインに戻る
        </button>
      </motion.main>
    </div>
  );
}

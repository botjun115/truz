"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { APP_NAME } from "@/constants/config";
import { DURATION, EASE } from "@/constants/animation";
import { useAuth } from "@/context/AuthContext";

type LoginMode = "login" | "reset";

export function LoginScreen({
  onCreateAccount,
  onBrowse,
}: {
  onCreateAccount: () => void;
  onBrowse?: () => void;
}) {
  const { signInWithEmail, resetPassword } = useAuth();
  const reduceMotion = useReducedMotion();
  const [mode, setMode] = useState<LoginMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const fade = reduceMotion
    ? { duration: 0 }
    : { duration: DURATION.slow, ease: EASE.out };

  const submit = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (mode === "reset") {
        await resetPassword(email);
        setNotice("パスワード再設定の案内を送りました。メールを確認してください。");
        return;
      }
      await signInWithEmail(email, password);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "ログインできませんでした。");
    } finally {
      setBusy(false);
    }
  };

  const title = mode === "reset" ? "パスワードを再設定" : `${APP_NAME}にログイン`;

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

        <AnimatePresence mode="wait">
          <motion.div
            key={mode}
            initial={{ opacity: 0, y: reduceMotion ? 0 : 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduceMotion ? 0 : -8 }}
            transition={fade}
          >
            <h1 className="mt-8 font-display text-2xl font-semibold text-ink">{title}</h1>
            <p className="mt-2 text-sm leading-6 text-soft">
              {mode === "login"
                ? "メールアドレスでログインすると、別の端末でも同じ記録を使えます。"
                : "登録したメールアドレスに再設定の案内を送ります。"}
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
              {mode === "reset" ? null : (
                <label className="block">
                  <span className="sr-only">パスワード</span>
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="パスワード"
                    className="h-12 w-full rounded-control border border-line bg-surface px-4 text-sm text-ink outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-faint focus:border-ink/40 focus:shadow-[0_0_0_3px_rgba(0,255,102,0.12)]"
                  />
                </label>
              )}

              <AnimatePresence>
                {error ? (
                  <motion.p
                    key="error"
                    initial={{ opacity: 0, y: reduceMotion ? 0 : 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="rounded-control bg-danger/15 px-3 py-2 text-sm text-danger"
                  >
                    {error}
                  </motion.p>
                ) : null}
                {notice ? (
                  <motion.p
                    key="notice"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="text-sm text-soft"
                  >
                    {notice}
                  </motion.p>
                ) : null}
              </AnimatePresence>

              <motion.button
                type="submit"
                disabled={busy}
                whileTap={reduceMotion || busy ? undefined : { scale: 0.98 }}
                className="btn-primary mt-2 w-full disabled:opacity-60"
              >
                {busy ? "確認中…" : mode === "reset" ? "案内を送る" : "ログイン"}
              </motion.button>
            </form>

            {mode === "login" ? (
              <button
                type="button"
                onClick={() => {
                  setMode("reset");
                  setError(null);
                  setNotice(null);
                }}
                className="mt-5 w-full text-center text-sm font-semibold text-ink"
              >
                パスワードを忘れた場合
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                  setNotice(null);
                }}
                className="mt-5 w-full text-center text-sm font-semibold text-ink"
              >
                ログインに戻る
              </button>
            )}

            {mode === "login" ? (
              <motion.button
                type="button"
                onClick={onCreateAccount}
                whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                className="btn-secondary mt-4 w-full"
              >
                新しいアカウントを作成
              </motion.button>
            ) : null}
            {onBrowse ? (
              <button
                type="button"
                onClick={onBrowse}
                className="mt-4 w-full text-center text-sm text-soft"
              >
                フィードに戻る
              </button>
            ) : null}
          </motion.div>
        </AnimatePresence>
      </motion.main>
    </div>
  );
}

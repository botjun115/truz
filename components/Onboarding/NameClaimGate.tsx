"use client";

import { useEffect, useState } from "react";
import { APP_NAME } from "@/constants/config";
import { useAuth } from "@/context/AuthContext";
import { useUserProfile } from "@/hooks/useUserProfile";
import { db } from "@/lib/firebase/firebase";
import {
  NAME_CHECK_FAILED_MESSAGE,
  NAME_TAKEN_MESSAGE,
  PROFILE_NAME_MAX,
  claimProfileName,
} from "@/lib/uniqueName";

export function NameClaimGate({ children }: { children: React.ReactNode }) {
  const { user, accountEmail } = useAuth();
  const { profile, hydrated, update } = useUserProfile();
  const [status, setStatus] = useState<"checking" | "ready" | "rename" | "error">("checking");
  const [name, setName] = useState(profile.name);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!user || !hydrated) return;
    if (!accountEmail) {
      setStatus("ready");
      return;
    }
    let cancelled = false;
    setStatus("checking");
    setError(null);
    void claimProfileName(db, profile.name, user.id)
      .then(() => {
        if (!cancelled) setStatus("ready");
      })
      .catch((claimError: unknown) => {
        if (cancelled) return;
        const message = claimError instanceof Error ? claimError.message : NAME_CHECK_FAILED_MESSAGE;
        if (message === NAME_TAKEN_MESSAGE) {
          setName("");
          setStatus("rename");
          setError(NAME_TAKEN_MESSAGE);
          return;
        }
        setStatus("error");
        setError(message || NAME_CHECK_FAILED_MESSAGE);
      });
    return () => {
      cancelled = true;
    };
  }, [user, hydrated, profile.name, retryKey, accountEmail]);

  const saveNewName = async () => {
    if (!user) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError("名前を入力してください。");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await claimProfileName(db, trimmed, user.id);
      const ok = update({ name: trimmed.slice(0, PROFILE_NAME_MAX) });
      if (!ok) {
        setError("保存容量が上限を超えました。");
        return;
      }
      setStatus("ready");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : NAME_CHECK_FAILED_MESSAGE);
    } finally {
      setSaving(false);
    }
  };

  if (status === "ready") return children;

  if (status === "checking") {
    return <div className="page-shell" />;
  }

  return (
    <div className="page-shell">
      <main className="flex flex-1 flex-col px-5 pb-8 pt-[calc(env(safe-area-inset-top)+28px)]">
        <p className="font-sans text-[28px] font-bold leading-none tracking-[2px] text-ink">
          {APP_NAME} <span className="text-accent">•</span>
        </p>
        {status === "rename" ? (
          <>
            <h1 className="mt-8 font-display text-2xl font-semibold text-ink">名前を変更</h1>
            <p className="mt-2 text-sm text-soft">ほかの人と同じ名前は使えません。</p>
            <input
              value={name}
              maxLength={PROFILE_NAME_MAX}
              onChange={(event) => setName(event.target.value)}
              placeholder="名前"
              className="mt-8 h-11 w-full rounded-control border border-line bg-surface-2 px-3 text-sm text-ink outline-none placeholder:text-faint"
            />
            <span className="mt-2 text-[11px] text-faint">
              {name.length}/{PROFILE_NAME_MAX}
            </span>
          </>
        ) : (
          <>
            <h1 className="mt-8 font-display text-2xl font-semibold text-ink">名前を確認できませんでした</h1>
            <p className="mt-2 text-sm text-soft">通信を確認して、もう一度お試しください。</p>
          </>
        )}
        {error ? (
          <p className="mt-5 rounded-control bg-danger/15 px-3 py-2 text-sm text-danger">{error}</p>
        ) : null}
        <button
          type="button"
          disabled={saving}
          onClick={() => {
            if (status === "rename") void saveNewName();
            else setRetryKey((value) => value + 1);
          }}
          className="btn-primary mt-auto w-full disabled:opacity-60"
        >
          {saving ? "確認中…" : status === "rename" ? "この名前にする" : "もう一度試す"}
        </button>
      </main>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Upload } from "lucide-react";
import { DURATION, EASE } from "@/constants/animation";
import { ProfileAvatar } from "@/components/Profile/ProfileAvatar";
import { APP_NAME } from "@/constants/config";
import { useAuth } from "@/context/AuthContext";
import { useFeedPosts } from "@/hooks/useFeedPosts";
import { auth, db } from "@/lib/firebase/firebase";
import { imageFileToResizedDataUrl } from "@/lib/imageFile";
import { publishProfileAvatar, saveUserAvatar, saveUserCover } from "@/lib/publicAvatar";
import {
  NAME_CHECK_FAILED_MESSAGE,
  NAME_TAKEN_MESSAGE,
  NAME_UNUSABLE_MESSAGE,
  claimProfileName,
  isProfileNameTaken,
  isUsableProfileName,
} from "@/lib/uniqueName";
import type { UserProfile } from "@/types/profile";

const NAME_MAX = 30;
const AVATAR_MAX_PX = 256;
const COVER_MAX_PX = 720;
const SPLASH_MS = 2000;

type Step = "hello" | "name" | "icon" | "cover" | "welcome";

export function OnboardingScreen({
  update,
}: {
  update: (patch: Partial<UserProfile>) => boolean;
}) {
  const { user } = useAuth();
  const { posts } = useFeedPosts();
  const reduceMotion = useReducedMotion();
  const fade = reduceMotion
    ? { duration: 0 }
    : { duration: DURATION.slow, ease: EASE.out };
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const [step, setStep] = useState<Step>("hello");
  const [name, setName] = useState("");
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(null);
  const [coverDataUrl, setCoverDataUrl] = useState<string | null>(null);
  const [checkingName, setCheckingName] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const publishedAvatarUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (step !== "hello") return;
    const timer = window.setTimeout(() => setStep("name"), SPLASH_MS);
    return () => window.clearTimeout(timer);
  }, [step]);

  useEffect(() => {
    if (step !== "welcome" || !saved) return;
    const timer = window.setTimeout(() => {
      update({
        name: name.trim().slice(0, NAME_MAX),
        avatarDataUrl,
        avatarPublicUrl: publishedAvatarUrlRef.current,
        coverDataUrl,
      });
    }, SPLASH_MS);
    return () => window.clearTimeout(timer);
  }, [step, saved, name, avatarDataUrl, coverDataUrl, update]);

  const handleAvatar = async (file: File | undefined) => {
    if (!file) return;
    try {
      setAvatarDataUrl(await imageFileToResizedDataUrl(file, AVATAR_MAX_PX));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "画像の読み込みに失敗しました。");
    }
  };

  const handleCover = async (file: File | undefined) => {
    if (!file) return;
    try {
      setCoverDataUrl(await imageFileToResizedDataUrl(file, COVER_MAX_PX));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "画像の読み込みに失敗しました。");
    }
  };

  const goNextFromName = async () => {
    const trimmedName = name.trim();
    if (trimmedName.length === 0) {
      setError("名前を入力してください。");
      return;
    }
    if (!isUsableProfileName(trimmedName)) {
      setError(NAME_UNUSABLE_MESSAGE);
      return;
    }
    setCheckingName(true);
    setError(null);
    try {
      const taken = await isProfileNameTaken(db, trimmedName, user?.id ?? null, posts);
      if (taken) {
        setError(NAME_TAKEN_MESSAGE);
        return;
      }
      setStep("icon");
    } catch {
      setError(NAME_CHECK_FAILED_MESSAGE);
    } finally {
      setCheckingName(false);
    }
  };

  const goNextFromIcon = () => {
    if (!avatarDataUrl) {
      setError("アイコンを選んでください。");
      return;
    }
    setError(null);
    setStep("cover");
  };

  const finishSetup = async () => {
    const trimmedName = name.trim();
    if (!trimmedName || !avatarDataUrl) {
      setError("名前とアイコンを設定してください。");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (user) {
        try {
          await claimProfileName(db, trimmedName, user.id, posts);
        } catch (claimError) {
          if (claimError instanceof Error && claimError.message === NAME_TAKEN_MESSAGE) {
            setStep("name");
          }
          throw claimError;
        }
      }
      setSaved(true);
      setStep("welcome");
      const currentUser = auth.currentUser;
      if (currentUser && user) {
        try {
          const avatarUrl = await publishProfileAvatar(avatarDataUrl, await currentUser.getIdToken());
          await saveUserAvatar(db, user.id, avatarUrl);
          publishedAvatarUrlRef.current = avatarUrl;
          if (coverDataUrl?.startsWith("data:")) {
            const coverUrl = await publishProfileAvatar(coverDataUrl, await currentUser.getIdToken());
            await saveUserCover(db, user.id, coverUrl);
          }
        } catch {
          // HomeFeed retries publishing the local avatar after setup.
        }
      }
    } catch (saveError) {
      setSaved(false);
      setError(
        saveError instanceof Error ? saveError.message : "プロフィールを保存できませんでした。",
      );
    } finally {
      setSaving(false);
    }
  };

  if (step === "hello" || step === "welcome") {
    return (
      <div className="page-shell">
        <motion.main
          className="flex flex-1 flex-col items-center justify-center px-5"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={fade}
        >
          <motion.p
            className="font-sans text-[28px] font-bold leading-none tracking-[2px] text-ink"
            initial={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={fade}
          >
            {APP_NAME} <span className="text-accent">•</span>
          </motion.p>
          <motion.p
            className="mt-8 font-display text-3xl font-semibold text-ink"
            initial={{ opacity: 0, y: reduceMotion ? 0 : 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...fade, delay: reduceMotion ? 0 : 0.12 }}
          >
            {step === "hello" ? "はじめまして" : "ようこそ"}
          </motion.p>
        </motion.main>
      </div>
    );
  }

  return (
    <div className="page-shell">
      <main className="flex flex-1 flex-col px-5 pb-8 pt-[calc(env(safe-area-inset-top)+28px)]">
        <motion.p
          className="font-sans text-[28px] font-bold leading-none tracking-[2px] text-ink"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={fade}
        >
          {APP_NAME} <span className="text-accent">•</span>
        </motion.p>

        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            className="flex flex-1 flex-col"
            initial={{ opacity: 0, y: reduceMotion ? 0 : 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduceMotion ? 0 : -10 }}
            transition={fade}
          >
            {step === "name" ? (
              <>
                <h1 className="mt-8 font-display text-2xl font-semibold text-ink">名前を入力</h1>
                <p className="mt-2 text-sm text-soft">ほかの人と同じ名前は使えません。</p>
                <input
                  value={name}
                  maxLength={NAME_MAX}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="名前"
                  className="mt-8 h-12 w-full rounded-control border border-line bg-surface px-4 text-sm text-ink outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-faint focus:border-ink/40 focus:shadow-[0_0_0_3px_rgba(0,255,102,0.12)]"
                />
                <span className="mt-2 text-[11px] text-faint">
                  {name.length}/{NAME_MAX}
                </span>
              </>
            ) : null}

            {step === "icon" ? (
              <>
                <h1 className="mt-8 font-display text-2xl font-semibold text-ink">アイコンを設定</h1>
                <p className="mt-2 text-sm text-soft">プロフィールに表示する写真を選んでください。</p>
                <div className="mt-8 flex items-center gap-4">
                  <ProfileAvatar name={name || "?"} avatarDataUrl={avatarDataUrl} size={72} />
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-control border border-line bg-surface px-4 py-2.5 text-sm font-semibold text-ink"
                  >
                    <Upload size={16} /> アイコンを選ぶ
                  </button>
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => void handleAvatar(e.target.files?.[0])}
                  />
                </div>
              </>
            ) : null}

            {step === "cover" ? (
              <>
                <h1 className="mt-8 font-display text-2xl font-semibold text-ink">背景を設定</h1>
                <p className="mt-2 text-sm text-soft">任意です。あとからプロフィールを編集でも変えられます。</p>
                <button
                  type="button"
                  onClick={() => coverInputRef.current?.click()}
                  className="relative mt-8 h-28 w-full overflow-hidden rounded-card border border-line bg-surface-2"
                  style={
                    coverDataUrl
                      ? {
                          backgroundImage: `url(${coverDataUrl})`,
                          backgroundSize: "cover",
                          backgroundPosition: "center",
                        }
                      : undefined
                  }
                >
                  <span className="absolute inset-0 flex items-center justify-center text-sm font-semibold text-ink">
                    {coverDataUrl ? "背景を変更" : "背景を選ぶ"}
                  </span>
                </button>
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => void handleCover(e.target.files?.[0])}
                />
              </>
            ) : null}

            {error ? (
              <motion.p
                initial={{ opacity: 0, y: reduceMotion ? 0 : 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-5 rounded-control bg-danger/15 px-3 py-2 text-sm text-danger"
              >
                {error}
              </motion.p>
            ) : null}

            <motion.button
              type="button"
              disabled={checkingName || saving}
              whileTap={reduceMotion || checkingName || saving ? undefined : { scale: 0.98 }}
              onClick={() => {
                if (step === "name") void goNextFromName();
                else if (step === "icon") goNextFromIcon();
                else void finishSetup();
              }}
              className="btn-primary mt-auto w-full disabled:opacity-60"
            >
              {checkingName || saving ? "確認中…" : "次へ"}
            </motion.button>
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}

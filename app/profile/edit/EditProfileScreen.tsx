"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, Upload } from "lucide-react";
import { NavigationBar } from "@/components/Navigation/NavigationBar";
import { ProfileAvatar } from "@/components/Profile/ProfileAvatar";
import { ROUTES } from "@/constants/routes";
import { useAuth } from "@/context/AuthContext";
import { useUserProfile } from "@/hooks/useUserProfile";
import { auth, db } from "@/lib/firebase/firebase";
import { imageFileToResizedDataUrl } from "@/lib/imageFile";
import {
  publishProfileAvatar,
  resolveOwnAvatarUrl,
  saveUserAvatar,
  saveUserCover,
} from "@/lib/publicAvatar";
import {
  NAME_CHECK_FAILED_MESSAGE,
  claimProfileName,
  isUsableProfileName,
} from "@/lib/uniqueName";

const NAME_MAX = 30;
const BIO_MAX = 120;
const AVATAR_MAX_PX = 256;
const COVER_MAX_PX = 720;

export function EditProfileScreen() {
  const { profile, hydrated, update } = useUserProfile();
  const { user } = useAuth();
  const router = useRouter();
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(null);
  const [coverDataUrl, setCoverDataUrl] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!hydrated || loaded) return;
    setName(profile.name);
    setBio(profile.bio);
    setAvatarDataUrl(profile.avatarDataUrl);
    setCoverDataUrl(profile.coverDataUrl);
    setLoaded(true);
  }, [hydrated, loaded, profile]);

  const handleAvatar = async (file: File | undefined) => {
    if (!file) return;
    try {
      setAvatarDataUrl(await imageFileToResizedDataUrl(file, AVATAR_MAX_PX));
    } catch (e) {
      setError(e instanceof Error ? e.message : "画像の読み込みに失敗しました。");
    }
  };

  const handleCover = async (file: File | undefined) => {
    if (!file) return;
    try {
      setCoverDataUrl(await imageFileToResizedDataUrl(file, COVER_MAX_PX));
    } catch (e) {
      setError(e instanceof Error ? e.message : "画像の読み込みに失敗しました。");
    }
  };

  const handleSave = async () => {
    const trimmedName = name.trim();
    if (trimmedName.length === 0) {
      setError("名前を入力してください。");
      return;
    }
    if (!isUsableProfileName(trimmedName)) {
      setError("この名前は使えません。");
      return;
    }
    if (!user) {
      setError("ログインしていないため、プロフィールを保存できません。");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await claimProfileName(db, trimmedName, user.id);
    } catch (nameError) {
      setSaving(false);
      setError(nameError instanceof Error ? nameError.message : NAME_CHECK_FAILED_MESSAGE);
      return;
    }
    const avatarChanged = avatarDataUrl !== profile.avatarDataUrl;
    const coverChanged = coverDataUrl !== profile.coverDataUrl;
    const ok = update({
      name: trimmedName.slice(0, NAME_MAX),
      bio: bio.slice(0, BIO_MAX),
      avatarDataUrl,
      avatarPublicUrl: avatarChanged ? null : (profile.avatarPublicUrl ?? null),
      coverDataUrl,
      coverPublicUrl: coverChanged ? null : (profile.coverPublicUrl ?? null),
    });
    if (!ok) {
      setSaving(false);
      setError("保存容量が上限を超えました。画像を小さいものに変えてお試しください。");
      return;
    }
    const needsPublish =
      Boolean(avatarDataUrl?.startsWith("data:")) &&
      (avatarChanged || !profile.avatarPublicUrl);
    if (needsPublish && avatarDataUrl) {
      try {
        const currentUser = auth.currentUser;
        if (!currentUser) {
          throw new Error("ログインしていないため、プロフィール画像を公開できません。");
        }
        const avatarUrl = await publishProfileAvatar(avatarDataUrl, await currentUser.getIdToken());
        await saveUserAvatar(db, user.id, avatarUrl);
        update({ avatarPublicUrl: avatarUrl });
      } catch (saveError) {
        setError(
          saveError instanceof Error
            ? saveError.message
            : "プロフィール画像を公開できませんでした。",
        );
        setSaving(false);
        return;
      }
    }
    const needsCoverPublish =
      Boolean(coverDataUrl?.startsWith("data:")) &&
      (coverChanged || !profile.coverPublicUrl);
    if (needsCoverPublish && coverDataUrl) {
      try {
        const currentUser = auth.currentUser;
        if (!currentUser) {
          throw new Error("ログインしていないため、背景画像を公開できません。");
        }
        const coverUrl = await publishProfileAvatar(coverDataUrl, await currentUser.getIdToken());
        await saveUserCover(db, user.id, coverUrl);
        update({ coverPublicUrl: coverUrl });
      } catch (saveError) {
        setError(
          saveError instanceof Error
            ? saveError.message
            : "背景画像を公開できませんでした。",
        );
        setSaving(false);
        return;
      }
    }
    setSaving(false);
    setError(null);
    router.push(ROUTES.profile);
  };

  return (
    <div className="page-shell">
      <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-line bg-bg/85 px-4 pb-3 pt-[calc(env(safe-area-inset-top)+12px)] backdrop-blur-md">
        <button
          type="button"
          onClick={() => router.push(ROUTES.profile)}
          aria-label="戻る"
          className="-ml-2 p-2 text-ink"
        >
          <ChevronLeft size={22} />
        </button>
        <h1 className="font-display text-lg font-semibold text-ink">プロフィールを編集</h1>
      </header>

      <main className="flex-1 space-y-7 px-5 pb-28 pt-5">
        {error ? (
          <p className="rounded-control bg-danger/15 px-3 py-2 text-sm text-danger">{error}</p>
        ) : null}

        <section className="space-y-3">
          <SectionLabel>プロフィール写真</SectionLabel>
          <div className="flex items-center gap-4">
            <ProfileAvatar
              name={name}
              avatarDataUrl={avatarDataUrl ?? resolveOwnAvatarUrl(profile)}
              size={64}
            />
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-control border border-line bg-surface px-4 py-2.5 text-sm font-semibold text-ink"
            >
              <Upload size={16} /> 変更
            </button>
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => handleAvatar(e.target.files?.[0])}
            />
          </div>
        </section>

        <section className="space-y-2">
          <SectionLabel>名前</SectionLabel>
          <input
            value={name}
            maxLength={NAME_MAX}
            onChange={(e) => setName(e.target.value)}
            className="h-11 w-full rounded-control border border-line bg-surface-2 px-3 text-sm text-ink outline-none"
          />
          <span className="text-[11px] text-faint">{name.length}/{NAME_MAX}</span>
          <p className="text-xs text-faint">ほかの人と同じ名前は使えません。</p>
        </section>

        <section className="space-y-2">
          <SectionLabel>自己紹介</SectionLabel>
          <textarea
            value={bio}
            maxLength={BIO_MAX}
            rows={3}
            onChange={(e) => setBio(e.target.value)}
            className="w-full resize-none rounded-control border border-line bg-surface-2 px-3 py-2 text-sm text-ink outline-none"
          />
          <span className="text-[11px] text-faint">{bio.length}/{BIO_MAX}</span>
        </section>

        <section className="space-y-3">
          <SectionLabel>カバー画像</SectionLabel>
          <div
            className="h-24 w-full rounded-card border border-line bg-surface-2"
            style={
              coverDataUrl
                ? { backgroundImage: `url(${coverDataUrl})`, backgroundSize: "cover", backgroundPosition: "center" }
                : undefined
            }
          />
          <button
            type="button"
            onClick={() => coverInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-control border border-line bg-surface px-4 py-2.5 text-sm font-semibold text-ink"
          >
            <Upload size={16} /> カバーを変更
          </button>
          <input
            ref={coverInputRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => handleCover(e.target.files?.[0])}
          />
        </section>

        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="flex h-12 w-full items-center justify-center rounded-control bg-ink text-sm font-semibold text-bg disabled:opacity-60"
        >
          {saving ? "保存中…" : "変更を保存"}
        </button>
      </main>
      <NavigationBar />
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="font-mono text-xs font-semibold uppercase tracking-widest text-soft">{children}</p>
  );
}

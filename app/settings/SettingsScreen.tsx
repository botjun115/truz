"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, Upload } from "lucide-react";
import {
  isNotificationSoundEnabled,
  setNotificationSoundEnabled,
  subscribeNotificationSoundSetting,
} from "@/lib/notificationSound";
import {
  readPushClientState,
  subscribeToPushNotifications,
  unsubscribeFromPushNotifications,
  type PushClientState,
} from "@/lib/push/client";
import { NavigationBar } from "@/components/Navigation/NavigationBar";
import { ProfileAvatar } from "@/components/Profile/ProfileAvatar";
import { useAuth } from "@/context/AuthContext";
import { applyTheme, useUserProfile } from "@/hooks/useUserProfile";
import { auth, db } from "@/lib/firebase/firebase";
import { imageFileToResizedDataUrl } from "@/lib/imageFile";
import { saveUserPrivacy } from "@/lib/privacy";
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
import type { ProfileThemePreference } from "@/types/profile";

const NAME_MAX = 30;
const BIO_MAX = 120;
const AVATAR_MAX_PX = 256;
const COVER_MAX_PX = 720;
const THEMES: readonly ProfileThemePreference[] = ["dark", "light", "system"];

/**
 * 設定画面(一括保存方式)。
 * すべての項目をローカルstateで一時保持し、テーマだけは即プレビュー反映。
 * localStorageへの確定保存は「Save Changes」を押したときのみ。
 */
export function SettingsScreen() {
  const { profile, hydrated, update } = useUserProfile();
  const { user, accountEmail, isAnonymous, signUpWithEmail } = useAuth();
  const router = useRouter();
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(null);
  const [coverDataUrl, setCoverDataUrl] = useState<string | null>(null);
  const [isPrivate, setIsPrivate] = useState(false);
  const [notificationSound, setNotificationSound] = useState(true);
  const [theme, setThemeState] = useState<ProfileThemePreference>("dark");
  const [pushState, setPushState] = useState<PushClientState | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushError, setPushError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [linkEmail, setLinkEmail] = useState("");
  const [linkPassword, setLinkPassword] = useState("");
  const [linkConfirmPassword, setLinkConfirmPassword] = useState("");
  const [linkingEmail, setLinkingEmail] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linkNotice, setLinkNotice] = useState<string | null>(null);

  useEffect(() => {
    setNotificationSound(isNotificationSoundEnabled());
    return subscribeNotificationSoundSetting(() => {
      setNotificationSound(isNotificationSoundEnabled());
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    void readPushClientState()
      .then((state) => {
        if (!cancelled) setPushState(state);
      })
      .catch(() => {
        if (!cancelled) {
          setPushState({
            supportMessage: "プッシュ通知の状態を確認できませんでした。",
            supported: false,
            permission: "unsupported",
            vapidConfigured: false,
            browserSubscribed: false,
            savedOnServer: false,
            statusLabel: "プッシュ通知の状態を確認できませんでした。",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydrated || loaded) return;
    setName(profile.name);
    setBio(profile.bio);
    setAvatarDataUrl(profile.avatarDataUrl);
    setCoverDataUrl(profile.coverDataUrl);
    setIsPrivate(profile.isPrivate);
    setThemeState(profile.theme);
    setLoaded(true);
  }, [hydrated, loaded, profile]);

  const previewTheme = (next: ProfileThemePreference) => {
    setThemeState(next);
    applyTheme(next);
  };

  const goBack = () => {
    applyTheme(profile.theme);
    router.push("/profile");
  };

  const handleLinkEmail = async () => {
    if (linkingEmail) return;
    setLinkingEmail(true);
    setLinkError(null);
    setLinkNotice(null);
    try {
      if (linkPassword !== linkConfirmPassword) {
        throw new Error("パスワードが一致しません。");
      }
      await signUpWithEmail(linkEmail, linkPassword);
      setLinkEmail("");
      setLinkPassword("");
      setLinkConfirmPassword("");
      setLinkNotice("メールアドレスを接続しました。");
    } catch (linkEmailError) {
      setLinkError(
        linkEmailError instanceof Error
          ? linkEmailError.message
          : "メールアドレスを接続できませんでした。",
      );
    } finally {
      setLinkingEmail(false);
    }
  };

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

  const refreshPushState = async () => {
    setPushState(await readPushClientState());
  };

  const handleEnablePush = async () => {
    if (pushBusy) return;
    setPushBusy(true);
    setPushError(null);
    try {
      await subscribeToPushNotifications();
      await refreshPushState();
    } catch (pushSubscribeError) {
      setPushError(
        pushSubscribeError instanceof Error
          ? pushSubscribeError.message
          : "プッシュ通知を有効にできませんでした。",
      );
      await refreshPushState().catch(() => undefined);
    } finally {
      setPushBusy(false);
    }
  };

  const handleDisablePush = async () => {
    if (pushBusy) return;
    setPushBusy(true);
    setPushError(null);
    try {
      await unsubscribeFromPushNotifications();
      await refreshPushState();
    } catch (pushUnsubscribeError) {
      setPushError(
        pushUnsubscribeError instanceof Error
          ? pushUnsubscribeError.message
          : "プッシュ通知を解除できませんでした。",
      );
      await refreshPushState().catch(() => undefined);
    } finally {
      setPushBusy(false);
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
      setError("ログインしていないため、公開設定を保存できません。");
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
      isPrivate,
      theme,
    });
    if (!ok) {
      setSaving(false);
      setError("保存容量が上限を超えました。画像を小さいものに変えてお試しください。");
      return;
    }
    try {
      await saveUserPrivacy(db, user.id, isPrivate);
    } catch (privacyError) {
      const message = privacyError instanceof Error ? privacyError.message : "";
      setError(
        message.toLowerCase().includes("permission")
          ? "公開設定を保存できませんでした。Firestoreのルール公開が必要です。"
          : message || "公開設定を保存できませんでした。",
      );
      setSaving(false);
      return;
    }
    const needsPublish =
      Boolean(avatarDataUrl?.startsWith("data:")) &&
      (avatarChanged || !profile.avatarPublicUrl);
    if (needsPublish && avatarDataUrl) {
      try {
        const currentUser = auth.currentUser;
        if (!currentUser || !user) {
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
        if (!currentUser || !user) {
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
    router.push("/profile");
  };

  return (
    <div className="page-shell">
      <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-line bg-bg/85 px-4 pb-3 pt-[calc(env(safe-area-inset-top)+12px)] backdrop-blur-md">
        <button type="button" onClick={goBack} aria-label="戻る" className="-ml-2 p-2 text-ink">
          <ChevronLeft size={22} />
        </button>
        <h1 className="font-display text-lg font-semibold text-ink">設定</h1>
      </header>

      <main className="flex-1 space-y-7 px-5 pb-28 pt-5">
        {error ? (
          <p className="rounded-control bg-danger/15 px-3 py-2 text-sm text-danger">{error}</p>
        ) : null}

        <section className="space-y-3">
          <div>
            <SectionLabel>アカウント</SectionLabel>
            <p className="mt-1 text-sm text-ink">
              {accountEmail ? `${accountEmail} でログイン中` : "ログイン中"}
            </p>
          </div>
          {isAnonymous || !accountEmail ? (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                void handleLinkEmail();
              }}
            >
              <p className="text-xs leading-5 text-faint">
                メールアドレスを接続すると、別の端末でも同じ記録でログインできます。
              </p>
              <input
                type="email"
                autoComplete="email"
                inputMode="email"
                value={linkEmail}
                onChange={(e) => setLinkEmail(e.target.value)}
                placeholder="メールアドレス"
                className="h-11 w-full rounded-control border border-line bg-surface-2 px-3 text-sm text-ink outline-none"
              />
              <input
                type="password"
                autoComplete="new-password"
                value={linkPassword}
                onChange={(e) => setLinkPassword(e.target.value)}
                placeholder="パスワード（6文字以上）"
                className="h-11 w-full rounded-control border border-line bg-surface-2 px-3 text-sm text-ink outline-none"
              />
              <input
                type="password"
                autoComplete="new-password"
                value={linkConfirmPassword}
                onChange={(e) => setLinkConfirmPassword(e.target.value)}
                placeholder="パスワード（確認）"
                className="h-11 w-full rounded-control border border-line bg-surface-2 px-3 text-sm text-ink outline-none"
              />
              {linkError ? (
                <p className="rounded-control bg-danger/15 px-3 py-2 text-sm text-danger">{linkError}</p>
              ) : null}
              {linkNotice ? <p className="text-sm text-soft">{linkNotice}</p> : null}
              <button
                type="submit"
                disabled={linkingEmail}
                className="inline-flex h-11 items-center justify-center rounded-control border border-line bg-surface px-4 text-sm font-semibold text-ink disabled:opacity-60"
              >
                {linkingEmail ? "接続中…" : "メールアドレスを接続"}
              </button>
            </form>
          ) : null}
        </section>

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

        <section className="flex items-center justify-between">
          <div>
            <SectionLabel>通知音</SectionLabel>
            <p className="mt-1 text-xs text-faint">
              コメント、いいね、フォローが届いたときに音を鳴らします。
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={notificationSound}
            onClick={() => setNotificationSoundEnabled(!notificationSound)}
            className={`relative h-7 w-12 rounded-full transition-colors ${
              notificationSound ? "bg-accent" : "bg-surface-2"
            }`}
          >
            <span
              className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${
                notificationSound ? "left-6" : "left-1"
              }`}
            />
          </button>
        </section>

        <section className="space-y-3">
          <div>
            <SectionLabel>プッシュ通知</SectionLabel>
            <p className="mt-1 text-xs text-faint">
              アプリを閉じているときも、許可した場合だけ通知を受け取ります。
            </p>
          </div>
          <p className="text-sm text-ink">
            {pushState?.statusLabel ?? "プッシュ通知の状態を確認しています…"}
          </p>
          {pushState?.supported ? (
            <p className="text-xs text-faint">{pushState.supportMessage}</p>
          ) : null}
          {pushError ? (
            <p className="rounded-control bg-danger/15 px-3 py-2 text-sm text-danger">{pushError}</p>
          ) : null}
          {pushState?.browserSubscribed ? (
            <button
              type="button"
              disabled={pushBusy}
              onClick={() => void handleDisablePush()}
              className="inline-flex h-11 items-center justify-center rounded-control border border-line bg-surface px-4 text-sm font-semibold text-ink disabled:opacity-60"
            >
              {pushBusy ? "解除中…" : "プッシュ通知を解除"}
            </button>
          ) : (
            <button
              type="button"
              disabled={pushBusy || pushState?.supported !== true}
              onClick={() => void handleEnablePush()}
              className="inline-flex h-11 items-center justify-center rounded-control border border-line bg-surface px-4 text-sm font-semibold text-ink disabled:opacity-60"
            >
              {pushBusy ? "確認中…" : "プッシュ通知を許可"}
            </button>
          )}
        </section>

        <section className="flex items-center justify-between">
          <div>
            <SectionLabel>非公開アカウント</SectionLabel>
            <p className="mt-1 text-xs text-faint">承認したフォロワーだけが投稿を見られます。</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={isPrivate}
            onClick={() => setIsPrivate((prev) => !prev)}
            className={`relative h-7 w-12 rounded-full transition-colors ${
              isPrivate ? "bg-accent" : "bg-surface-2"
            }`}
          >
            <span
              className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${
                isPrivate ? "left-6" : "left-1"
              }`}
            />
          </button>
        </section>

        <section className="space-y-2">
          <SectionLabel>テーマ</SectionLabel>
          <div className="grid grid-cols-3 gap-2">
            {THEMES.map((mode) => {
              const active = theme === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => previewTheme(mode)}
                  className={`rounded-control border py-2.5 text-sm font-semibold transition-colors ${
                    active ? "border-accent text-accent" : "border-line text-soft"
                  }`}
                >
                  {mode === "dark" ? "ダーク" : mode === "light" ? "ライト" : "端末に合わせる"}
                </button>
              );
            })}
          </div>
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
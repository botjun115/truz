"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, Settings } from "lucide-react";
import { PhotoLightbox } from "@/components/Media/PhotoLightbox";
import { ProfileAvatar } from "@/components/Profile/ProfileAvatar";
import { ShareButton } from "@/components/Share/ShareButton";
import { ROUTES } from "@/constants/routes";
import { profileLevel } from "@/lib/profileLevel";
import { resolveOwnAvatarUrl } from "@/lib/publicAvatar";
import { profileSharePayload } from "@/lib/share";
import type { UserProfile } from "@/types/profile";

export interface ProfileHeaderProps {
  profile: UserProfile;
  isOwnProfile?: boolean;
  action?: ReactNode;
  postCount?: number;
  followingCount?: number;
  durationMs?: number;
  followerCount?: number;
  shareCount?: number;
  commentCount?: number;
  showBack?: boolean;
}

export function ProfileHeader({
  profile,
  isOwnProfile = true,
  action,
  postCount = 0,
  followingCount = 0,
  durationMs = 0,
  followerCount = 0,
  shareCount = 0,
  commentCount = 0,
  showBack = false,
}: ProfileHeaderProps) {
  const router = useRouter();
  const level = profileLevel({ durationMs, followerCount, shareCount, commentCount });
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null);
  const avatarUrl = isOwnProfile ? resolveOwnAvatarUrl(profile) : profile.avatarDataUrl;
  const coverUrl = profile.coverDataUrl;

  const coverStyle = coverUrl
    ? {
        backgroundImage: `url(${coverUrl})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }
    : {
        backgroundImage:
          "linear-gradient(160deg, rgba(0,255,102,0.22) 0%, rgba(0,0,0,0.15) 42%, rgba(0,0,0,0.78) 100%)",
      };

  return (
    <div>
      <div className="relative w-full" style={coverStyle}>
        {coverUrl ? (
          <button
            type="button"
            aria-label="背景を拡大"
            onClick={() => setLightbox({ src: coverUrl, alt: "背景" })}
            className="absolute inset-0 z-[1]"
          />
        ) : null}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-black/25" />

        <div className="pointer-events-none relative z-10 flex items-center gap-3 px-[calc(1cm-0.4mm)] pb-[calc(1cm-0.4mm)] pt-[calc(env(safe-area-inset-top)+1cm-0.4mm)]">
          {showBack ? (
            <button
              type="button"
              onClick={() => router.back()}
              aria-label="戻る"
              className="pointer-events-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-sm"
            >
              <ChevronLeft size={20} />
            </button>
          ) : null}

          <div className="flex min-w-0 flex-1 items-center gap-3">
            {avatarUrl ? (
              <button
                type="button"
                aria-label="アイコンを拡大"
                onClick={() => setLightbox({ src: avatarUrl, alt: profile.name })}
                className="pointer-events-auto shrink-0"
              >
                <ProfileAvatar
                  name={profile.name}
                  avatarDataUrl={avatarUrl}
                  size={72}
                  className="border-2 border-white/80 shadow-[0_8px_24px_rgba(0,0,0,0.35)]"
                />
              </button>
            ) : (
              <ProfileAvatar
                name={profile.name}
                avatarDataUrl={null}
                size={72}
                className="border-2 border-white/80 shadow-[0_8px_24px_rgba(0,0,0,0.35)]"
              />
            )}
            <h1 className="truncate text-xl font-bold text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)]">
              {profile.name}
            </h1>
          </div>

          <div className="pointer-events-auto flex shrink-0 items-center gap-2">
            {action}
            <ShareButton
              payload={profileSharePayload({
                userId: profile.id,
                name: profile.name,
                isOwnProfile,
              })}
              size={18}
              label="プロフィールを共有"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-sm"
            />
            {isOwnProfile ? (
              <button
                type="button"
                onClick={() => router.push(ROUTES.settings)}
                aria-label="設定"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-sm"
              >
                <Settings size={20} />
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <div className="px-5 pt-4">
        {profile.bio.trim() ? (
          <p className="mb-4 text-sm leading-6 text-soft">{profile.bio.trim()}</p>
        ) : null}

        <div>
          <p className="text-sm font-semibold text-ink">レベル {level.level}</p>
          <div
            className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(level.progress * 100)}
            aria-label={`レベル${level.level}`}
          >
            <div
              className="h-full rounded-full bg-accent"
              style={{ width: `${Math.max(level.progress * 100, level.progress > 0 ? 6 : 0)}%` }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-faint">
            投稿 {postCount}　フォロー中 {followingCount}
          </p>
        </div>

        {isOwnProfile ? (
          <button
            type="button"
            onClick={() => router.push(ROUTES.editProfile)}
            className="mt-4 flex h-11 w-full items-center justify-center rounded-control border border-line bg-surface text-sm font-semibold text-ink"
          >
            プロフィールを編集
          </button>
        ) : null}
      </div>
      {lightbox ? (
        <PhotoLightbox
          src={lightbox.src}
          alt={lightbox.alt}
          onClose={() => setLightbox(null)}
        />
      ) : null}
    </div>
  );
}

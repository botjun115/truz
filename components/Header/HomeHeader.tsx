"use client";

import { useRouter } from "next/navigation";
import { FeedTabs } from "@/components/Feed/FeedTabs";
import { FollowingRail } from "@/components/Feed/FollowingRail";
import { ProfileAvatar } from "@/components/Profile/ProfileAvatar";
import { APP_NAME } from "@/constants/config";
import { ROUTES } from "@/constants/routes";
import { useAuth } from "@/context/AuthContext";
import { useRegisterGate } from "@/context/RegisterGateContext";
import { useUserProfile } from "@/hooks/useUserProfile";
import { resolveOwnAvatarUrl } from "@/lib/publicAvatar";
import type { FeedTab } from "@/types/feed";

export interface HomeHeaderProps {
  tab: FeedTab;
  onTabChange: (tab: FeedTab) => void;
  followingUserIds?: string[];
  followingNames?: Record<string, string>;
  followingAvatars?: Record<string, string>;
}

/** Home専用ヘッダー: 左上プロフィールアイコン + ロゴ + フォロー中 + タブ + チーム */
export function HomeHeader({
  tab,
  onTabChange,
  followingUserIds = [],
  followingNames = {},
  followingAvatars = {},
}: HomeHeaderProps) {
  const router = useRouter();
  const { accountEmail } = useAuth();
  const { openRegister } = useRegisterGate();
  const { profile } = useUserProfile();

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg">
      <div className="px-5 pt-[calc(env(safe-area-inset-top)+16px)]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.push(ROUTES.profile)}
            aria-label="プロフィールを開く"
            className="shrink-0"
          >
          <ProfileAvatar
            name={profile.name}
            avatarDataUrl={resolveOwnAvatarUrl(profile)}
            size={40}
          />
          </button>
          <p className="shrink-0 font-sans text-[28px] font-bold leading-none tracking-[2px] text-ink">
            {APP_NAME} <span className="text-accent">•</span>
          </p>
          <FollowingRail
            userIds={followingUserIds}
            names={followingNames}
            avatars={followingAvatars}
          />
        </div>
        <div className="mt-4">
          <FeedTabs tab={tab} onChange={onTabChange} onOpenTeam={() => router.push(ROUTES.team)} />
        </div>
        {accountEmail ? null : (
          <button
            type="button"
            onClick={openRegister}
            className="mt-3 pb-1.5 text-left text-[15px] leading-6 text-soft"
          >
            投稿やフォローをするには、<span className="font-semibold text-ink">登録</span>
          </button>
        )}
      </div>
    </header>
  );
}
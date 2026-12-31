"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { FollowButton } from "@/components/Profile/FollowButton";
import { FollowRequests } from "@/components/Profile/FollowRequests";
import { ProfileHeader } from "@/components/Profile/ProfileHeader";
import { ProfilePostGrid } from "@/components/Profile/ProfilePostGrid";
import { SponsoredSlot } from "@/components/Profile/SponsoredSlot";
import { NavigationBar } from "@/components/Navigation/NavigationBar";
import { ROUTES } from "@/constants/routes";
import { useAuth } from "@/context/AuthContext";
import { useQuestContext } from "@/context/QuestContext";
import { useAuthorAvatars } from "@/hooks/useAuthorAvatars";
import { useFeedPosts } from "@/hooks/useFeedPosts";
import { useFollowingCount } from "@/hooks/useFollowCounts";
import { useProfileLevelStats } from "@/hooks/useProfileLevelStats";
import { useFollowingIds } from "@/hooks/useFollowingIds";
import { useConfirmOpenedNotification } from "@/hooks/useConfirmOpenedNotification";
import { useUserProfile } from "@/hooks/useUserProfile";
import { db } from "@/lib/firebase/firebase";
import { canViewAuthorPosts, loadUserPrivacy } from "@/lib/privacy";
import { loadUserDisplayNames } from "@/lib/follows";
import { loadUserCover, resolveOwnAvatarUrl, resolveOwnCoverUrl } from "@/lib/publicAvatar";
import { questDurationTotalMs } from "@/lib/profileLevel";
import { isQuestFeedPost } from "@/lib/textPost";
import type { ProfileGridItem } from "@/components/Profile/ProfilePostGrid";
import type { UserProfile } from "@/types/profile";
import { formatPhotoDate } from "@/utils/time";

/**
 * 自分のプロフィール画面。
 * 共有写真は Firestore の photoUrl を既存の投稿グリッドで表示する。
 */
export function ProfileScreen({ userId }: { userId?: string }) {
  const { profile, hydrated } = useUserProfile();
  const { user } = useAuth();
  const { posts } = useFeedPosts();
  const { quests } = useQuestContext();
  const router = useRouter();
  const viewedUserId = userId ?? user?.id ?? null;
  const isOwnProfile = viewedUserId !== null && user !== null && viewedUserId === user.id;
  const viewedAvatarIds = useMemo(
    () => (viewedUserId ? [viewedUserId] : []),
    [viewedUserId],
  );
  const publicAvatars = useAuthorAvatars(viewedAvatarIds);
  const followingIds = useFollowingIds();
  const followingCount = useFollowingCount(viewedUserId);
  const levelStats = useProfileLevelStats(viewedUserId);
  const [viewedIsPrivate, setViewedIsPrivate] = useState(false);
  const [privacyLoaded, setPrivacyLoaded] = useState(false);
  const [viewedCoverUrl, setViewedCoverUrl] = useState<string | null>(null);
  const [viewedNameState, setViewedNameState] = useState<{ userId: string; name: string } | null>(
    null,
  );
  const myPostsFromFeed = useMemo(
    () => posts.filter((post) => viewedUserId !== null && post.authorId === viewedUserId),
    [posts, viewedUserId],
  );
  const canViewPosts =
    privacyLoaded &&
    canViewAuthorPosts(
      user?.id ?? null,
      viewedUserId ?? "",
      isOwnProfile ? profile.isPrivate : viewedIsPrivate,
      followingIds,
    );

  useEffect(() => {
    if (!viewedUserId || isOwnProfile) {
      setViewedIsPrivate(profile.isPrivate);
      setPrivacyLoaded(true);
      return;
    }
    let cancelled = false;
    setPrivacyLoaded(false);
    void loadUserPrivacy(db, viewedUserId)
      .then((next) => {
        if (!cancelled) {
          setViewedIsPrivate(next);
          setPrivacyLoaded(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setViewedIsPrivate(false);
          setPrivacyLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [viewedUserId, isOwnProfile, profile.isPrivate]);
  useEffect(() => {
    if (!viewedUserId || isOwnProfile) {
      setViewedCoverUrl(null);
      return;
    }
    let cancelled = false;
    void loadUserCover(db, viewedUserId)
      .then((url) => {
        if (!cancelled) setViewedCoverUrl(url);
      })
      .catch(() => {
        if (!cancelled) setViewedCoverUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [viewedUserId, isOwnProfile]);
  useEffect(() => {
    if (!viewedUserId || isOwnProfile) return;
    let cancelled = false;
    void loadUserDisplayNames(db, [viewedUserId])
      .then((names) => {
        if (!cancelled) {
          setViewedNameState({
            userId: viewedUserId,
            name: names[viewedUserId] ?? "ユーザー",
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setViewedNameState({ userId: viewedUserId, name: "ユーザー" });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [viewedUserId, isOwnProfile]);
  const viewedProfile = useMemo<UserProfile>(() => {
    if (isOwnProfile || !userId) {
      return {
        ...profile,
        id: viewedUserId ?? profile.id,
        coverDataUrl: resolveOwnCoverUrl(profile),
      };
    }
    const namedPost = myPostsFromFeed.find((post) => post.authorName.trim().length > 0);
    const viewedName =
      viewedNameState?.userId === userId ? viewedNameState.name : "";
    const reservedName = viewedName && viewedName !== "ユーザー" ? viewedName : "";
    return {
      ...profile,
      id: userId,
      name: reservedName || namedPost?.authorName || viewedName || "ユーザー",
      bio: "",
      avatarDataUrl:
        publicAvatars[userId] ??
        (user?.id === userId ? resolveOwnAvatarUrl(profile) : null),
      coverDataUrl: viewedCoverUrl,
    };
  }, [isOwnProfile, userId, profile, myPostsFromFeed, publicAvatars, user?.id, viewedCoverUrl, viewedNameState]);
  const myPosts = useMemo(
    () => quests.filter((quest) => quest.startPhoto !== null),
    [quests],
  );
  const gridItems = useMemo<ProfileGridItem[]>(() => {
    const sharedItems = myPostsFromFeed.map((post) => {
      const createdAt = post.createdAt?.getTime() ?? 0;
      const startAt =
        isQuestFeedPost(post) && post.durationMs !== null
          ? createdAt - post.durationMs
          : createdAt;
      return {
        id: post.id,
        label: post.text,
        startUri: isQuestFeedPost(post) ? post.startPhotoUrl : post.photoUrl,
        endUri: isQuestFeedPost(post) ? post.endPhotoUrl : null,
        startDate: formatPhotoDate(startAt),
        endDate: isQuestFeedPost(post) ? formatPhotoDate(createdAt) : undefined,
      };
    });
    const sharedStartUrls = new Set(
      sharedItems.flatMap((item) => (item.startUri ? [item.startUri] : [])),
    );
    const localOnly = isOwnProfile
      ? myPosts
          .filter((quest) => !quest.startPhoto || !sharedStartUrls.has(quest.startPhoto.uri))
          .map((quest) => ({
            id: quest.id,
            label: quest.questName,
            startUri: quest.startPhoto?.uri ?? null,
            endUri: quest.endPhoto?.uri ?? null,
            startDate: formatPhotoDate(quest.startPhoto?.createdAt || quest.startTimestamp),
            endDate: quest.endPhoto
              ? formatPhotoDate(quest.endPhoto.createdAt || quest.endTimestamp || 0)
              : undefined,
          }))
      : [];
    return [...sharedItems, ...localOnly];
  }, [myPostsFromFeed, myPosts, isOwnProfile]);
  const visibleGridItems = canViewPosts ? gridItems : [];
  const durationMs = canViewPosts
    ? questDurationTotalMs(myPostsFromFeed.filter(isQuestFeedPost))
    : 0;
  const sharedPostIds = useMemo(
    () => new Set(myPostsFromFeed.map((post) => post.id)),
    [myPostsFromFeed],
  );
  const profileDisplayed = Boolean(userId && viewedUserId && privacyLoaded);
  useConfirmOpenedNotification(
    profileDisplayed,
    profileDisplayed && viewedUserId
      ? { kind: "profile", targetId: viewedUserId }
      : null,
  );

  return (
    <div className="page-shell">
      <main className="flex-1 pb-24">
        <ProfileHeader
          profile={viewedProfile}
          isOwnProfile={isOwnProfile || !userId}
          postCount={visibleGridItems.length}
          followingCount={followingCount}
          durationMs={durationMs}
          followerCount={levelStats.followerCount}
          shareCount={levelStats.shareCount}
          commentCount={levelStats.commentCount}
          teamDayCount={levelStats.teamDayCount}
          action={
            !isOwnProfile && user && viewedUserId ? (
              <FollowButton
                viewerId={user.id}
                viewerName={profile.name}
                targetId={viewedUserId}
                targetIsPrivate={privacyLoaded && viewedIsPrivate}
                fullWidth
              />
            ) : null
          }
        />

        <div className="mt-4 px-5">
          <SponsoredSlot />
        </div>

        {isOwnProfile || !userId ? <FollowRequests /> : null}

        <div className="mt-6 px-5">
          <h2 className="mb-3 text-sm font-semibold text-ink">
            投稿
          </h2>
          {hydrated && privacyLoaded && !canViewPosts ? (
            <p className="py-10 text-center text-sm text-soft">
              このアカウントは非公開です。投稿を見るにはフォローしてください。
            </p>
          ) : null}
          {hydrated && canViewPosts ? (
            <ProfilePostGrid
              items={visibleGridItems}
              onSelect={(postId) => {
                if (sharedPostIds.has(postId)) {
                  router.push(ROUTES.post(postId));
                  return;
                }
                router.push("/");
              }}
            />
          ) : null}
        </div>
      </main>
      <NavigationBar />
    </div>
  );
}
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { FollowButton } from "@/components/Profile/FollowButton";
import { FollowRequests } from "@/components/Profile/FollowRequests";
import { PrivateArchive } from "@/components/Profile/PrivateArchive";
import { ProfileHeader } from "@/components/Profile/ProfileHeader";
import { ProfilePostGrid } from "@/components/Profile/ProfilePostGrid";
import { SponsoredSlot } from "@/components/Profile/SponsoredSlot";
import { NavigationBar } from "@/components/Navigation/NavigationBar";
import { useAuth } from "@/context/AuthContext";
import { useQuestContext } from "@/context/QuestContext";
import { useAuthorAvatars } from "@/hooks/useAuthorAvatars";
import { useFeedPosts } from "@/hooks/useFeedPosts";
import { useFollowingIds } from "@/hooks/useFollowingIds";
import { useUserProfile } from "@/hooks/useUserProfile";
import { db } from "@/lib/firebase/firebase";
import { canViewAuthorPosts, loadUserPrivacy } from "@/lib/privacy";
import { resolveOwnAvatarUrl } from "@/lib/publicAvatar";
import { isQuestFeedPost, type TextPost } from "@/lib/textPost";
import { normalizeProfileName } from "@/lib/uniqueName";
import type { UserProfile } from "@/types/profile";
import type { Quest } from "@/types/quest";

function questPostToQuest(post: TextPost): Quest | null {
  if (!isQuestFeedPost(post)) return null;
  const createdAt = post.createdAt?.getTime() ?? 0;
  const startTimestamp = createdAt - post.durationMs;
  return {
    id: post.id,
    questName: post.text,
    status: "completed",
    startPhoto: {
      id: `${post.id}_start`,
      kind: "start",
      uri: post.startPhotoUrl,
      width: 0,
      height: 0,
      createdAt: startTimestamp,
    },
    endPhoto: {
      id: `${post.id}_end`,
      kind: "end",
      uri: post.endPhotoUrl,
      width: 0,
      height: 0,
      createdAt,
    },
    startTimestamp,
    endTimestamp: createdAt,
    durationMs: post.durationMs,
  };
}

function photoPostToQuest(post: TextPost & { photoUrl: string }): Quest {
  const createdAt = post.createdAt?.getTime() ?? 0;
  return {
    id: post.id,
    questName: post.text,
    status: "completed",
    startPhoto: {
      id: post.id,
      kind: "start",
      uri: post.photoUrl,
      width: 0,
      height: 0,
      createdAt,
    },
    endPhoto: null,
    startTimestamp: createdAt,
    endTimestamp: null,
    durationMs: null,
  };
}

/**
 * 自分のプロフィール画面。
 * 共有写真は Firestore の photoUrl を既存の投稿グリッドで表示する。
 * Private Archive は端末内のまま。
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
  const [viewedIsPrivate, setViewedIsPrivate] = useState(false);
  const [privacyLoaded, setPrivacyLoaded] = useState(false);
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
  const viewedProfile = useMemo<UserProfile>(() => {
    if (isOwnProfile || !userId) return profile;
    const namedPost = myPostsFromFeed.find((post) => post.authorName.trim().length > 0);
    return {
      ...profile,
      id: userId,
      name: namedPost?.authorName ?? "User",
      bio: "",
      avatarDataUrl:
        publicAvatars[userId] ??
        (user?.id === userId ||
        (normalizeProfileName(namedPost?.authorName ?? "") === normalizeProfileName(profile.name) &&
          normalizeProfileName(profile.name) !== "you")
          ? resolveOwnAvatarUrl(profile)
          : null),
      coverDataUrl: null,
    };
  }, [isOwnProfile, userId, profile, myPostsFromFeed, publicAvatars, user?.id]);
  const myPosts = useMemo(
    () => quests.filter((quest) => quest.startPhoto !== null),
    [quests],
  );
  const gridQuests = useMemo<Quest[]>(() => {
    const sharedQuests = myPostsFromFeed.flatMap((post) => {
      const questPost = questPostToQuest(post);
      if (questPost) return [questPost];
      if (!post.photoUrl) return [];
      return [photoPostToQuest({ ...post, photoUrl: post.photoUrl })];
    });
    const sharedStartUrls = new Set(
      sharedQuests.flatMap((quest) => (quest.startPhoto ? [quest.startPhoto.uri] : [])),
    );
    const localOnly = isOwnProfile
      ? myPosts.filter(
          (quest) => !quest.startPhoto || !sharedStartUrls.has(quest.startPhoto.uri),
        )
      : [];
    return [...sharedQuests, ...localOnly];
  }, [myPostsFromFeed, myPosts, isOwnProfile]);
  const visibleGridQuests = canViewPosts ? gridQuests : [];

  return (
    <div className="page-shell">
      <main className="flex-1 pb-24">
        <ProfileHeader
          profile={viewedProfile}
          isOwnProfile={isOwnProfile || !userId}
          action={
            !isOwnProfile && user && viewedUserId ? (
              <FollowButton
                viewerId={user.id}
                viewerName={profile.name}
                targetId={viewedUserId}
                targetIsPrivate={privacyLoaded && viewedIsPrivate}
              />
            ) : null
          }
        />

     

        <div className="mt-5 px-5">
          <SponsoredSlot />
        </div>

        {isOwnProfile || !userId ? <FollowRequests /> : null}

        <div className="mt-6 px-5">
          <h2 className="mb-3 font-mono text-xs font-semibold uppercase tracking-widest text-soft">
            Posts
          </h2>
          {hydrated && privacyLoaded && !canViewPosts ? (
            <p className="py-10 text-center text-sm text-soft">
              This account is private. Follow to see their posts.
            </p>
          ) : null}
          {hydrated && canViewPosts ? (
            <ProfilePostGrid quests={visibleGridQuests} onSelect={() => router.push("/")} />
          ) : null}
        </div>

        {isOwnProfile || !userId ? (
          <div className="mt-6 px-5">
            <PrivateArchive />
          </div>
        ) : null}
      </main>
      <NavigationBar />
    </div>
  );
}
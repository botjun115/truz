"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { ProfileAvatar } from "@/components/Profile/ProfileAvatar";
import { PrivateArchive } from "@/components/Profile/PrivateArchive";
import { ProfileHeader } from "@/components/Profile/ProfileHeader";
import { ProfilePostGrid } from "@/components/Profile/ProfilePostGrid";
import { SponsoredSlot } from "@/components/Profile/SponsoredSlot";
import { NavigationBar } from "@/components/Navigation/NavigationBar";
import { useAuth } from "@/context/AuthContext";
import { useQuestContext } from "@/context/QuestContext";
import { useAuthorAvatars } from "@/hooks/useAuthorAvatars";
import { useFeedPosts } from "@/hooks/useFeedPosts";
import { useUserProfile } from "@/hooks/useUserProfile";
import { formatPostedAt, isQuestFeedPost, type TextPost } from "@/lib/textPost";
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
export function ProfileScreen() {
  const { profile, hydrated } = useUserProfile();
  const { user } = useAuth();
  const { posts } = useFeedPosts();
  const { quests } = useQuestContext();
  const router = useRouter();
  const myPostsFromFeed = useMemo(
    () => posts.filter((post) => user !== null && post.authorId === user.id),
    [posts, user],
  );
  const myTextPosts = useMemo(
    () => myPostsFromFeed.filter((post) => !isQuestFeedPost(post)),
    [myPostsFromFeed],
  );
  const ownAvatarIds = useMemo(() => (user ? [user.id] : []), [user]);
  const publicAvatars = useAuthorAvatars(ownAvatarIds);
  const ownAvatarUrl =
    (user ? publicAvatars[user.id] : undefined) ??
    profile.avatarPublicUrl ??
    profile.avatarDataUrl;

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
    const localOnly = myPosts.filter(
      (quest) => !quest.startPhoto || !sharedStartUrls.has(quest.startPhoto.uri),
    );
    return [...sharedQuests, ...localOnly];
  }, [myPostsFromFeed, myPosts]);

  return (
    <div className="page-shell">
      <main className="flex-1 pb-24">
        <ProfileHeader profile={profile} isOwnProfile />

     

        <div className="mt-5 px-5">
          <SponsoredSlot />
        </div>

        <div className="mt-6 px-5">
          <h2 className="mb-3 font-mono text-xs font-semibold uppercase tracking-widest text-soft">
            Posts
          </h2>
          {myTextPosts.length > 0 ? (
            <div className="mb-4 flex flex-col gap-3">
              {myTextPosts.map((post) => (
                <article key={post.id} className="rounded-media bg-surface-2 px-4 py-3">
                  <div className="flex items-center gap-3">
                    <ProfileAvatar name={post.authorName} avatarDataUrl={ownAvatarUrl} size={36} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{post.authorName}</p>
                      <p className="text-xs text-faint">{formatPostedAt(post.createdAt)}</p>
                    </div>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-5 text-ink">{post.text}</p>
                </article>
              ))}
            </div>
          ) : null}
          {hydrated ? (
            <ProfilePostGrid quests={gridQuests} onSelect={() => router.push("/")} />
          ) : null}
        </div>

        <div className="mt-6 px-5">
          <PrivateArchive />
        </div>
      </main>
      <NavigationBar />
    </div>
  );
}
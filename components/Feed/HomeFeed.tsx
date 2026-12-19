"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { FeedCard } from "@/components/Cards/FeedCard";
import { FeedList } from "@/components/Feed/FeedList";
import { TextPostCard } from "@/components/Feed/TextPostCard";
import { HomeHeader } from "@/components/Header/HomeHeader";
import { EASE } from "@/constants/animation";
import { useAuth } from "@/context/AuthContext";
import { useCreateQuest } from "@/context/CreateQuestContext";
import { useQuestContext } from "@/context/QuestContext";
import { useAuthorAvatars } from "@/hooks/useAuthorAvatars";
import { useFeedPosts } from "@/hooks/useFeedPosts";
import { useUserProfile } from "@/hooks/useUserProfile";
import { auth, db } from "@/lib/firebase/firebase";
import { publishProfileAvatar, saveUserAvatar } from "@/lib/publicAvatar";
import { MOCK_FEED_FOLLOWING, MOCK_FEED_FOR_YOU } from "@/lib/mockFeed";
import { questToFeedItem } from "@/lib/questToFeedItem";
import { isQuestFeedPost, type TextPost } from "@/lib/textPost";
import type { FeedItem, FeedTab } from "@/types/feed";
import type { PhotoAsset } from "@/types/photo";

function questFeedItem(post: TextPost, avatarUrl: string | null): FeedItem | null {
  if (!isQuestFeedPost(post)) return null;
  const createdAt = post.createdAt?.getTime() ?? Date.now();
  const startTimestamp = createdAt - post.durationMs;
  const photo = (uri: string, kind: "start" | "end", at: number): PhotoAsset => ({
    id: `${post.id}_${kind}`,
    kind,
    uri,
    width: 0,
    height: 0,
    createdAt: at,
  });
  return {
    id: post.id,
    author: {
      id: post.authorId,
      displayName: post.authorName,
      avatarUrl,
      createdAt,
    },
    quest: {
      id: post.id,
      questName: post.text,
      status: "completed",
      startPhoto: photo(post.startPhotoUrl, "start", startTimestamp),
      endPhoto: photo(post.endPhotoUrl, "end", createdAt),
      startTimestamp,
      endTimestamp: createdAt,
      durationMs: post.durationMs,
    },
    reactions: [],
    createdAt,
  };
}

function sharedRows(
  posts: TextPost[],
  currentUserId: string | null,
  ownAvatarUrl: string | null,
  publicAvatars: Record<string, string>,
): Array<{ key: string; item: FeedItem } | { key: string; post: TextPost }> {
  return posts.flatMap((post): Array<{ key: string; item: FeedItem } | { key: string; post: TextPost }> => {
    const avatarUrl =
      publicAvatars[post.authorId] ??
      (currentUserId !== null && post.authorId === currentUserId ? ownAvatarUrl : null);
    const item = questFeedItem(post, avatarUrl);
    if (item) return [{ key: post.id, item }];
    if (post.photoUrl) return [{ key: post.id, post }];
    return [];
  });
}

/** Home Feed画面全体(タブ状態 + モックデータ + 自分の公開クエストの出し分け) */
export function HomeFeed() {
  const [tab, setTab] = useState<FeedTab>("following");
  const { quests } = useQuestContext();
  const { user } = useAuth();
  const { profile, hydrated, update } = useUserProfile();
  const { startEndFlow } = useCreateQuest();
  const sharedPosts = useFeedPosts();

  const authorIds = useMemo(
    () => sharedPosts.posts.map((post) => post.authorId),
    [sharedPosts.posts],
  );
  const publicAvatars = useAuthorAvatars(authorIds);
  const sharedCards = useMemo(
    () =>
      sharedRows(
        sharedPosts.posts,
        user?.id ?? null,
        profile.avatarPublicUrl ?? profile.avatarDataUrl,
        publicAvatars,
      ),
    [sharedPosts.posts, user?.id, profile.avatarPublicUrl, profile.avatarDataUrl, publicAvatars],
  );

  useEffect(() => {
    if (!hydrated || !user || !profile.avatarDataUrl?.startsWith("data:")) return;
    if (profile.avatarPublicUrl) return;
    const currentUser = auth.currentUser;
    if (!currentUser) return;
    let cancelled = false;
    void currentUser
      .getIdToken()
      .then((idToken) => publishProfileAvatar(profile.avatarDataUrl ?? "", idToken))
      .then((avatarUrl) => saveUserAvatar(db, user.id, avatarUrl).then(() => avatarUrl))
      .then((avatarUrl) => {
        if (!cancelled) update({ avatarPublicUrl: avatarUrl });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [hydrated, user, profile.avatarDataUrl, profile.avatarPublicUrl, update]);
  const activeItems = useMemo(
    () => quests.filter((quest) => quest.status === "active").map(questToFeedItem),
    [quests],
  );
  const followingItems = MOCK_FEED_FOLLOWING;
  const items = tab === "following" ? followingItems : MOCK_FEED_FOR_YOU;

  return (
    <>
      <HomeHeader tab={tab} onTabChange={setTab} />
      <main className="page-content pt-2">
        <motion.div
          key={tab}
          initial={{ opacity: 0, x: 10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.25, ease: EASE.out }}
        >
          {sharedPosts.error ? (
            <p className="px-5 py-4 text-sm leading-6 text-soft dark:text-white/70">{sharedPosts.error}</p>
          ) : null}
          {sharedPosts.loading ? (
            <p className="px-5 py-4 text-sm text-soft dark:text-white/55">投稿を読み込み中…</p>
          ) : null}
          <FeedList items={activeItems} onEndQuest={startEndFlow} />
          {sharedCards.map((row) =>
            "item" in row ? (
              <FeedCard key={row.key} item={row.item} />
            ) : (
              <TextPostCard
                key={row.key}
                post={row.post}
                avatarUrl={
                  publicAvatars[row.post.authorId] ??
                  (user?.id && row.post.authorId === user.id
                    ? profile.avatarPublicUrl ?? profile.avatarDataUrl
                    : null)
                }
              />
            ),
          )}
          <FeedList items={items} />
        </motion.div>
      </main>
    </>
  );
}
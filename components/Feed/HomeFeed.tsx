"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { FeedCard } from "@/components/Cards/FeedCard";
import { FeedList } from "@/components/Feed/FeedList";
import { TextPostCard } from "@/components/Feed/TextPostCard";
import { HomeHeader } from "@/components/Header/HomeHeader";
import { EASE } from "@/constants/animation";
import { useAuth } from "@/context/AuthContext";
import { useRegisterGate } from "@/context/RegisterGateContext";
import { useCreateQuest } from "@/context/CreateQuestContext";
import { useQuestContext } from "@/context/QuestContext";
import { useAuthorAvatars } from "@/hooks/useAuthorAvatars";
import { useAuthorPrivacy } from "@/hooks/useAuthorPrivacy";
import { useConfirmOpenedNotification } from "@/hooks/useConfirmOpenedNotification";
import { useFeedPosts } from "@/hooks/useFeedPosts";
import { useFollowingEntries } from "@/hooks/useFollowingEntries";
import { useFollowingIds } from "@/hooks/useFollowingIds";
import { useUserProfile } from "@/hooks/useUserProfile";
import { auth, db } from "@/lib/firebase/firebase";
import { loadUserDisplayNames } from "@/lib/follows";
import { canViewAuthorPosts, saveUserPrivacy } from "@/lib/privacy";
import {
  avatarUrlBelongsToUser,
  loadUserAvatar,
  loadUserCover,
  publishProfileAvatar,
  resolveOwnAvatarUrl,
  saveUserAvatar,
  saveUserCover,
} from "@/lib/publicAvatar";
import { loadPostedClipUrls } from "@/lib/clipStorage";
import { loadPostedMomentUrls, momentPhotosFromUrls } from "@/lib/momentStorage";
import { questToFeedItem } from "@/lib/questToFeedItem";
import { MAX_MOMENT_CARDS } from "@/types/capture";
import { attachQuestFeedMedia, isQuestFeedPost, type TextPost } from "@/lib/textPost";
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
      momentPhotos: momentPhotosFromUrls(
        post.momentPhotoUrls.length > 0
          ? post.momentPhotoUrls
          : loadPostedMomentUrls(post.startPhotoUrl),
        post.id,
        post.momentCapturedAtMs,
      ),
      startVideoUrl: post.startVideoUrl,
      endVideoUrl: post.endVideoUrl,
      startTimestamp,
      endTimestamp: createdAt,
      durationMs: post.durationMs,
    },
    reactions: [],
    createdAt,
  };
}

function isOwnPost(post: TextPost, currentUserId: string | null): boolean {
  return currentUserId !== null && post.authorId === currentUserId;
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
      (isOwnPost(post, currentUserId) ? ownAvatarUrl : null);
    const item = questFeedItem(post, avatarUrl);
    if (item) return [{ key: post.id, item }];
    return [{ key: post.id, post }];
  });
}

/** Home Feed画面全体(タブ状態 + 公開投稿 + 自分の公開クエストの出し分け) */
export function HomeFeed() {
  const [tab, setTab] = useState<FeedTab>("following");
  const { quests } = useQuestContext();
  const { user } = useAuth();
  const { profile, hydrated, update } = useUserProfile();
  const { requireRegister } = useRegisterGate();
  const { startEndFlow, startMomentFlow, momentPhotos } = useCreateQuest();
  const sharedPosts = useFeedPosts();
  const [avatarEpoch, setAvatarEpoch] = useState(0);
  useConfirmOpenedNotification(true, { kind: "home", targetId: "home" });

  const authorIds = useMemo(
    () => sharedPosts.posts.map((post) => post.authorId),
    [sharedPosts.posts],
  );
  const publicAvatars = useAuthorAvatars(authorIds, avatarEpoch);
  const authorPrivacy = useAuthorPrivacy(authorIds);
  const followingIds = useFollowingIds();
  const followingEntries = useFollowingEntries();
  const followingRailIds = useMemo(
    () => followingEntries.map((entry) => entry.id).filter((id) => id !== user?.id),
    [followingEntries, user?.id],
  );
  const followingAvatars = useAuthorAvatars(followingRailIds);
  const knownFollowNames = useMemo(() => {
    const names: Record<string, string> = {};
    for (const post of sharedPosts.posts) {
      if (post.authorId && post.authorName.trim() && !names[post.authorId]) {
        names[post.authorId] = post.authorName.trim();
      }
    }
    return names;
  }, [sharedPosts.posts]);
  const [followNames, setFollowNames] = useState<Record<string, string>>(knownFollowNames);
  const missingFollowNameIds = useMemo(
    () => followingRailIds.filter((id) => !knownFollowNames[id]),
    [followingRailIds, knownFollowNames],
  );

  useEffect(() => {
    if (missingFollowNameIds.length === 0) {
      setFollowNames(knownFollowNames);
      return;
    }
    let cancelled = false;
    void loadUserDisplayNames(db, missingFollowNameIds, knownFollowNames)
      .then((next) => {
        if (!cancelled) setFollowNames(next);
      })
      .catch(() => {
        if (!cancelled) setFollowNames(knownFollowNames);
      });
    return () => {
      cancelled = true;
    };
  }, [missingFollowNameIds, knownFollowNames]);

  const visiblePosts = useMemo(
    () =>
      sharedPosts.posts.filter((post) => {
        if (user?.id && post.authorId === user.id) return true;
        if (!(post.authorId in authorPrivacy)) return false;
        return canViewAuthorPosts(
          user?.id ?? null,
          post.authorId,
          authorPrivacy[post.authorId] === true,
          followingIds,
        );
      }),
    [sharedPosts.posts, user?.id, authorPrivacy, followingIds],
  );
  const sharedCards = useMemo(
    () =>
      sharedRows(
        visiblePosts,
        user?.id ?? null,
        resolveOwnAvatarUrl(profile),
        publicAvatars,
      ),
    [visiblePosts, user?.id, profile.avatarPublicUrl, profile.avatarDataUrl, publicAvatars],
  );

  useEffect(() => {
    if (!hydrated || !user) return;
    const localDataUrl = profile.avatarDataUrl?.startsWith("data:") ? profile.avatarDataUrl : null;
    const localPublicUrl =
      profile.avatarPublicUrl && avatarUrlBelongsToUser(profile.avatarPublicUrl, user.id)
        ? profile.avatarPublicUrl
        : null;
    if (!localDataUrl && !localPublicUrl) return;
    const currentUser = auth.currentUser;
    if (!currentUser) return;
    let cancelled = false;
    void loadUserAvatar(db, user.id)
      .then(async (existing) => {
        if (existing && avatarUrlBelongsToUser(existing, user.id)) {
          if (!cancelled && profile.avatarPublicUrl !== existing) {
            update({ avatarPublicUrl: existing });
          }
          return;
        }
        const avatarUrl = localDataUrl
          ? await publishProfileAvatar(localDataUrl, await currentUser.getIdToken())
          : localPublicUrl;
        if (!avatarUrl) return;
        await saveUserAvatar(db, user.id, avatarUrl);
        if (!cancelled) {
          update({ avatarPublicUrl: avatarUrl });
          setAvatarEpoch((value) => value + 1);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [hydrated, user, profile.avatarDataUrl, profile.avatarPublicUrl, update]);

  useEffect(() => {
    if (!hydrated || !user) return;
    const localDataUrl = profile.coverDataUrl?.startsWith("data:") ? profile.coverDataUrl : null;
    const localPublicUrl =
      profile.coverPublicUrl && avatarUrlBelongsToUser(profile.coverPublicUrl, user.id)
        ? profile.coverPublicUrl
        : null;
    if (!localDataUrl && !localPublicUrl) return;
    const currentUser = auth.currentUser;
    if (!currentUser) return;
    let cancelled = false;
    void loadUserCover(db, user.id)
      .then(async (existing) => {
        if (existing && avatarUrlBelongsToUser(existing, user.id)) {
          if (!cancelled && profile.coverPublicUrl !== existing) {
            update({ coverPublicUrl: existing });
          }
          return;
        }
        const coverUrl = localDataUrl
          ? await publishProfileAvatar(localDataUrl, await currentUser.getIdToken())
          : localPublicUrl;
        if (!coverUrl) return;
        await saveUserCover(db, user.id, coverUrl);
        if (!cancelled) update({ coverPublicUrl: coverUrl });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [hydrated, user, profile.coverDataUrl, profile.coverPublicUrl, update]);

  useEffect(() => {
    if (!hydrated || !user) return;
    void saveUserPrivacy(db, user.id, profile.isPrivate).catch(() => undefined);
  }, [hydrated, user, profile.isPrivate]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const ownPosts = sharedPosts.posts.filter(
      (post) => post.authorId === user.id && isQuestFeedPost(post),
    );
    void (async () => {
      for (const post of ownPosts) {
        if (cancelled) return;
        const startPhotoUrl = post.startPhotoUrl;
        if (!startPhotoUrl) continue;
        const localMoments =
          post.momentPhotoUrls.length > 0 ? [] : loadPostedMomentUrls(startPhotoUrl);
        const localClips = loadPostedClipUrls(startPhotoUrl);
        const startVideoUrl = post.startVideoUrl ? null : localClips.start;
        const endVideoUrl = post.endVideoUrl ? null : localClips.end;
        if (localMoments.length === 0 && !startVideoUrl && !endVideoUrl) continue;
        try {
          await attachQuestFeedMedia(db, post.id, {
            momentPhotoUrls: localMoments,
            startVideoUrl,
            endVideoUrl,
          });
        } catch {
          return;
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sharedPosts.posts, user]);
  const activeItems = useMemo(
    () =>
      quests
        .filter((quest) => quest.status === "active")
        .map((quest) =>
          questToFeedItem({
            ...quest,
            momentPhotos,
          }),
        ),
    [momentPhotos, quests],
  );
  return (
    <>
      <HomeHeader
        tab={tab}
        onTabChange={setTab}
        followingUserIds={followingRailIds}
        followingNames={followNames}
        followingAvatars={followingAvatars}
      />
      <div className="flex flex-1">
        <main className="page-content min-w-0 flex-1 pt-2">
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
            <FeedList
              items={activeItems}
              onEndQuest={(questId, questName) => {
                if (!requireRegister()) return;
                startEndFlow(questId, questName);
              }}
              onAddMoment={(questId, questName) => {
                if (!requireRegister()) return;
                startMomentFlow(questId, questName);
              }}
              canAddMoment={momentPhotos.length < MAX_MOMENT_CARDS}
            />
            {sharedCards.map((row) =>
              "item" in row ? (
                <FeedCard key={row.key} item={row.item} />
              ) : (
                <TextPostCard
                  key={row.key}
                  post={row.post}
                  avatarUrl={
                    publicAvatars[row.post.authorId] ??
                    (isOwnPost(row.post, user?.id ?? null)
                      ? resolveOwnAvatarUrl(profile)
                      : null)
                  }
                />
              ),
            )}
          </motion.div>
        </main>
      </div>
    </>
  );
}

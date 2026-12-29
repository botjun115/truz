"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { ShareButton } from "@/components/Share/ShareButton";
import { PostMoreMenu } from "@/components/Feed/PostMoreMenu";
import { postSharePayload } from "@/lib/share";
import { FeedCard } from "@/components/Cards/FeedCard";
import { TextPostCard } from "@/components/Feed/TextPostCard";
import { NavigationBar } from "@/components/Navigation/NavigationBar";
import { ROUTES } from "@/constants/routes";
import { useAuth } from "@/context/AuthContext";
import { useAuthorAvatars } from "@/hooks/useAuthorAvatars";
import { useFeedPosts } from "@/hooks/useFeedPosts";
import { useFollowingIds } from "@/hooks/useFollowingIds";
import { useConfirmOpenedNotification } from "@/hooks/useConfirmOpenedNotification";
import { useUserProfile } from "@/hooks/useUserProfile";
import { db } from "@/lib/firebase/firebase";
import { canViewAuthorPosts, loadUserPrivacy } from "@/lib/privacy";
import { resolveOwnAvatarUrl } from "@/lib/publicAvatar";
import { loadPostedMomentUrls, momentPhotosFromUrls } from "@/lib/momentStorage";
import { isQuestFeedPost, type TextPost } from "@/lib/textPost";
import type { FeedItem } from "@/types/feed";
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

export function PostScreen({ postId }: { postId: string }) {
  const router = useRouter();
  const { user } = useAuth();
  const { profile } = useUserProfile();
  const { posts, loading, error } = useFeedPosts();
  const followingIds = useFollowingIds();
  const post = useMemo(
    () => posts.find((item) => item.id === postId) ?? null,
    [posts, postId],
  );
  const authorIds = useMemo(() => (post ? [post.authorId] : []), [post]);
  const publicAvatars = useAuthorAvatars(authorIds);
  const [authorIsPrivate, setAuthorIsPrivate] = useState(false);
  const [privacyLoaded, setPrivacyLoaded] = useState(false);

  useEffect(() => {
    if (!post) {
      setPrivacyLoaded(!loading);
      return;
    }
    if (user?.id && post.authorId === user.id) {
      setAuthorIsPrivate(profile.isPrivate);
      setPrivacyLoaded(true);
      return;
    }
    let cancelled = false;
    setPrivacyLoaded(false);
    void loadUserPrivacy(db, post.authorId)
      .then((next) => {
        if (!cancelled) {
          setAuthorIsPrivate(next);
          setPrivacyLoaded(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAuthorIsPrivate(false);
          setPrivacyLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [post, loading, user?.id, profile.isPrivate]);

  const canView =
    post !== null &&
    privacyLoaded &&
    canViewAuthorPosts(user?.id ?? null, post.authorId, authorIsPrivate, followingIds);
  const avatarUrl = post
    ? publicAvatars[post.authorId] ??
      (user?.id === post.authorId ? resolveOwnAvatarUrl(profile) : null)
    : null;
  const feedItem = post && canView ? questFeedItem(post, avatarUrl) : null;
  const postDisplayed =
    !loading && !error && post !== null && privacyLoaded && canView;
  useConfirmOpenedNotification(
    postDisplayed,
    postDisplayed ? { kind: "post", targetId: postId } : null,
  );

  return (
    <div className="page-shell">
      <header className="flex items-center gap-2 px-4 pt-4">
        <button
          type="button"
          onClick={() => {
            if (post?.authorId) {
              router.push(
                user?.id === post.authorId ? ROUTES.profile : ROUTES.userProfile(post.authorId),
              );
              return;
            }
            router.back();
          }}
          aria-label="戻る"
          className="-ml-1 p-2 text-ink"
        >
          <ChevronLeft size={22} />
        </button>
        <h1 className="font-display text-lg font-semibold text-ink">投稿</h1>
        {post && canView ? (
          <div className="ml-auto flex items-center">
            <ShareButton
              payload={postSharePayload({
                postId: post.id,
                authorName: post.authorName,
                text: post.text,
              })}
              size={20}
              className="p-2 text-ink"
            />
            <PostMoreMenu
              postId={post.id}
              authorId={post.authorId}
              size={20}
              className="p-2 text-ink"
              onDeleted={() => router.push(ROUTES.profile)}
            />
          </div>
        ) : null}
      </header>
      <main className="flex-1 pb-24">
        {error ? (
          <p className="px-5 py-10 text-center text-sm text-soft">{error}</p>
        ) : null}
        {loading || (post !== null && !privacyLoaded) ? (
          <p className="px-5 py-10 text-center text-sm text-soft">投稿を読み込み中…</p>
        ) : null}
        {!loading && !error && !post ? (
          <p className="px-5 py-10 text-center text-sm text-soft">投稿が見つかりません。</p>
        ) : null}
        {!loading && post && privacyLoaded && !canView ? (
          <p className="px-5 py-10 text-center text-sm text-soft">
            このアカウントは非公開です。投稿を見るにはフォローしてください。
          </p>
        ) : null}
        {feedItem ? <FeedCard item={feedItem} photoLayout="grid" /> : null}
        {post && canView && !feedItem ? (
          <TextPostCard post={post} avatarUrl={avatarUrl} />
        ) : null}
      </main>
      <NavigationBar />
    </div>
  );
}

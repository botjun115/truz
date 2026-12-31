"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Heart, MessageCircle } from "lucide-react";
import { ShareButton } from "@/components/Share/ShareButton";
import { PostMoreMenu } from "@/components/Feed/PostMoreMenu";
import { postSharePayload } from "@/lib/share";
import { FeedCardStack } from "@/components/Feed/FeedCardStack";
import { PhotoLightbox, VideoLightbox, ZoomablePhoto } from "@/components/Media/PhotoLightbox";
import { loadPostedClipObjectUrls, loadPostedClipUrls } from "@/lib/clipStorage";
import { ROUTES } from "@/constants/routes";
import { useAuth } from "@/context/AuthContext";
import { useRegisterGate } from "@/context/RegisterGateContext";
import { usePostComments } from "@/hooks/usePostComments";
import { db } from "@/lib/firebase/firebase";
import { likePost, loadPostLiked, unlikePost } from "@/lib/likes";
import { buildCaptureSlots, captureSlotLabel, momentSlot } from "@/types/capture";
import type { FeedItem } from "@/types/feed";
import { formatDuration, formatTime, formatTimeAgo, photoDateOrFallback } from "@/utils/time";

export interface FeedCardProps {
  item: FeedItem;
  index?: number;
  footer?: React.ReactNode;
  photoLayout?: "stack" | "grid";
}

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord {
  if (typeof value === "object" && value !== null) {
    return value as UnknownRecord;
  }

  return {};
}

function getString(
  source: UnknownRecord,
  keys: string[],
  fallback = "",
): string {
  for (const key of keys) {
    const value = source[key];

    if (typeof value === "string" && value.trim()) {
      return value;
    }
  }

  return fallback;
}

function getNumber(
  source: UnknownRecord,
  keys: string[],
  fallback = 0,
): number {
  for (const key of keys) {
    const value = source[key];

    if (typeof value === "number" && Number.isFinite(value)) {
      return value;
    }
  }

  return fallback;
}

function getVideoUri(source: UnknownRecord, keys: string[]): string | null {
  for (const key of keys) {
    const value = source[key];

    if (typeof value === "string" && value) {
      return value;
    }

    const nested = asRecord(value);
    const nestedUri = getString(nested, [
      "uri",
      "url",
      "src",
      "videoUrl",
      "videoUri",
    ]);

    if (nestedUri) {
      return nestedUri;
    }
  }

  return null;
}

function getInitial(name: string): string {
  const trimmed = name.trim();

  if (!trimmed) {
    return "U";
  }

  return trimmed.charAt(0).toUpperCase();
}
function isVideoUri(uri: string): boolean {
  return /\.(mp4|webm|mov)(?:$|\?)/i.test(uri);
}

function FeedPhoto({
  uri,
  label,
}: {
  uri: string;
  label: "開始" | "終了";
}) {
  return (
    <ZoomablePhoto
      src={uri}
      alt={label}
      className="absolute inset-0 h-full w-full object-cover object-center"
    />
  );
}

function InlineClip({ src, poster }: { src: string; poster?: string | null }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const tryPlay = () => {
      video.muted = true;
      void video.play().catch(() => undefined);
    };
    video.addEventListener("loadeddata", tryPlay);
    tryPlay();
    return () => {
      video.removeEventListener("loadeddata", tryPlay);
    };
  }, [src]);

  return (
    <video
      ref={videoRef}
      key={src}
      src={src}
      poster={poster ?? undefined}
      muted
      loop
      autoPlay
      playsInline
      preload="auto"
      className="pointer-events-none h-full w-full bg-black object-contain"
    />
  );
}

function VideoPanel({
  uri,
  videoUri,
  label,
  elapsed,
  date,
  onPress,
}: {
  uri: string | null;
  videoUri?: string | null;
  label: "開始" | "終了";
  elapsed: string;
  date: string;
  onPress?: () => void;
}) {
  const playableSrc = videoUri || (uri && isVideoUri(uri) ? uri : null);
  const media = playableSrc ? (
    <InlineClip src={playableSrc} poster={uri} />
  ) : uri ? (
    <FeedPhoto uri={uri} label={label} />
  ) : (
    <div className="flex h-full w-full items-center justify-center">
      <span className="text-5xl text-white/15">▶</span>
    </div>
  );

  const canExpandVideo = Boolean(onPress && playableSrc);

  return (
    <div className="relative aspect-[9/16] min-w-0 overflow-hidden rounded-[24px] border border-white/10 bg-[#1b1b1b]">
      {media}
      {canExpandVideo ? (
        <button
          type="button"
          aria-label={`${label}の動画を拡大`}
          onClick={onPress}
          className="absolute inset-0"
        />
      ) : null}

      <div className="pointer-events-none absolute bottom-3 left-3 flex flex-col rounded-2xl bg-black/75 px-3 py-1 font-mono text-[12px] font-bold tracking-[0.08em] text-white">
        <span>{label} ・ {elapsed}</span>
        {date ? <span>{date}</span> : null}
      </div>
    </div>
  );
}

export function FeedCard({
  item,
  footer,
  photoLayout = "stack",
}: FeedCardProps) {
  const data = useMemo(
    () => asRecord(item),
    [item],
  );

  const user = asRecord(
    data.user ??
      data.author ??
      data.profile,
  );

  const quest = item.quest;
  const durationMs = quest?.durationMs ?? null;
  const userName =
    item.author?.displayName ||
    getString(data, [
      "userName",
      "username",
      "displayName",
      "authorName",
      "name",
    ]) ||
    getString(user, [
      "name",
      "userName",
      "username",
      "displayName",
    ]) ||
    "あなた";

  const avatarUri =
    item.author?.avatarUrl ||
    getString(data, [
      "avatarUri",
      "avatarUrl",
      "profileImage",
      "profileImageUrl",
    ]) ||
    getString(user, [
      "avatarDataUrl",
      "avatarUri",
      "avatarUrl",
      "photoURL",
    ]);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [avatarUri]);

  const postedAt =
    typeof item.createdAt === "number"
      ? formatTimeAgo(item.createdAt)
      : getString(
          data,
          [
            "timeAgo",
            "postedAtLabel",
            "createdAtLabel",
            "relativeTime",
          ],
          "たった今",
        );

  const durationLabel = quest
    ? durationMs !== null
      ? formatDuration(durationMs)
      : ""
    : getString(
        data,
        [
          "durationLabel",
          "elapsedLabel",
          "timeLabel",
          "questDuration",
        ],
        "0秒",
      );

  const questName =
    quest?.questName ||
    getString(
      data,
      [
        "questName",
        "title",
        "caption",
        "text",
        "name",
      ],
      "無題のクエスト",
    );

  const momentPhotos = quest?.momentPhotos ?? [];

  const startVideoUri =
    quest?.startPhoto?.uri ||
    getVideoUri(data, [
      "startVideo",
      "startVideoAsset",
      "startVideoUri",
      "startUri",
      "beforeVideo",
      "before",
    ]);

  const endVideoUri =
    quest?.endPhoto?.uri ||
    getVideoUri(data, [
      "endVideo",
      "endVideoAsset",
      "endVideoUri",
      "endUri",
      "afterVideo",
      "after",
    ]);
  const startElapsed = "00:00";
  const endElapsed = formatTime(durationMs ?? 0);
  const startFallbackAt = quest?.startTimestamp ?? quest?.startPhoto?.createdAt ?? 0;
  const endFallbackAt = quest?.endTimestamp ?? item.createdAt;
  const startDate = photoDateOrFallback(quest?.startPhoto?.createdAt ?? 0, startFallbackAt);
  const endDate = photoDateOrFallback(quest?.endPhoto?.createdAt ?? 0, endFallbackAt);

 

  const initialCommentCount = getNumber(
    data,
    [
      "comments",
      "commentCount",
      "totalComments",
    ],
    0,
  );

  const router = useRouter();
  const { user: currentUser } = useAuth();
  const { requireRegister } = useRegisterGate();
  const openAuthorProfile = () => {
    const authorId = item.author?.id;
    if (!authorId) return;
    router.push(
      currentUser?.id === authorId ? ROUTES.profile : ROUTES.userProfile(authorId),
    );
  };
  const openPost = () => {
    router.push(ROUTES.post(item.id));
  };
  const [liked, setLiked] = useState(false);
  const [likeBusy, setLikeBusy] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null);
  const [clipPlayer, setClipPlayer] = useState<{
    src: string;
    poster: string;
    alt: string;
  } | null>(null);
  const [localClipUris, setLocalClipUris] = useState<{
    start: string | null;
    end: string | null;
  }>({ start: null, end: null });
  const startPhotoUrl = quest?.startPhoto?.uri ?? null;
  const remoteClipUrls = startPhotoUrl
    ? loadPostedClipUrls(startPhotoUrl)
    : { start: null, end: null };
  const clipUris = {
    start: quest?.startVideoUrl || remoteClipUrls.start || localClipUris.start,
    end: quest?.endVideoUrl || remoteClipUrls.end || localClipUris.end,
  };

  useEffect(() => {
    if (!startPhotoUrl) return;

    const remote = loadPostedClipUrls(startPhotoUrl);
    const startKnown = quest?.startVideoUrl || remote.start;
    const endKnown = quest?.endVideoUrl || remote.end;
    if (startKnown && endKnown) return;

    let cancelled = false;
    let objectUrls = { start: null as string | null, end: null as string | null };

    void loadPostedClipObjectUrls(startPhotoUrl).then((urls) => {
      if (cancelled) {
        if (urls.start) URL.revokeObjectURL(urls.start);
        if (urls.end) URL.revokeObjectURL(urls.end);
        return;
      }
      objectUrls = urls;
      setLocalClipUris(urls);
    });

    return () => {
      cancelled = true;
      if (objectUrls.start) URL.revokeObjectURL(objectUrls.start);
      if (objectUrls.end) URL.revokeObjectURL(objectUrls.end);
    };
  }, [quest?.endVideoUrl, quest?.startVideoUrl, startPhotoUrl]);
  const slots = useMemo(
    () => buildCaptureSlots(momentPhotos.length),
    [momentPhotos.length],
  );
  const previews = useMemo(() => {
    const next: Record<string, { photoUri: string | null; videoUri?: string | null; date?: string }> = {
      start: { photoUri: startVideoUri, videoUri: clipUris.start, date: startDate },
      end: { photoUri: endVideoUri, videoUri: clipUris.end, date: endDate },
    };
    momentPhotos.forEach((moment, index) => {
      next[momentSlot(index + 1)] = {
        photoUri: moment.uri,
        date: photoDateOrFallback(moment.createdAt, startFallbackAt),
      };
    });
    return next;
  }, [clipUris.end, clipUris.start, endDate, endVideoUri, momentPhotos, startDate, startFallbackAt, startVideoUri]);
  const {
    comments,
    loading: commentsLoading,
    error: commentsError,
    submitting: commentSubmitting,
    submit: submitPostComment,
  } = usePostComments(item.id);

  useEffect(() => {
    setCurrentIndex(0);
    setLightbox(null);
  }, [item.id]);

  useEffect(() => {
    let cancelled = false;
    if (!currentUser?.id) {
      setLiked(false);
      return;
    }
    void loadPostLiked(db, item.id, currentUser.id)
      .then((next) => {
        if (!cancelled) setLiked(next);
      })
      .catch(() => {
        if (!cancelled) setLiked(false);
      });
    return () => {
      cancelled = true;
    };
  }, [item.id, currentUser?.id]);

  const displayedCommentCount =
    initialCommentCount + comments.length;
  const toggleLike = async () => {
    if (!requireRegister()) return;
    if (!currentUser?.id || likeBusy) return;
    const next = !liked;
    setLiked(next);
    setLikeBusy(true);
    try {
      if (next) {
        await likePost({
          db,
          postId: item.id,
          userId: currentUser.id,
          authorId: item.author?.id ?? "",
        });
      } else {
        await unlikePost(db, item.id, currentUser.id);
      }
    } catch (error) {
      console.error("[TRUZ] Failed to save like:", error);
      setLiked(!next);
    } finally {
      setLikeBusy(false);
    }
  };

  const submitComment = async () => {
    if (!requireRegister()) return;
    const trimmed = commentText.trim();

    if (!trimmed || commentSubmitting) {
      return;
    }

    try {
      await submitPostComment(trimmed);
      setCommentText("");
      setCommentsOpen(true);
    } catch {
      setCommentsOpen(true);
    }
  };

  return (
    <article className="border-b border-line px-5 pb-7 pt-6 dark:border-white/10">
      <header className="mb-5 flex items-center gap-3">
        <button
          type="button"
          aria-label={`${userName}のプロフィール`}
          onClick={openAuthorProfile}
          className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-2 text-lg font-bold text-ink dark:bg-[#202020] dark:text-white"
        >
          {avatarUri && !avatarFailed ? (
            <img
              src={avatarUri}
              alt={`${userName}のプロフィール`}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
              onError={() => setAvatarFailed(true)}
            />
          ) : (
            getInitial(userName)
          )}
        </button>

        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={openAuthorProfile}
            className="block max-w-full truncate text-left text-[17px] font-bold text-ink dark:text-white"
          >
            {userName}
          </button>

          <p className="text-[14px] text-soft dark:text-white/55">
            {postedAt}
          </p>
        </div>

        <p className="shrink-0 font-mono text-[14px] font-semibold text-soft dark:text-white/60">
          {durationLabel}
        </p>
      </header>

      {photoLayout === "grid" ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <VideoPanel
              uri={startVideoUri}
              videoUri={clipUris.start}
              label="開始"
              elapsed={startElapsed}
              date={startDate}
              onPress={() => {
                if (!clipUris.start) return;
                setClipPlayer({
                  src: clipUris.start,
                  poster: startPhotoUrl ?? "",
                  alt: "開始",
                });
              }}
            />

            <VideoPanel
              uri={endVideoUri}
              videoUri={clipUris.end}
              label="終了"
              elapsed={endElapsed}
              date={endDate}
              onPress={() => {
                if (!clipUris.end) return;
                setClipPlayer({
                  src: clipUris.end,
                  poster: quest?.endPhoto?.uri ?? "",
                  alt: "終了",
                });
              }}
            />
          </div>

          {momentPhotos.length > 0 ? (
            <div className="mt-3 grid grid-cols-3 gap-2">
              {momentPhotos.map((moment, index) => (
                <div
                  key={moment.id}
                  className="relative aspect-[9/16] min-w-0 overflow-hidden rounded-[18px] border border-white/10 bg-[#1b1b1b]"
                >
                  <ZoomablePhoto
                    src={moment.uri}
                    alt={`途中 ${String(index + 1).padStart(2, "0")}`}
                    className="absolute inset-0 h-full w-full object-cover object-center"
                  />
                  <div className="pointer-events-none absolute bottom-2 left-2 flex flex-col rounded-2xl bg-black/75 px-2 py-0.5 font-mono text-[10px] font-bold tracking-[0.08em] text-white">
                    <span>途中 {String(index + 1).padStart(2, "0")}</span>
                    <span>{photoDateOrFallback(moment.createdAt, startFallbackAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </>
      ) : (
        <>
          <FeedCardStack
            slots={slots}
            currentIndex={Math.min(currentIndex, slots.length - 1)}
            previews={previews}
            startElapsed={startElapsed}
            endElapsed={endElapsed}
            onSwipeLeft={() => {
              setCurrentIndex((index) => (index + 1) % slots.length);
            }}
            onPhotoPress={(slot, photoUri) => {
              const clipUri =
                slot === "start" ? clipUris.start : slot === "end" ? clipUris.end : null;
              if (clipUri) {
                setClipPlayer({
                  src: clipUri,
                  poster: photoUri,
                  alt: captureSlotLabel(slot),
                });
                return;
              }
              setLightbox({ src: photoUri, alt: captureSlotLabel(slot) });
            }}
          />
        </>
      )}

      {lightbox ? (
        <PhotoLightbox
          src={lightbox.src}
          alt={lightbox.alt}
          onClose={() => setLightbox(null)}
        />
      ) : null}

      {clipPlayer ? (
        <VideoLightbox
          src={clipPlayer.src}
          poster={clipPlayer.poster}
          alt={clipPlayer.alt}
          onClose={() => setClipPlayer(null)}
        />
      ) : null}

      <div className="mt-4 flex items-center gap-6">
        <button
          type="button"
          onClick={() => void toggleLike()}
          disabled={likeBusy}
          aria-label={liked ? "いいねを取り消す" : "いいね"}
          className="flex items-center gap-2 text-ink dark:text-white"
        >
          <Heart
            size={31}
            strokeWidth={2}
            className={
              liked
                ? "fill-[#ff2d7a] text-[#ff2d7a]"
                : "text-ink/75 dark:text-white/75"
            }
          />

        </button>

        <button
          type="button"
          onClick={() =>
            setCommentsOpen((current) => !current)
          }
          aria-label="コメントを開く"
          className="flex items-center gap-2 text-ink dark:text-white"
        >
          <MessageCircle
            size={31}
            strokeWidth={2}
            className="text-ink/75 dark:text-white/75"
          />

          <span className="text-[17px] font-semibold">
            {displayedCommentCount}
          </span>
        </button>

        <ShareButton
          payload={postSharePayload({
            postId: item.id,
            authorName: userName,
            text: questName,
          })}
          size={28}
          className="text-ink/75 dark:text-white/75"
        />

        {item.author?.id ? (
          <PostMoreMenu
            postId={item.id}
            authorId={item.author.id}
            size={28}
            className="text-ink/75 dark:text-white/75"
          />
        ) : null}
      </div>

      <p className="mt-4 text-[17px] leading-6">
        <button
          type="button"
          onClick={openAuthorProfile}
          className="mr-2 font-bold text-ink dark:text-white"
        >
          {userName}
        </button>

        <button
          type="button"
          onClick={openPost}
          className="text-left text-ink/80 dark:text-white/65"
        >
          {durationLabel ? `${durationLabel} ${questName}` : questName}
        </button>
      </p>

      {commentsOpen && (
        <section className="mt-5 border-t border-line pt-4 dark:border-white/10">
          {commentsLoading && comments.length === 0 ? (
            <p className="mb-4 text-[15px] text-soft dark:text-white/55">読み込み中…</p>
          ) : null}

          {commentsError ? (
            <p className="mb-4 text-[15px] text-soft dark:text-white/55">{commentsError}</p>
          ) : null}

          {comments.length > 0 && (
            <div className="mb-4 space-y-3">
              {comments.map((comment) => (
                <div
                  key={comment.id}
                  className="text-[15px] leading-5"
                >
                  <span className="mr-2 font-bold text-ink dark:text-white">
                    {comment.author}
                  </span>

                  <span className="text-ink/80 dark:text-white/70">
                    {comment.text}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center gap-3">
            <input
              type="text"
              value={commentText}
              onChange={(event) =>
                setCommentText(event.target.value)
              }
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  submitComment();
                }
              }}
              placeholder={`${userName}としてコメント`}
              className="min-w-0 flex-1 rounded-full border border-line bg-surface-2 px-5 py-3 text-[15px] text-ink outline-none placeholder:text-faint focus:border-ink/20 dark:border-white/5 dark:bg-[#202020] dark:text-white dark:placeholder:text-white/35 dark:focus:border-white/20"
            />

            <button
              type="button"
              disabled={!commentText.trim() || commentSubmitting}
              onClick={submitComment}
              className="rounded-full bg-ink px-5 py-3 text-[15px] font-bold text-bg disabled:cursor-not-allowed disabled:opacity-35 dark:bg-white dark:text-black"
            >
              投稿
            </button>
          </div>
        </section>
      )}

      {footer ? (
        <div className="mt-4">
          {footer}
        </div>
      ) : null}
    </article>
  );
}

export default FeedCard;
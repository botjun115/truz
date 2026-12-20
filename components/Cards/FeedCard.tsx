"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Heart, MessageCircle } from "lucide-react";
import { ROUTES } from "@/constants/routes";
import { useAuth } from "@/context/AuthContext";
import { usePostComments } from "@/hooks/usePostComments";
import type { FeedItem } from "@/types/feed";
import { filledObjectFit } from "@/utils/mediaFit";
import { formatDuration, formatTime, formatTimeAgo } from "@/utils/time";

export interface FeedCardProps {
  item: FeedItem;
  index?: number;
  footer?: React.ReactNode;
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
const STORAGE_KEY = "truz-feed-interactions-v1";

function loadLiked(postId: string): boolean {
  try {
    const saved = localStorage.getItem(`${STORAGE_KEY}:${postId}`);

    if (!saved) return false;

    const parsed: unknown = JSON.parse(saved);

    if (typeof parsed !== "object" || parsed === null) return false;

    return (parsed as Record<string, unknown>).liked === true;
  } catch {
    return false;
  }
}

function isVideoUri(uri: string): boolean {
  return /\.(mp4|webm|mov)(?:$|\?)/i.test(uri);
}

function FeedPhoto({
  uri,
  label,
  fit,
  onFit,
}: {
  uri: string;
  label: "START" | "END";
  fit: "cover" | "contain";
  onFit: (fit: "cover" | "contain") => void;
}) {
  const imageRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const image = imageRef.current;
    if (image?.complete) {
      onFit(filledObjectFit(image.naturalWidth, image.naturalHeight));
    }
  }, [uri, onFit]);

  return (
    <img
      ref={imageRef}
      src={uri}
      alt={label}
      className={`h-full w-full bg-black ${
        fit === "cover" ? "object-cover" : "object-contain"
      }`}
      onLoad={(event) => {
        const image = event.currentTarget;
        onFit(filledObjectFit(image.naturalWidth, image.naturalHeight));
      }}
    />
  );
}

function VideoPanel({
  uri,
  label,
  elapsed,
}: {
  uri: string | null;
  label: "START" | "END";
  elapsed: string;
}) {
  const [photoFit, setPhotoFit] = useState<"cover" | "contain">("cover");

  return (
    <div className="relative aspect-[9/16] min-w-0 overflow-hidden rounded-[24px] border border-white/10 bg-[#1b1b1b]">
      {uri && isVideoUri(uri) ? (
        <video
          key={uri}
          src={uri}
          controls
          playsInline
          preload="auto"
          className="h-full w-full bg-black object-contain"
        />
      ) : uri ? (
        <FeedPhoto uri={uri} label={label} fit={photoFit} onFit={setPhotoFit} />
      ) : (
        <div className="flex h-full w-full items-center justify-center">
          <span className="text-5xl text-white/15">▶</span>
        </div>
      )}

      <div className="absolute bottom-3 left-3 rounded-full bg-black/75 px-3 py-1 font-mono text-[12px] font-bold tracking-[0.08em] text-white">
        {label} ・ {elapsed}
      </div>
    </div>
  );
}
export function FeedCard({
  item,
  footer,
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
    "You";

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
          "now",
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
        "0 sec",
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
      "Untitled Quest",
    );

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
  const [liked, setLiked] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [hydratedFor, setHydratedFor] = useState<string | null>(null);
  const {
    comments,
    loading: commentsLoading,
    error: commentsError,
    submitting: commentSubmitting,
    submit: submitPostComment,
  } = usePostComments(item.id);

  useEffect(() => {
    setLiked(loadLiked(item.id));
    setHydratedFor(item.id);
  }, [item.id]);

  useEffect(() => {
    if (hydratedFor !== item.id) return;

    try {
      localStorage.setItem(
        `${STORAGE_KEY}:${item.id}`,
        JSON.stringify({ liked }),
      );
    } catch (error) {
      console.error("[TRUZ] Failed to save interactions:", error);
    }
  }, [item.id, liked, hydratedFor]);

  const displayedCommentCount =
    initialCommentCount + comments.length;
const toggleLike = () => {
  setLiked((current) => !current);
};

  const submitComment = async () => {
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
          aria-label={`${userName} profile`}
          onClick={() => {
            const authorId = item.author?.id;
            if (!authorId) return;
            router.push(
              currentUser?.id === authorId ? ROUTES.profile : ROUTES.userProfile(authorId),
            );
          }}
          className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-2 text-lg font-bold text-ink dark:bg-[#202020] dark:text-white"
        >
          {avatarUri && !avatarFailed ? (
            <img
              src={avatarUri}
              alt={`${userName} profile`}
              className="h-full w-full object-cover"
              onError={() => setAvatarFailed(true)}
            />
          ) : (
            getInitial(userName)
          )}
        </button>

        <div className="min-w-0 flex-1">
          <p className="truncate text-[17px] font-bold text-ink dark:text-white">
            {userName}
          </p>

          <p className="text-[14px] text-soft dark:text-white/55">
            {postedAt}
          </p>
        </div>

        <p className="shrink-0 font-mono text-[14px] font-semibold text-soft dark:text-white/60">
          {durationLabel}
        </p>
      </header>

      <div className="grid grid-cols-2 gap-3">
        <VideoPanel
          uri={startVideoUri}
          label="START"
          elapsed={startElapsed}
        />

        <VideoPanel
          uri={endVideoUri}
          label="END"
          elapsed={endElapsed}
        />
      </div>

      <div className="mt-4 flex items-center gap-6">
        <button
          type="button"
          onClick={toggleLike}
          aria-label={liked ? "Unlike post" : "Like post"}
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
          aria-label="Open comments"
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
      </div>

      <p className="mt-4 text-[17px] leading-6">
        <span className="mr-2 font-bold text-ink dark:text-white">
          {userName}
        </span>

        <span className="text-ink/80 dark:text-white/65">
          {durationLabel ? `${durationLabel} ${questName}` : questName}
        </span>
      </p>

      {commentsOpen && (
        <section className="mt-5 border-t border-line pt-4 dark:border-white/10">
          {commentsLoading && comments.length === 0 ? (
            <p className="mb-4 text-[15px] text-soft dark:text-white/55">Loading…</p>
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
              placeholder={`Comment as ${userName}...`}
              className="min-w-0 flex-1 rounded-full border border-line bg-surface-2 px-5 py-3 text-[15px] text-ink outline-none placeholder:text-faint focus:border-ink/20 dark:border-white/5 dark:bg-[#202020] dark:text-white dark:placeholder:text-white/35 dark:focus:border-white/20"
            />

            <button
              type="button"
              disabled={!commentText.trim() || commentSubmitting}
              onClick={submitComment}
              className="rounded-full bg-ink px-5 py-3 text-[15px] font-bold text-bg disabled:cursor-not-allowed disabled:opacity-35 dark:bg-white dark:text-black"
            >
              Post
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
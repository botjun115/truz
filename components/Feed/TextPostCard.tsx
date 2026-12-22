"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { ZoomablePhoto } from "@/components/Media/PhotoLightbox";
import { ProfileAvatar } from "@/components/Profile/ProfileAvatar";
import { ROUTES } from "@/constants/routes";
import { useAuth } from "@/context/AuthContext";
import { usePostComments } from "@/hooks/usePostComments";
import { formatPostedAt, type TextPost } from "@/lib/textPost";

export function TextPostCard({
  post,
  avatarUrl = null,
}: {
  post: TextPost;
  avatarUrl?: string | null;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentText, setCommentText] = useState("");
  const comments = usePostComments(post.id);

  const submitComment = async () => {
    const trimmed = commentText.trim();
    if (!trimmed || comments.submitting) return;
    try {
      await comments.submit(trimmed);
      setCommentText("");
      setCommentsOpen(true);
    } catch {
      setCommentsOpen(true);
    }
  };

  return (
    <article className="border-b border-line px-5 py-5 dark:border-white/10">
      <header className="mb-3 flex items-center gap-3">
        <button
          type="button"
          aria-label={`${post.authorName} profile`}
          onClick={() =>
            router.push(
              user?.id === post.authorId ? ROUTES.profile : ROUTES.userProfile(post.authorId),
            )
          }
        >
          <ProfileAvatar name={post.authorName} avatarDataUrl={avatarUrl} size={48} />
        </button>
        <button
          type="button"
          onClick={() =>
            router.push(
              user?.id === post.authorId ? ROUTES.profile : ROUTES.userProfile(post.authorId),
            )
          }
          className="min-w-0 flex-1 truncate text-left text-[17px] font-bold text-ink dark:text-white"
        >
          {post.authorName}
        </button>
        <time className="shrink-0 text-[13px] text-soft dark:text-white/55" dateTime={post.createdAt?.toISOString()}>
          {formatPostedAt(post.createdAt)}
        </time>
      </header>
      {post.photoUrl ? (
        <div className="relative mb-3 aspect-[9/16] overflow-hidden rounded-media bg-black">
          <ZoomablePhoto
            src={post.photoUrl}
            alt={post.text}
            className="absolute inset-0 h-full w-full object-cover"
          />
        </div>
      ) : null}
      <button
        type="button"
        onClick={() => router.push(ROUTES.post(post.id))}
        className="block w-full whitespace-pre-wrap text-left text-[16px] leading-6 text-ink dark:text-white/85"
      >
        {post.text}
      </button>
      <button
        type="button"
        onClick={() => setCommentsOpen((open) => !open)}
        aria-label="Open comments"
        className="mt-4 flex items-center gap-2 text-ink/80 dark:text-white/75"
      >
        <MessageCircle size={22} strokeWidth={2} />
        <span className="text-[15px] font-semibold">{comments.comments.length}</span>
      </button>
      {commentsOpen ? (
        <section className="mt-4 border-t border-line pt-4 dark:border-white/10">
          {comments.loading && comments.comments.length === 0 ? (
            <p className="mb-3 text-[15px] text-soft dark:text-white/55">Loading…</p>
          ) : null}
          {comments.error ? (
            <p className="mb-3 text-[15px] text-soft dark:text-white/55">{comments.error}</p>
          ) : null}
          <div className="mb-3 space-y-3">
            {comments.comments.map((comment) => (
              <p key={comment.id} className="text-[15px] leading-5">
                <span className="mr-2 font-bold text-ink dark:text-white">{comment.author}</span>
                <span className="text-ink/80 dark:text-white/70">{comment.text}</span>
              </p>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <input
              type="text"
              value={commentText}
              onChange={(event) => setCommentText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void submitComment();
              }}
              placeholder={`Comment as ${post.authorName}...`}
              className="min-w-0 flex-1 rounded-full border border-line bg-surface-2 px-5 py-3 text-[15px] text-ink outline-none placeholder:text-faint dark:border-white/5 dark:bg-[#202020] dark:text-white dark:placeholder:text-white/35"
            />
            <button
              type="button"
              disabled={!commentText.trim() || comments.submitting}
              onClick={() => void submitComment()}
              className="rounded-full bg-ink px-4 py-3 text-[15px] font-bold text-bg disabled:opacity-35 dark:bg-white dark:text-black"
            >
              Post
            </button>
          </div>
        </section>
      ) : null}
    </article>
  );
}

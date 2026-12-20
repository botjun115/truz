"use client";

import { useState } from "react";
import { ChevronLeft } from "lucide-react";
import { PostButton } from "@/components/Create/PostButton";
import { ZoomablePhoto } from "@/components/Media/PhotoLightbox";
import type { PhotoAsset } from "@/types/photo";
import { formatDuration, formatTime } from "@/utils/time";

export interface ReviewScreenProps {
  questName: string;
  photo: PhotoAsset;
  endPhoto?: PhotoAsset | null;
  durationMs?: number | null;
  actionLabel?: string;
  postingLabel?: string;
  onBack: () => void;
  onPost: () => void | Promise<void>;
}

function PhotoFrame({
  photo,
  label,
  elapsed,
}: {
  photo: PhotoAsset;
  label: "START" | "END";
  elapsed: string;
}) {
  return (
    <div className="relative aspect-[9/16] min-w-0 overflow-hidden rounded-[24px] border border-white/10 bg-black">
      <ZoomablePhoto
        src={photo.uri}
        alt={label}
        className="absolute inset-0 h-full w-full object-cover object-center"
      />
      <div className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-black/75 px-3 py-1 font-mono text-[12px] font-bold tracking-[0.08em] text-white">
        {label} ・ {elapsed}
      </div>
    </div>
  );
}

export function ReviewScreen({
  questName,
  photo,
  endPhoto = null,
  durationMs = null,
  actionLabel = "Post",
  postingLabel = "Posting…",
  onBack,
  onPost,
}: ReviewScreenProps) {
  const [isPosting, setIsPosting] = useState(false);
  const elapsedMs = durationMs ?? 0;

  const handlePost = async () => {
    setIsPosting(true);
    try {
      await onPost();
    } catch {
      setIsPosting(false);
    }
  };

  return (
    <div className="flex h-full w-full flex-col bg-bg">
      <header className="flex items-center gap-2 px-5 pt-4">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          disabled={isPosting}
          className="-ml-2 p-2 text-ink"
        >
          <ChevronLeft size={22} />
        </button>

        <h1 className="font-display text-lg font-semibold text-ink">確認</h1>
      </header>

      <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 pb-6 pt-2">
        {endPhoto ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <PhotoFrame photo={photo} label="START" elapsed="00:00" />
              <PhotoFrame photo={endPhoto} label="END" elapsed={formatTime(elapsedMs)} />
            </div>
            <p className="font-mono text-[14px] font-semibold text-soft dark:text-white/60">
              {formatDuration(elapsedMs)}
            </p>
          </>
        ) : (
          <div className="relative mx-auto aspect-[9/16] w-full max-h-[min(100%,calc(100dvh-12rem))] overflow-hidden rounded-[24px] bg-black">
            <ZoomablePhoto
              src={photo.uri}
              alt={questName || "Quest photo"}
              className="absolute inset-0 h-full w-full object-cover object-center"
            />
          </div>
        )}

        <p className="font-sans text-xl font-bold text-ink">{questName}</p>

        <button
          type="button"
          onClick={onBack}
          disabled={isPosting}
          className="flex h-12 w-full items-center justify-center rounded-control border border-line text-sm font-semibold text-ink disabled:opacity-50"
        >
          撮り直す
        </button>

        <PostButton
          onPost={handlePost}
          isPosting={isPosting}
          label={actionLabel}
          postingLabel={postingLabel}
        />
      </div>
    </div>
  );
}

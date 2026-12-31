"use client";

import { useEffect, useRef } from "react";

export interface VideoPlayerProps {
  src: string;
  poster?: string;
  className?: string;
  objectPosition?: string;
  onError?: () => void;
}

/**
 * 再利用可能なポートレート動画プレイヤー。
 * 親が 9:16 の枠(overflow-hidden + rounded)を持つ前提で全面を cover で埋める。
 * srcがある限り黒プレースホルダーは出さない(必ず<video>を描画)。
 */
export function VideoPlayer({ src, poster, className = "", objectPosition, onError }: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const report = () => {
      onError?.();
    };
    const tryPlay = () => {
      video.muted = true;
      void video.play().catch((error: unknown) => {
        if (error instanceof DOMException && (error.name === "AbortError" || error.name === "NotAllowedError")) {
          return;
        }
      });
    };

    video.addEventListener("error", report);
    video.addEventListener("loadeddata", tryPlay);
    tryPlay();
    return () => {
      video.removeEventListener("error", report);
      video.removeEventListener("loadeddata", tryPlay);
    };
  }, [src, onError]);

  if (!src) {
    if (process.env.NODE_ENV !== "production") {
      return (
        <div className="flex h-full w-full items-center justify-center bg-black text-center font-mono text-[10px] text-danger">
          動画がありません
        </div>
      );
    }
    return null;
  }
  return (
    <video
      ref={videoRef}
      src={src}
      poster={poster}
      autoPlay
      muted
      loop
      playsInline
      preload="auto"
      className={`h-full w-full bg-black object-cover ${className}`}
      style={{ borderRadius: "inherit", ...(objectPosition ? { objectPosition } : {}) }}
    />
  );
}

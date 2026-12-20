"use client";

import { useEffect, useState } from "react";
import { Camera } from "lucide-react";
import type { CameraStatus } from "@/hooks/useCamera";

export interface CameraViewProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  status: CameraStatus;
  error: string | null;
  children?: React.ReactNode;
}

const FRAME_ASPECT = 9 / 16;
const MAX_COVER_ZOOM = 1.45;

function coverZoom(videoAspect: number) {
  return (
    Math.max(videoAspect, FRAME_ASPECT) / Math.min(videoAspect, FRAME_ASPECT)
  );
}

/**
 * 9:16の縦長プレビュー。
 * 枠に近い映像は object-cover で埋め、横長映像の過度な拡大は避ける。
 */
export function CameraView({
  videoRef,
  status,
  error,
  children,
}: CameraViewProps) {
  const [objectFit, setObjectFit] = useState<"cover" | "contain">("cover");

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const updateFit = () => {
      if (!video.videoWidth || !video.videoHeight) return;

      const zoom = coverZoom(video.videoWidth / video.videoHeight);
      setObjectFit(zoom > MAX_COVER_ZOOM ? "contain" : "cover");
    };

    video.addEventListener("loadedmetadata", updateFit);
    video.addEventListener("resize", updateFit);
    updateFit();

    return () => {
      video.removeEventListener("loadedmetadata", updateFit);
      video.removeEventListener("resize", updateFit);
    };
  }, [videoRef, status]);

  return (
    <div
      className="relative max-h-[100dvh] overflow-hidden bg-black"
      style={{
        aspectRatio: "9 / 16",
        width: "min(100%, calc(100dvh * 9 / 16))",
      }}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className={`absolute inset-0 h-full w-full bg-black ${
          objectFit === "cover" ? "object-cover" : "object-contain"
        } ${status === "live" ? "block" : "hidden"}`}
      />
      {status !== "live" ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white/60">
          <Camera size={30} />
          <p className="px-8 text-center font-mono text-xs tracking-wider">
            {status === "error" ? error : "カメラを起動しています…"}
          </p>
        </div>
      ) : null}
      {children}
    </div>
  );
}

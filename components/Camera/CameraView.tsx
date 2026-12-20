"use client";

import { Camera } from "lucide-react";
import type { CameraStatus, FacingMode } from "@/hooks/useCamera";

export interface CameraViewProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  status: CameraStatus;
  error: string | null;
  facingMode?: FacingMode;
  children?: React.ReactNode;
}

/**
 * 縦長プレビュー。映像は枠いっぱいに object-cover で表示する。
 * フロントは 9:15 で、9:16 より少し広い画角にする。
 */
export function CameraView({
  videoRef,
  status,
  error,
  facingMode = "user",
  children,
}: CameraViewProps) {
  const frontCamera = facingMode === "user";
  const frameAspect = frontCamera ? "9 / 15" : "9 / 16";
  const frameWidth = frontCamera
    ? "min(100%, calc(100dvh * 9 / 15))"
    : "min(100%, calc(100dvh * 9 / 16))";

  return (
    <div
      className="relative max-h-[100dvh] overflow-hidden bg-black"
      style={{
        aspectRatio: frameAspect,
        width: frameWidth,
      }}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className={`absolute inset-0 h-full w-full bg-black object-cover object-center ${
          status === "live" ? "block" : "hidden"
        }`}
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

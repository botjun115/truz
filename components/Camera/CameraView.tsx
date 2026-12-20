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
 * 縦長のカメラプレビュー面。
 * フロントは短い枠と object-contain、バックは従来の 9:16 と object-cover。
 */
export function CameraView({
  videoRef,
  status,
  error,
  facingMode = "user",
  children,
}: CameraViewProps) {
  const rearCamera = facingMode === "environment";

  return (
    <div
      className={`relative w-full max-h-full overflow-hidden bg-black ${
        rearCamera ? "aspect-[9/16]" : "aspect-[5/8]"
      }`}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className={`absolute inset-0 h-full w-full ${
          rearCamera ? "object-cover" : "bg-black object-contain"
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
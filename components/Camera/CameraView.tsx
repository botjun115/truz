"use client";

import { Camera } from "lucide-react";
import type { CameraStatus } from "@/hooks/useCamera";

export interface CameraViewProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  status: CameraStatus;
  error: string | null;
  children?: React.ReactNode;
}

/**
 * ポートレート(9:16)のカメラプレビュー面。
 * object-containで映像全体を残し、余白は黒背景にする。オーバーレイはchildrenで重ねる。
 */
export function CameraView({ videoRef, status, error, children }: CameraViewProps) {
  return (
    <div className="relative aspect-[9/16] w-full max-h-full overflow-hidden bg-black">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className={`absolute inset-0 h-full w-full bg-black object-contain ${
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
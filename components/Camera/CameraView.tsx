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
 * 縦長のカメラプレビュー面。9:16より10%短い枠にし、
 * object-containで映像全体を残す。余白は黒背景。オーバーレイはchildrenで重ねる。
 */
export function CameraView({ videoRef, status, error, children }: CameraViewProps) {
  return (
    <div className="relative aspect-[5/8] w-full max-h-full overflow-hidden bg-black">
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
"use client";

import { motion } from "framer-motion";
import { SwitchCamera, X } from "lucide-react";
import type { FacingMode } from "@/hooks/useCamera";

export interface CameraControlsProps {
  canRecord: boolean;
  isRecording: boolean;
  facingMode: FacingMode;
  canFlip: boolean;
  onRecord: () => void;
  onFlip: () => void;
  onClose: () => void;
}

export function CameraControls({
  canRecord,
  isRecording,
  facingMode,
  canFlip,
  onRecord,
  onFlip,
  onClose,
}: CameraControlsProps) {
  const nextCameraLabel = facingMode === "user" ? "外カメラに切り替え" : "内カメラに切り替え";

  return (
    <>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute left-4 top-[calc(env(safe-area-inset-top)+16px)] z-30 flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-black text-white"
      >
        <X size={20} />
      </button>

      <div className="absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+24px)] z-30 flex items-center justify-center">
        <motion.button
          type="button"
          onClick={onRecord}
          disabled={!canRecord || isRecording}
          whileTap={canRecord && !isRecording ? { scale: 0.9 } : undefined}
          aria-label="Capture"
          className="flex h-20 w-20 items-center justify-center rounded-full border border-white/80 bg-black disabled:opacity-60"
        >
          <span
            className={`rounded-full bg-white transition-all ${
              isRecording ? "h-7 w-7 rounded-lg" : "h-16 w-16"
            }`}
          />
        </motion.button>

        <button
          type="button"
          onClick={onFlip}
          disabled={!canFlip || isRecording}
          aria-label={nextCameraLabel}
          className="absolute right-6 flex h-12 w-12 items-center justify-center rounded-full border border-white/25 bg-black text-white disabled:opacity-50"
        >
          <SwitchCamera size={22} />
        </button>
      </div>
    </>
  );
}

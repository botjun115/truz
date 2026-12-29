"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  captureSlotLabel,
  isLiveCaptureSlot,
  type CaptureSlot,
} from "@/types/capture";

export interface CaptureCardPreview {
  photoUri: string | null;
  date?: string;
}

export interface CaptureCardStackProps {
  slots: CaptureSlot[];
  currentIndex: number;
  previews: Record<string, CaptureCardPreview>;
  onSwipeLeft: () => void;
}

function LiveBadge() {
  return (
    <span className="absolute left-2 top-2 z-10 flex items-center gap-1 rounded-full bg-black/70 px-1.5 py-0.5">
      <span className="h-1.5 w-1.5 rounded-full bg-[#00ff66]" />
      <span className="font-mono text-[9px] font-semibold tracking-[0.14em] text-[#00ff66]">
        LIVE
      </span>
    </span>
  );
}

function CardFace({
  slot,
  photoUri,
  date,
  active,
}: {
  slot: CaptureSlot;
  photoUri: string | null;
  date?: string;
  active: boolean;
}) {
  return (
    <div
      className={`relative h-full w-full overflow-hidden rounded-[22px] border bg-[#141414] ${
        active ? "border-white/70" : "border-white/20"
      }`}
    >
      {photoUri ? (
        <img src={photoUri} alt={captureSlotLabel(slot)} className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-end p-3">
          <span className="font-mono text-[11px] font-semibold tracking-[0.16em] text-white">
            {captureSlotLabel(slot)}
          </span>
        </div>
      )}
      {isLiveCaptureSlot(slot) ? <LiveBadge /> : null}
      {photoUri ? (
        <span className="absolute bottom-2 left-2 flex max-w-[calc(100%-12px)] flex-col font-mono text-[10px] font-semibold tracking-[0.08em] text-white drop-shadow">
          <span>{captureSlotLabel(slot)}</span>
          {date ? <span>{date}</span> : null}
        </span>
      ) : null}
    </div>
  );
}

function previewFor(
  previews: Record<string, CaptureCardPreview>,
  slot: CaptureSlot,
): CaptureCardPreview {
  return previews[slot] ?? { photoUri: null };
}

export function CaptureCardStack({
  slots,
  currentIndex,
  previews,
  onSwipeLeft,
}: CaptureCardStackProps) {
  const startX = useRef<number | null>(null);
  const startY = useRef<number | null>(null);
  const swipeLocked = useRef(false);
  const [exitingSlot, setExitingSlot] = useState<CaptureSlot | null>(null);
  const currentSlot = slots[currentIndex] ?? "start";
  const stackSlots = slots.filter((slot) => slot !== "end");
  const remainingStack = stackSlots.filter((slot) => {
    const index = slots.indexOf(slot);
    return index >= currentIndex && slot !== exitingSlot;
  });

  const beginSwipe = () => {
    if (swipeLocked.current || exitingSlot || currentIndex >= slots.length - 1) return;
    swipeLocked.current = true;
    setExitingSlot(currentSlot);
  };

  const finishSwipe = () => {
    if (!swipeLocked.current) return;
    swipeLocked.current = false;
    setExitingSlot(null);
    onSwipeLeft();
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    startX.current = event.clientX;
    startY.current = event.clientY;
  };

  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (startX.current === null || startY.current === null) return;
    const dx = event.clientX - startX.current;
    const dy = event.clientY - startY.current;
    startX.current = null;
    startY.current = null;
    if (dx < -48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      beginSwipe();
    }
  };

  return (
    <div
      className="absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+132px)] z-20 px-4"
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        startX.current = null;
        startY.current = null;
      }}
    >
      <div className="relative mx-auto flex h-[188px] max-w-md items-end justify-between">
        <div className="relative h-[156px] w-[108px]">
          {remainingStack
            .slice()
            .reverse()
            .map((slot, reverseIndex) => {
              const depth = remainingStack.length - 1 - reverseIndex;
              const visualDepth = Math.min(depth, 3);
              const isFront = depth === 0;
              return (
                <motion.div
                  key={slot}
                  className="absolute inset-0"
                  initial={false}
                  animate={{
                    x: visualDepth * 10,
                    y: visualDepth * 8,
                    scale: 1 - visualDepth * 0.04,
                    zIndex: 10 - visualDepth,
                  }}
                  transition={{ type: "spring", stiffness: 380, damping: 32 }}
                >
                  <CardFace
                    slot={slot}
                    photoUri={previewFor(previews, slot).photoUri}
                    date={previewFor(previews, slot).date}
                    active={isFront && currentSlot !== "end"}
                  />
                </motion.div>
              );
            })}
          <AnimatePresence>
            {exitingSlot && exitingSlot !== "end" ? (
              <motion.div
                key={`exit-${exitingSlot}`}
                className="absolute inset-0 z-20"
                initial={{ y: 0, opacity: 1 }}
                animate={{ y: 92, opacity: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.28, ease: "easeInOut" }}
                onAnimationComplete={finishSwipe}
              >
                <CardFace
                  slot={exitingSlot}
                  photoUri={previewFor(previews, exitingSlot).photoUri}
                  date={previewFor(previews, exitingSlot).date}
                  active
                />
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

        <motion.div
          className="h-[156px] w-[108px]"
          initial={false}
          animate={
            exitingSlot === "end"
              ? { y: 92, opacity: 0, scale: 1 }
              : {
                  y: currentSlot === "end" ? 0 : 10,
                  scale: currentSlot === "end" ? 1 : 0.96,
                  opacity: currentSlot === "end" ? 1 : 0.88,
                }
          }
          transition={{ duration: exitingSlot === "end" ? 0.28 : 0.22 }}
          onAnimationComplete={() => {
            if (exitingSlot === "end") finishSwipe();
          }}
        >
          <CardFace
            slot="end"
            photoUri={previewFor(previews, "end").photoUri}
            date={previewFor(previews, "end").date}
            active={currentSlot === "end"}
          />
        </motion.div>
      </div>
    </div>
  );
}

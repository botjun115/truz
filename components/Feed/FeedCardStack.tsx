"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Plus, Square } from "lucide-react";
import { VideoPlayer } from "@/components/Video/VideoPlayer";
import {
  captureSlotLabel,
  type CaptureSlot,
} from "@/types/capture";

export interface FeedCardPreview {
  photoUri: string | null;
  videoUri?: string | null;
  date?: string;
}

export interface FeedCardStackProps {
  slots: CaptureSlot[];
  currentIndex: number;
  previews: Record<string, FeedCardPreview>;
  onSwipeLeft: () => void;
  showAdd?: boolean;
  canAdd?: boolean;
  onAdd?: () => void;
  showStop?: boolean;
  onStop?: () => void;
  startElapsed?: string;
  endElapsed?: string;
  onPhotoPress?: (slot: CaptureSlot, photoUri: string) => void;
}

const PORTRAIT_CAPTURE_ASPECT = 9 / 15;
const MAX_CARD_WIDTH = 172;
const STACK_OFFSET_X = 14;
const STACK_GAP = 12;
const REAR_SCALE = 0.95;
const OFFSET_STEP_SHRINK = 3;
const MIN_OFFSET_STEP = 4;

function cardSizeForRow(rowWidth: number): { width: number; height: number } {
  const width =
    rowWidth <= 0
      ? MAX_CARD_WIDTH
      : Math.min(MAX_CARD_WIDTH, Math.floor((rowWidth - STACK_GAP) / 2));
  return {
    width,
    height: Math.round(width / PORTRAIT_CAPTURE_ASPECT),
  };
}

function CardFace({
  slot,
  photoUri,
  videoUri,
  elapsed,
  date,
}: {
  slot: CaptureSlot;
  photoUri: string | null;
  videoUri?: string | null;
  elapsed?: string;
  date?: string;
}) {
  return (
    <div className="relative h-full w-full overflow-hidden rounded-[22px] border border-white/35 bg-black">
      {videoUri ? (
        <VideoPlayer src={videoUri} poster={photoUri ?? undefined} className="pointer-events-none" />
      ) : photoUri ? (
        <img
          src={photoUri}
          alt={captureSlotLabel(slot)}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
        />
      ) : null}
      {photoUri || videoUri ? (
        <span className="absolute bottom-2 left-2 flex max-w-[calc(100%-12px)] flex-col font-mono text-[10px] font-semibold tracking-[0.08em] text-white drop-shadow">
          <span>{elapsed ? `${captureSlotLabel(slot)} ・ ${elapsed}` : captureSlotLabel(slot)}</span>
          {date ? <span>{date}</span> : null}
        </span>
      ) : null}
    </div>
  );
}

function previewFor(
  previews: Record<string, FeedCardPreview>,
  slot: CaptureSlot,
): FeedCardPreview {
  return previews[slot] ?? { photoUri: null };
}

function stackOrder(stackSlots: CaptureSlot[], currentSlot: CaptureSlot): CaptureSlot[] {
  if (currentSlot === "end") return stackSlots;
  const index = stackSlots.indexOf(currentSlot);
  if (index <= 0) return stackSlots;
  return [...stackSlots.slice(index), ...stackSlots.slice(0, index)];
}

function elapsedFor(
  slot: CaptureSlot,
  startElapsed?: string,
  endElapsed?: string,
): string | undefined {
  if (slot === "start") return startElapsed;
  if (slot === "end") return endElapsed;
  return undefined;
}

function rearScale(depth: number): number {
  return depth <= 0 ? 1 : REAR_SCALE;
}

function stackOffsetAt(depth: number, baseOffset: number): number {
  if (depth <= 0 || baseOffset <= 0) return 0;
  let x = 0;
  for (let step = 1; step <= depth; step += 1) {
    x += Math.max(MIN_OFFSET_STEP, baseOffset - (step - 1) * OFFSET_STEP_SHRINK);
  }
  return x;
}

function stackVisualRight(depth: number, baseOffset: number, cardWidth: number): number {
  const scale = rearScale(depth);
  const inset = (cardWidth * (1 - scale)) / 2;
  return stackOffsetAt(depth, baseOffset) + cardWidth - inset;
}

function fittedBaseOffset(
  rearCount: number,
  availableStackWidth: number,
  cardWidth: number,
): number {
  if (rearCount === 0) return 0;
  let baseOffset = STACK_OFFSET_X;
  while (
    baseOffset > 1 &&
    stackVisualRight(rearCount, baseOffset, cardWidth) > availableStackWidth
  ) {
    baseOffset -= 1;
  }
  return baseOffset;
}

export function FeedCardStack({
  slots,
  currentIndex,
  previews,
  onSwipeLeft,
  showAdd = false,
  canAdd = false,
  onAdd,
  showStop = false,
  onStop,
  startElapsed,
  endElapsed,
  onPhotoPress,
}: FeedCardStackProps) {
  const startX = useRef<number | null>(null);
  const startY = useRef<number | null>(null);
  const swipeLocked = useRef(false);
  const rowRef = useRef<HTMLDivElement>(null);
  const stackHitRef = useRef<HTMLDivElement>(null);
  const endHitRef = useRef<HTMLDivElement>(null);
  const [swapping, setSwapping] = useState(false);
  const [rowWidth, setRowWidth] = useState(0);
  const currentSlot = slots[currentIndex] ?? "start";
  const nextSlot = slots[(currentIndex + 1) % Math.max(slots.length, 1)] ?? "start";
  const visibleSlot = swapping ? nextSlot : currentSlot;
  const stackSlots = slots.filter((slot) => slot !== "end");
  const orderedStack = stackOrder(stackSlots, visibleSlot);
  const rearCount = Math.max(0, orderedStack.length - 1);
  const { width: cardWidth, height: cardHeight } = cardSizeForRow(rowWidth);
  const availableStackWidth =
    rowWidth === 0
      ? stackVisualRight(rearCount, STACK_OFFSET_X, cardWidth)
      : rowWidth - STACK_GAP - cardWidth;
  const stackOffsetX =
    rearCount === 0
      ? 0
      : rowWidth === 0
        ? STACK_OFFSET_X
        : fittedBaseOffset(rearCount, availableStackWidth, cardWidth);
  const stackWidth = Math.max(
    cardWidth,
    ...orderedStack.map((_, depth) => stackVisualRight(depth, stackOffsetX, cardWidth)),
  );

  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const update = () => setRowWidth(row.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(row);
    return () => observer.disconnect();
  }, []);
  const showControls = showAdd || showStop;
  const incomingFront = orderedStack[0] ?? "start";

  const beginSwipe = () => {
    if (swipeLocked.current || swapping) return;
    const currentOrder = stackOrder(stackSlots, currentSlot).join();
    const nextOrder = stackOrder(stackSlots, nextSlot).join();
    if (currentOrder === nextOrder) {
      onSwipeLeft();
      return;
    }
    swipeLocked.current = true;
    setSwapping(true);
  };

  const finishSwipe = () => {
    if (!swipeLocked.current) return;
    swipeLocked.current = false;
    setSwapping(false);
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
      return;
    }
    if (Math.abs(dx) >= 8 || Math.abs(dy) >= 8) return;
    const tappedSlot = slotAtPoint(event.clientX, event.clientY);
    if (!tappedSlot) return;
    const preview = previewFor(previews, tappedSlot);
    const mediaUri = preview.photoUri || preview.videoUri;
    if (mediaUri) onPhotoPress?.(tappedSlot, mediaUri);
  };

  const slotAtPoint = (x: number, y: number): CaptureSlot | null => {
    const endRect = endHitRef.current?.getBoundingClientRect();
    if (
      endRect &&
      x >= endRect.left &&
      x <= endRect.right &&
      y >= endRect.top &&
      y <= endRect.bottom
    ) {
      return "end";
    }
    const stackRect = stackHitRef.current?.getBoundingClientRect();
    if (
      stackRect &&
      x >= stackRect.left &&
      x <= stackRect.right &&
      y >= stackRect.top &&
      y <= stackRect.bottom
    ) {
      return orderedStack[0] ?? "start";
    }
    return null;
  };

  return (
    <div
      className="relative w-full touch-pan-y"
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        startX.current = null;
        startY.current = null;
      }}
    >
      <div className="relative mx-auto w-full max-w-md">
        {showControls ? (
          <div className="mb-3 flex items-center gap-2">
            {showAdd ? (
              <button
                type="button"
                aria-label="途中写真を追加"
                disabled={!canAdd}
                onPointerDown={(event) => event.stopPropagation()}
                onPointerUp={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  if (canAdd) onAdd?.();
                }}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/40 bg-black text-white disabled:opacity-35"
              >
                <Plus size={18} strokeWidth={2.2} />
              </button>
            ) : null}
            {showStop ? (
              <button
                type="button"
                aria-label="終了"
                onPointerDown={(event) => event.stopPropagation()}
                onPointerUp={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  onStop?.();
                }}
                className="flex h-9 items-center justify-center gap-1.5 rounded-full bg-ink px-3 text-bg"
              >
                <Square size={12} fill="currentColor" strokeWidth={0} />
                <span className="font-mono text-[11px] font-bold tracking-wider">終了</span>
              </button>
            ) : null}
          </div>
        ) : null}

        <div ref={rowRef} className="-mx-1 flex items-start justify-between gap-3">
          <div
            ref={stackHitRef}
            className="relative"
            style={{ width: stackWidth, height: cardHeight }}
          >
            <div
              className="absolute inset-y-0 left-0"
              style={{ width: cardWidth, height: cardHeight }}
            >
              {stackSlots.map((slot) => {
                const depth = Math.max(0, orderedStack.indexOf(slot));
                const isIncomingFront = swapping && slot === incomingFront;
                return (
                  <motion.div
                    key={slot}
                    className="absolute inset-0"
                    initial={false}
                    style={{ transformOrigin: "center center" }}
                    animate={{
                      x: stackOffsetAt(depth, stackOffsetX),
                      y: 0,
                      scale: rearScale(depth),
                      zIndex: 12 - depth,
                    }}
                    transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                    onAnimationComplete={() => {
                      if (isIncomingFront) finishSwipe();
                    }}
                  >
                    <CardFace
                      slot={slot}
                      photoUri={previewFor(previews, slot).photoUri}
                      videoUri={previewFor(previews, slot).videoUri}
                      elapsed={elapsedFor(slot, startElapsed, endElapsed)}
                      date={previewFor(previews, slot).date}
                    />
                  </motion.div>
                );
              })}
            </div>
          </div>

          <div
            ref={endHitRef}
            className="relative shrink-0"
            style={{ width: cardWidth, height: cardHeight }}
          >
            <CardFace
              slot="end"
              photoUri={previewFor(previews, "end").photoUri}
              videoUri={previewFor(previews, "end").videoUri}
              elapsed={endElapsed}
              date={previewFor(previews, "end").date}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

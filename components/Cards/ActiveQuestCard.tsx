"use client";

import { motion } from "framer-motion";
import { Plus, Square } from "lucide-react";
import { Timer } from "@/components/Timer/Timer";
import { EASE } from "@/constants/animation";
import type { Quest } from "@/types/quest";

export interface ActiveQuestCardProps {
  quest: Quest;
  onEnd: () => void;
  onAddMoment?: () => void;
  canAddMoment?: boolean;
}

export function ActiveQuestCard({
  quest,
  onEnd,
  onAddMoment,
  canAddMoment = true,
}: ActiveQuestCardProps) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: EASE.out }}
      className="my-4 rounded-card border border-line bg-surface p-3 shadow-card"
    >
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-accent">
              Active
            </span>
          </div>
          <p className="truncate text-sm font-bold text-ink">{quest.questName}</p>
          <div className="mt-0.5">
            <Timer startTimestamp={quest.startTimestamp} />
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            aria-label="Add moment"
            disabled={!canAddMoment}
            onClick={() => {
              if (canAddMoment) onAddMoment?.();
            }}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/40 bg-black text-white disabled:opacity-35"
          >
            <Plus size={18} strokeWidth={2.2} />
          </button>
          <motion.button
            type="button"
            onClick={onEnd}
            whileTap={{ scale: 0.9 }}
            aria-label="STOP"
            className="flex h-9 items-center justify-center gap-1.5 rounded-full bg-ink px-3 text-bg"
          >
            <Square size={12} fill="currentColor" strokeWidth={0} />
            <span className="font-mono text-[11px] font-bold tracking-wider">STOP</span>
          </motion.button>
        </div>
      </div>
    </motion.article>
  );
}

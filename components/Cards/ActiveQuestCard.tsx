
import { motion } from "framer-motion";
import { Square } from "lucide-react";
import { Timer } from "@/components/Timer/Timer";
import { ZoomablePhoto } from "@/components/Media/PhotoLightbox";
import { VideoPlaceholder } from "@/components/Video/VideoPlaceholder";
import { EASE } from "@/constants/animation";
import type { Quest } from "@/types/quest";

export interface ActiveQuestCardProps {
  quest: Quest;
  onEnd: () => void;
}

export function ActiveQuestCard({ quest, onEnd }: ActiveQuestCardProps) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: EASE.out }}
      className="my-4 flex items-center gap-3 rounded-card border border-line bg-surface p-3 shadow-card"
    >
      <div className="relative h-16 w-12 shrink-0 overflow-hidden rounded-media bg-surface-2">
        {quest.startPhoto ? (
          <ZoomablePhoto
            src={quest.startPhoto.uri}
            alt="Quest start"
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <VideoPlaceholder />
        )}
      </div>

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

      <motion.button
        type="button"
        onClick={onEnd}
        whileTap={{ scale: 0.9 }}
        aria-label="STOP"
        className="flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-ink px-4 text-bg"
      >
        <Square size={14} fill="currentColor" strokeWidth={0} />
        <span className="font-mono text-[12px] font-bold tracking-wider">STOP</span>
      </motion.button>
    </motion.article>
  );
}

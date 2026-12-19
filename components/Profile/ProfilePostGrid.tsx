
"use client";

import { Image as ImageIcon } from "lucide-react";
import type { Quest } from "@/types/quest";

export interface ProfilePostGridProps {
  quests: Quest[];
  onSelect?: (questId: string) => void;
}

export function ProfilePostGrid({ quests, onSelect }: ProfilePostGridProps) {
  if (quests.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <ImageIcon size={30} className="text-faint" strokeWidth={1.6} />
        <p className="text-sm text-soft">No posts yet.</p>
        <p className="text-xs text-faint">Complete a quest to see it here.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-3 gap-1">
      {quests.map((quest) => (
        <button
          key={quest.id}
          type="button"
          onClick={() => onSelect?.(quest.id)}
          className="relative aspect-[9/16] overflow-hidden rounded-media bg-surface-2"
        >
          {quest.startPhoto && quest.endPhoto ? (
            <span className="absolute inset-0 grid grid-cols-2">
              <img
                src={quest.startPhoto.uri}
                alt={`${quest.questName} START`}
                className="h-full w-full object-cover"
              />
              <img
                src={quest.endPhoto.uri}
                alt={`${quest.questName} END`}
                className="h-full w-full object-cover"
              />
            </span>
          ) : quest.startPhoto ? (
            <img
              src={quest.startPhoto.uri}
              alt={quest.questName}
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center">
              <ImageIcon size={20} className="text-faint" />
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

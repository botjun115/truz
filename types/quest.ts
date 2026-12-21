

import type { PhotoAsset } from "./photo";

export type QuestStatus = "active" | "completed";

export interface Quest {
  id: string;
  questName: string;
  status: QuestStatus;
  startPhoto: PhotoAsset | null;
  endPhoto: PhotoAsset | null;
  momentPhotos?: PhotoAsset[];
  startVideoUrl?: string | null;
  endVideoUrl?: string | null;
  startTimestamp: number;
  endTimestamp: number | null;
  durationMs: number | null;
}

export interface CreateQuestInput {
  questName: string;
}

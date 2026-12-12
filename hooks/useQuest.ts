
import { useCallback } from "react";
import { useQuestContext } from "@/context/QuestContext";
import type { Quest } from "@/types/quest";
import type { PhotoAsset } from "@/types/photo";
import { generateId } from "@/utils/id";

export interface PublishStartQuestInput {
  questId?: string;
  questName: string;
  startPhoto: PhotoAsset;
}

export interface CompleteEndQuestInput {
  questId: string;
  endPhoto: PhotoAsset;
}

export interface UseQuestResult {
  quests: Quest[];
  publishStartQuest: (input: PublishStartQuestInput) => Quest;
  completeEndQuest: (input: CompleteEndQuestInput) => void;
}

export function useQuest(): UseQuestResult {
  const { quests, addQuest, completeQuest } = useQuestContext();

  const publishStartQuest = useCallback(
    ({ questId, questName, startPhoto }: PublishStartQuestInput): Quest => {
      const now = Date.now();

      const quest: Quest = {
        id: questId ?? generateId("quest"),
        questName,
        status: "active",
        startPhoto,
        endPhoto: null,
        startTimestamp: now,
        endTimestamp: null,
        durationMs: null,
      };

      addQuest(quest);
      return quest;
    },
    [addQuest],
  );

  const completeEndQuest = useCallback(
    ({ questId, endPhoto }: CompleteEndQuestInput) => {
      completeQuest({ questId, endPhoto });
    },
    [completeQuest],
  );

  return { quests, publishStartQuest, completeEndQuest };
}

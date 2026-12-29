"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import {
  clearActiveQuestMeta,
  loadActiveQuestMeta,
  saveActiveQuestMeta,
} from "@/lib/activeQuestStorage";
import { clearQuestReminder, syncQuestReminder } from "@/lib/questRemindersClient";
import type { Quest } from "@/types/quest";

export interface UsePersistentActiveQuestResult {
  activeQuest: Quest | null;
  hydrated: boolean;
  persistActiveQuest: (quest: Quest) => void;
  clearPersistedActiveQuest: () => void;
}

function questFromMeta(meta: {
  questId: string;
  questName: string;
  startPhotoUrl: string;
  startTimestamp: number;
}): Quest {
  return {
    id: meta.questId,
    questName: meta.questName,
    status: "active",
    startPhoto: {
      id: `${meta.questId}_start`,
      kind: "start",
      uri: meta.startPhotoUrl,
      width: 0,
      height: 0,
      createdAt: meta.startTimestamp,
    },
    endPhoto: null,
    startTimestamp: meta.startTimestamp,
    endTimestamp: null,
    durationMs: null,
  };
}

export function usePersistentActiveQuest(): UsePersistentActiveQuestResult {
  const { user, status } = useAuth();
  const [activeQuest, setActiveQuest] = useState<Quest | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (status === "loading") {
      setHydrated(false);
      return;
    }
    if (!user?.id) {
      setActiveQuest(null);
      setHydrated(true);
      return;
    }
    const meta = loadActiveQuestMeta(user.id);
    setActiveQuest(meta ? questFromMeta(meta) : null);
    setHydrated(true);
    if (meta) {
      void syncQuestReminder({
        questId: meta.questId,
        questName: meta.questName,
        startTimestamp: meta.startTimestamp,
        startPhotoUrl: meta.startPhotoUrl,
      });
    }
  }, [status, user?.id]);

  const persistActiveQuest = useCallback(
    (quest: Quest) => {
      setActiveQuest(quest);
      const startPhotoUrl = quest.startPhoto?.uri;
      if (!user?.id || !startPhotoUrl?.startsWith("https://")) return;
      saveActiveQuestMeta(user.id, {
        questId: quest.id,
        questName: quest.questName,
        startPhotoUrl,
        startTimestamp: quest.startTimestamp,
        status: "active",
      });
      void syncQuestReminder({
        questId: quest.id,
        questName: quest.questName,
        startTimestamp: quest.startTimestamp,
        startPhotoUrl,
      });
    },
    [user?.id],
  );

  const clearPersistedActiveQuest = useCallback(() => {
    setActiveQuest(null);
    if (user?.id) clearActiveQuestMeta(user.id);
    void clearQuestReminder();
  }, [user?.id]);

  return {
    activeQuest,
    hydrated,
    persistActiveQuest,
    clearPersistedActiveQuest,
  };
}

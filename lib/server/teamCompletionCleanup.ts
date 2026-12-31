import "server-only";

import { tokyoDateParts } from "@/lib/questCheckin";
import { previousTokyoYyyymmdd } from "@/lib/teamLevel";
import { shouldDeleteTeamCompletion } from "@/lib/teamCompletionExpiry";
import { isDemoTruzEmulator } from "@/lib/server/pushAuth";
import {
  pushStoreDelete,
  pushStoreGet,
  pushStoreList,
  type PushFirestoreDocument,
} from "@/lib/server/pushFirestore";
import { deletePublicObject, objectKeyFromPublicUrl } from "@/lib/server/r2";

function readStringField(document: PushFirestoreDocument | null, field: string): string {
  const value = document?.fields?.[field];
  if (!value || typeof value !== "object" || !("stringValue" in value)) return "";
  const stringValue = (value as { stringValue?: unknown }).stringValue;
  return typeof stringValue === "string" ? stringValue : "";
}

function documentId(document: PushFirestoreDocument): string {
  const name = typeof document.name === "string" ? document.name : "";
  return name.split("/").pop() ?? "";
}

export async function cleanupExpiredTeamCompletions(nowMs: number = Date.now()): Promise<{
  deleted: number;
  kept: number;
}> {
  const todayParts = tokyoDateParts(nowMs);
  const today = todayParts.yyyymmdd;
  const yesterday = previousTokyoYyyymmdd(todayParts);
  const completions = await pushStoreList("teamCompletions");
  const levelUpdatedOnByTeam = new Map<string, string>();
  let deleted = 0;
  let kept = 0;

  for (const completion of completions) {
    const completionId = documentId(completion);
    const teamId = readStringField(completion, "teamId");
    const date = readStringField(completion, "date");
    if (!completionId || !teamId) {
      kept += 1;
      continue;
    }

    let levelUpdatedOn = levelUpdatedOnByTeam.get(teamId);
    if (levelUpdatedOn === undefined) {
      const team = await pushStoreGet(`teams/${teamId}`);
      levelUpdatedOn = readStringField(team, "levelUpdatedOn");
      levelUpdatedOnByTeam.set(teamId, levelUpdatedOn);
    }

    if (
      !shouldDeleteTeamCompletion({
        date,
        today,
        yesterday,
        levelUpdatedOn,
      })
    ) {
      kept += 1;
      continue;
    }

    const videoUrl = readStringField(completion, "videoUrl");
    if (videoUrl && !isDemoTruzEmulator()) {
      const key = objectKeyFromPublicUrl(videoUrl);
      if (key) {
        try {
          await deletePublicObject(key);
        } catch (error) {
          console.error(
            "[TRUZ] team completion video delete failed:",
            error instanceof Error ? error.name : "unknown",
          );
        }
      }
    }

    const result = await pushStoreDelete(`teamCompletions/${completionId}`);
    if (result === "deleted" || result === "missing") deleted += 1;
    else kept += 1;
  }

  return { deleted, kept };
}

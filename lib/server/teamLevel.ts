import "server-only";

import { teamCompletionDocId, teamDayDocId } from "@/lib/firebase/collections";
import { tokyoDateParts } from "@/lib/questCheckin";
import { nextTeamLevel, normalizeTeamLevel, previousTokyoYyyymmdd } from "@/lib/teamLevel";
import {
  pushStoreGet,
  pushStorePatch,
  type PushFirestoreDocument,
} from "@/lib/server/pushFirestore";

function readStringField(document: PushFirestoreDocument | null, field: string): string {
  const value = document?.fields?.[field];
  if (!value || typeof value !== "object" || !("stringValue" in value)) return "";
  const stringValue = (value as { stringValue?: unknown }).stringValue;
  return typeof stringValue === "string" ? stringValue : "";
}

function readLevelField(document: PushFirestoreDocument | null): number {
  const value = document?.fields?.level;
  if (!value || typeof value !== "object") return normalizeTeamLevel(undefined);
  if ("integerValue" in value) {
    return normalizeTeamLevel(Number((value as { integerValue?: unknown }).integerValue));
  }
  if ("doubleValue" in value) {
    return normalizeTeamLevel(Number((value as { doubleValue?: unknown }).doubleValue));
  }
  return normalizeTeamLevel(undefined);
}

function levelField(level: number) {
  if (Number.isInteger(level)) {
    return { integerValue: String(level) };
  }
  return { doubleValue: level };
}

async function yesterdayAllCompleted(teamId: string, date: string, memberIds: string[]): Promise<boolean> {
  const day = await pushStoreGet(`teamDays/${teamDayDocId(teamId, date)}`);
  const goal = readStringField(day, "goal").trim();
  if (!goal) return false;
  for (const memberId of memberIds) {
    const completion = await pushStoreGet(`teamCompletions/${teamCompletionDocId(teamId, date, memberId)}`);
    if (!completion) return false;
  }
  return memberIds.length > 0;
}

export async function applyTeamLevelForMorning(input: {
  teamId: string;
  memberIds: string[];
  nowMs?: number;
}): Promise<"updated" | "already" | "skipped"> {
  const { teamId, memberIds } = input;
  if (!teamId || memberIds.length === 0) return "skipped";

  const nowMs = input.nowMs ?? Date.now();
  const today = tokyoDateParts(nowMs);
  const team = await pushStoreGet(`teams/${teamId}`);
  if (!team) return "skipped";

  const levelUpdatedOn = readStringField(team, "levelUpdatedOn");
  if (levelUpdatedOn === today.yyyymmdd) return "already";

  const yesterday = previousTokyoYyyymmdd(today);
  const allCompleted = await yesterdayAllCompleted(teamId, yesterday, memberIds);
  const level = nextTeamLevel(readLevelField(team), allCompleted);

  await pushStorePatch(
    `teams/${teamId}`,
    {
      level: levelField(level),
      levelUpdatedOn: { stringValue: today.yyyymmdd },
    },
    ["level", "levelUpdatedOn"],
  );
  return "updated";
}

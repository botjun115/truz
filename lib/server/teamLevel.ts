import "server-only";

import { teamCompletionDocId } from "@/lib/firebase/collections";
import { tokyoDateParts } from "@/lib/questCheckin";
import { previousTokyoYyyymmdd } from "@/lib/teamLevel";
import {
  pushStoreGet,
  pushStorePatch,
  type PushFirestoreDocument,
} from "@/lib/server/pushFirestore";

const UID_PATTERN = /^[A-Za-z0-9:_-]{1,128}$/;

function readStringField(document: PushFirestoreDocument | null, field: string): string {
  const value = document?.fields?.[field];
  if (!value || typeof value !== "object" || !("stringValue" in value)) return "";
  const stringValue = (value as { stringValue?: unknown }).stringValue;
  return typeof stringValue === "string" ? stringValue : "";
}

function readBooleanField(document: PushFirestoreDocument | null, field: string): boolean {
  const value = document?.fields?.[field];
  if (!value || typeof value !== "object" || !("booleanValue" in value)) return false;
  return (value as { booleanValue?: unknown }).booleanValue === true;
}

function readCountField(document: PushFirestoreDocument | null, field: string): number {
  const value = document?.fields?.[field];
  if (!value || typeof value !== "object") return 0;
  const raw =
    "integerValue" in value
      ? Number((value as { integerValue?: unknown }).integerValue)
      : "doubleValue" in value
        ? Number((value as { doubleValue?: unknown }).doubleValue)
        : Number.NaN;
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return Math.floor(raw);
}

async function creditProfileTeamDay(uid: string): Promise<void> {
  if (!UID_PATTERN.test(uid)) return;
  const user = await pushStoreGet(`users/${uid}`);
  const next = readCountField(user, "teamDayCount") + 1;
  await pushStorePatch(
    `users/${uid}`,
    { teamDayCount: { integerValue: String(next) } },
    ["teamDayCount"],
  );
}

export async function creditProfileForTeamCompletion(uid: string, completionId: string): Promise<void> {
  if (!UID_PATTERN.test(uid) || !completionId) return;
  const completion = await pushStoreGet(`teamCompletions/${completionId}`);
  if (!completion || readBooleanField(completion, "profileCredited")) return;
  await creditProfileTeamDay(uid);
  await pushStorePatch(
    `teamCompletions/${completionId}`,
    { profileCredited: { booleanValue: true } },
    ["profileCredited"],
  );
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
  for (const memberId of memberIds) {
    const completionId = teamCompletionDocId(teamId, yesterday, memberId);
    const completion = await pushStoreGet(`teamCompletions/${completionId}`);
    if (!completion || readStringField(completion, "uid") !== memberId) continue;
    await creditProfileForTeamCompletion(memberId, completionId);
  }

  await pushStorePatch(
    `teams/${teamId}`,
    { levelUpdatedOn: { stringValue: today.yyyymmdd } },
    ["levelUpdatedOn"],
  );
  return "updated";
}

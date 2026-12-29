import "server-only";

import { MAX_QUEST_DURATION_MS, MAX_QUEST_NAME_LENGTH } from "@/constants/config";
import { ServerConfigError } from "@/lib/server/errors";
import {
  pushStoreDelete,
  pushStoreGet,
  pushStoreList,
  pushStorePatch,
} from "@/lib/server/pushFirestore";
import { PushSubscriptionError } from "@/lib/server/pushSubscriptions";

const UID_PATTERN = /^[A-Za-z0-9:_-]{1,128}$/;
const QUEST_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const R2_PUBLIC_PREFIX = "https://pub-fe540460f66949e39ed706f73b6a2af5.r2.dev/";

export interface QuestReminderRecord {
  uid: string;
  questId: string;
  questName: string;
  startTimestamp: number;
  startPhotoUrl: string;
}

function stringField(value: string) {
  return { stringValue: value };
}

function integerField(value: number) {
  return { integerValue: String(Math.round(value)) };
}

function timestampField(value: string) {
  return { timestampValue: value };
}

function readStringField(fields: Record<string, unknown> | undefined, key: string): string {
  const field = fields?.[key];
  if (!field || typeof field !== "object" || !("stringValue" in field)) return "";
  const value = (field as { stringValue?: unknown }).stringValue;
  return typeof value === "string" ? value : "";
}

function readIntegerField(fields: Record<string, unknown> | undefined, key: string): number {
  const field = fields?.[key];
  if (!field || typeof field !== "object") return 0;
  if ("integerValue" in field) {
    const value = Number((field as { integerValue?: unknown }).integerValue);
    return Number.isFinite(value) ? value : 0;
  }
  if ("doubleValue" in field) {
    const value = Number((field as { doubleValue?: unknown }).doubleValue);
    return Number.isFinite(value) ? value : 0;
  }
  return 0;
}

function documentIdFromName(name: unknown): string {
  if (typeof name !== "string") return "";
  const parts = name.split("/");
  return parts[parts.length - 1] ?? "";
}

function assertUid(uid: string): void {
  if (!UID_PATTERN.test(uid)) {
    throw new PushSubscriptionError(400, "invalid-uid", "ユーザーを確認できませんでした。");
  }
}

function readStartPhotoUrl(value: unknown): string {
  if (typeof value !== "string") return "";
  const url = value.trim();
  if (!url.startsWith(R2_PUBLIC_PREFIX) || url.length > 2048) return "";
  return url;
}

export function parseQuestReminderInput(body: unknown): {
  questId: string;
  questName: string;
  startTimestamp: number;
  startPhotoUrl: string;
} {
  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const questId = typeof record.questId === "string" ? record.questId.trim() : "";
  const questName = typeof record.questName === "string" ? record.questName.trim() : "";
  const startTimestamp =
    typeof record.startTimestamp === "number" ? Math.round(record.startTimestamp) : 0;
  const startPhotoUrl = readStartPhotoUrl(record.startPhotoUrl);
  const now = Date.now();
  if (
    !QUEST_ID_PATTERN.test(questId) ||
    !questName ||
    questName.length > MAX_QUEST_NAME_LENGTH ||
    startTimestamp <= 0 ||
    startTimestamp > now + 5 * 60 * 1000 ||
    now - startTimestamp > MAX_QUEST_DURATION_MS + 24 * 60 * 60 * 1000
  ) {
    throw new PushSubscriptionError(400, "invalid-quest", "進行中のクエストを確認できませんでした。");
  }
  return { questId, questName, startTimestamp, startPhotoUrl };
}

function readReminder(
  uid: string,
  fields: Record<string, unknown> | undefined,
): QuestReminderRecord | null {
  const questId = readStringField(fields, "questId");
  const questName = readStringField(fields, "questName");
  const startTimestamp = readIntegerField(fields, "startTimestamp");
  const startPhotoUrl = readStartPhotoUrl(readStringField(fields, "startPhotoUrl"));
  if (!UID_PATTERN.test(uid) || !QUEST_ID_PATTERN.test(questId) || !questName || startTimestamp <= 0) {
    return null;
  }
  return { uid, questId, questName, startTimestamp, startPhotoUrl };
}

export async function saveQuestReminder(
  uid: string,
  input: { questId: string; questName: string; startTimestamp: number; startPhotoUrl: string },
): Promise<void> {
  assertUid(uid);
  try {
    await pushStorePatch(`questReminders/${uid}`, {
      uid: stringField(uid),
      questId: stringField(input.questId),
      questName: stringField(input.questName),
      startTimestamp: integerField(input.startTimestamp),
      startPhotoUrl: stringField(input.startPhotoUrl),
      updatedAt: timestampField(new Date().toISOString()),
    });
  } catch (error) {
    if (error instanceof ServerConfigError) throw error;
    throw new PushSubscriptionError(500, "reminder-write-failed", "確認通知の準備ができませんでした。");
  }
}

export async function deleteQuestReminder(uid: string): Promise<void> {
  assertUid(uid);
  const result = await pushStoreDelete(`questReminders/${uid}`);
  if (result === "failed") {
    throw new PushSubscriptionError(500, "reminder-delete-failed", "確認通知を止められませんでした。");
  }
}

export async function listQuestReminders(): Promise<QuestReminderRecord[]> {
  const documents = await pushStoreList("questReminders");
  const reminders: QuestReminderRecord[] = [];
  for (const document of documents) {
    const uid = documentIdFromName(document.name);
    const reminder = readReminder(uid, document.fields);
    if (reminder) reminders.push(reminder);
  }
  return reminders;
}

export async function readQuestReminder(uid: string): Promise<QuestReminderRecord | null> {
  assertUid(uid);
  const document = await pushStoreGet(`questReminders/${uid}`);
  if (!document) return null;
  return readReminder(uid, document.fields);
}

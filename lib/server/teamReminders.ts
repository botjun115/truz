import "server-only";

import { teamCompletionDocId, teamDayDocId } from "@/lib/firebase/collections";
import { tokyoDateParts } from "@/lib/questCheckin";
import { teamSetterId, tokyoDayNumber } from "@/lib/teamDays";
import {
  TEAM_NOTICE_ACTOR_ID,
  TEAM_NOTICE_ACTOR_NAME,
  teamGoalRemindNotificationId,
  teamRemindNotificationId,
  teamRemindSelfNotificationId,
  writeTeamServerNotification,
} from "@/lib/server/teamNotifications";
import { cleanupExpiredTeamCompletions } from "@/lib/server/teamCompletionCleanup";
import { applyTeamLevelForMorning } from "@/lib/server/teamLevel";
import {
  pushStoreGet,
  pushStoreList,
  type PushFirestoreDocument,
} from "@/lib/server/pushFirestore";

export const TEAM_REMINDER_SLOTS = ["0700", "1200", "2000"] as const;
export type TeamReminderSlot = (typeof TEAM_REMINDER_SLOTS)[number];

const SLOT_HOURS: Record<TeamReminderSlot, number> = {
  "0700": 7,
  "1200": 12,
  "2000": 20,
};

export function isTeamReminderSlot(value: unknown): value is TeamReminderSlot {
  return typeof value === "string" && TEAM_REMINDER_SLOTS.includes(value as TeamReminderSlot);
}

export function teamReminderSlotMatchesHour(slot: TeamReminderSlot, hour: number): boolean {
  const slotHour = SLOT_HOURS[slot];
  return hour === slotHour || hour === slotHour + 1;
}

function readStringField(document: PushFirestoreDocument | null, field: string): string {
  const value = document?.fields?.[field];
  if (!value || typeof value !== "object" || !("stringValue" in value)) return "";
  const stringValue = (value as { stringValue?: unknown }).stringValue;
  return typeof stringValue === "string" ? stringValue : "";
}

function readStringList(document: PushFirestoreDocument | null, field: string): string[] {
  const value = document?.fields?.[field];
  if (!value || typeof value !== "object" || !("arrayValue" in value)) return [];
  const values = (value as { arrayValue?: { values?: unknown } }).arrayValue?.values;
  if (!Array.isArray(values)) return [];
  return values.flatMap((item) => {
    if (!item || typeof item !== "object" || !("stringValue" in item)) return [];
    const stringValue = (item as { stringValue?: unknown }).stringValue;
    return typeof stringValue === "string" && stringValue ? [stringValue] : [];
  });
}

function documentId(document: PushFirestoreDocument): string {
  const name = typeof document.name === "string" ? document.name : "";
  return name.split("/").pop() ?? "";
}

export async function sendTeamReminders(slot: TeamReminderSlot): Promise<{
  considered: number;
  created: number;
  skipped: number;
}> {
  const now = Date.now();
  const date = tokyoDateParts(now).yyyymmdd;
  const dayNumber = tokyoDayNumber(now);
  const teams = await pushStoreList("teams");
  let created = 0;
  let skipped = 0;

  for (const team of teams) {
    const teamId = documentId(team);
    const memberIds = readStringList(team, "memberIds");
    const memberOrder = readStringList(team, "memberOrder");
    if (!teamId || memberIds.length === 0) {
      skipped += 1;
      continue;
    }

    if (slot === "0700") {
      await applyTeamLevelForMorning({ teamId, memberIds, nowMs: now });
    }

    const day = await pushStoreGet(`teamDays/${teamDayDocId(teamId, date)}`);
    const goal = readStringField(day, "goal").trim();
    if (!goal) {
      if (slot !== "0700") {
        skipped += 1;
        continue;
      }
      const setterId = teamSetterId(memberOrder.length > 0 ? memberOrder : memberIds, dayNumber);
      if (!setterId || !memberIds.includes(setterId)) {
        skipped += 1;
        continue;
      }
      const write = await writeTeamServerNotification({
        recipientId: setterId,
        notificationId: teamGoalRemindNotificationId(teamId, date),
        type: "team_remind",
        actorId: TEAM_NOTICE_ACTOR_ID,
        actorName: TEAM_NOTICE_ACTOR_NAME,
        teamId,
        text: "今日の目標を決めてください",
      });
      if (write === "created") created += 1;
      continue;
    }

    const incomplete: string[] = [];
    for (const memberId of memberIds) {
      const completion = await pushStoreGet(
        `teamCompletions/${teamCompletionDocId(teamId, date, memberId)}`,
      );
      if (!completion) incomplete.push(memberId);
    }
    if (incomplete.length === 0) {
      skipped += 1;
      continue;
    }

    for (const memberId of memberIds) {
      const everyone = await writeTeamServerNotification({
        recipientId: memberId,
        notificationId: teamRemindNotificationId(teamId, date, slot),
        type: "team_remind",
        actorId: TEAM_NOTICE_ACTOR_ID,
        actorName: TEAM_NOTICE_ACTOR_NAME,
        teamId,
        text: "未達成のメンバーがいます",
      });
      if (everyone === "created") created += 1;
    }
    for (const memberId of incomplete) {
      const selfNotice = await writeTeamServerNotification({
        recipientId: memberId,
        notificationId: teamRemindSelfNotificationId(teamId, date, slot),
        type: "team_remind",
        actorId: TEAM_NOTICE_ACTOR_ID,
        actorName: TEAM_NOTICE_ACTOR_NAME,
        teamId,
        text: "まだ達成していません",
      });
      if (selfNotice === "created") created += 1;
    }
  }

  try {
    await cleanupExpiredTeamCompletions(now);
  } catch (error) {
    console.error(
      "[TRUZ] team completion cleanup failed:",
      error instanceof Error ? error.name : "unknown",
    );
  }

  return { considered: teams.length, created, skipped };
}

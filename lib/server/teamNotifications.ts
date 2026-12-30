import "server-only";

import { pushMessageForNotification } from "@/lib/server/pushMessage";
import { pushStoreCreate, pushStoreGet } from "@/lib/server/pushFirestore";
import {
  claimPushDelivery,
  deletePushSubscription,
  listPushSubscriptions,
  releasePushDelivery,
} from "@/lib/server/pushSubscriptions";
import { sendWebPush } from "@/lib/server/webPush";
import type { NotificationType } from "@/types/notification";

export const TEAM_NOTICE_ACTOR_ID = "truz";
export const TEAM_NOTICE_ACTOR_NAME = "Litras";

function stringField(value: string) {
  return { stringValue: value };
}

function booleanField(value: boolean) {
  return { booleanValue: value };
}

function timestampField(value: string) {
  return { timestampValue: value };
}

async function deliverTeamPush(
  uid: string,
  notificationId: string,
  createdAt: string,
  notification: {
    type: NotificationType;
    actorId: string;
    actorName: string;
    postId: string;
    text: string;
  },
): Promise<boolean> {
  const claimed = await claimPushDelivery(uid, notificationId, createdAt);
  if (!claimed) return false;

  const message = pushMessageForNotification(notificationId, notification);
  const subscriptions = await listPushSubscriptions(uid);
  let delivered = 0;
  for (const subscription of subscriptions) {
    const result = await sendWebPush(subscription, JSON.stringify(message));
    if (result.expired) {
      await deletePushSubscription(uid, subscription.endpoint, subscription.subscriptionId);
      continue;
    }
    if (result.statusCode >= 200 && result.statusCode < 300) {
      delivered += 1;
    }
  }
  if (delivered === 0) {
    await releasePushDelivery(uid, notificationId, createdAt);
  }
  return delivered > 0;
}

export async function writeTeamServerNotification(input: {
  recipientId: string;
  notificationId: string;
  type: NotificationType;
  actorId: string;
  actorName: string;
  teamId: string;
  text: string;
}): Promise<"created" | "exists"> {
  const path = `users/${input.recipientId}/notifications/${input.notificationId}`;
  const existing = await pushStoreGet(path);
  if (existing) return "exists";

  const createdAt = new Date().toISOString();
  const actorName = input.actorName.trim().slice(0, 30) || TEAM_NOTICE_ACTOR_NAME;
  const text = input.text.trim().slice(0, 500);
  const write = await pushStoreCreate(`users/${input.recipientId}/notifications`, input.notificationId, {
    type: stringField(input.type),
    actorId: stringField(input.actorId),
    actorName: stringField(actorName),
    postId: stringField(input.teamId),
    text: stringField(text),
    read: booleanField(false),
    createdAt: timestampField(createdAt),
  });
  if (write !== "created") return "exists";

  await deliverTeamPush(input.recipientId, input.notificationId, createdAt, {
    type: input.type,
    actorId: input.actorId,
    actorName,
    postId: input.teamId,
    text,
  });
  return "created";
}

export function teamCompleteNotificationId(teamId: string, date: string, completerUid: string): string {
  return `team_complete_${teamId}_${date}_${completerUid}`.slice(0, 256);
}

export function teamRemindNotificationId(teamId: string, date: string, slot: string): string {
  return `team_remind_${teamId}_${date}_${slot}`.slice(0, 256);
}

export function teamRemindSelfNotificationId(teamId: string, date: string, slot: string): string {
  return `team_remind_self_${teamId}_${date}_${slot}`.slice(0, 256);
}

export function teamGoalRemindNotificationId(teamId: string, date: string): string {
  return `team_remind_goal_${teamId}_${date}`.slice(0, 256);
}

export function teamCompleteMessage(actorName: string, goal: string): string {
  return `${actorName}さんが『${goal}』を達成しました`;
}

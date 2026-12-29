import "server-only";

import { MAX_QUEST_DURATION_MS } from "@/constants/config";
import {
  QUEST_CHECKIN_ACTOR_ID,
  QUEST_CHECKIN_ACTOR_NAME,
  questCheckinMessage,
  questCheckinNotificationId,
  tokyoDateParts,
  tokyoSlotTimestamp,
  type QuestCheckinSlot,
} from "@/lib/questCheckin";
import { pushMessageForNotification } from "@/lib/server/pushMessage";
import { pushStoreCreate, pushStoreGet } from "@/lib/server/pushFirestore";
import {
  claimPushDelivery,
  deletePushSubscription,
  listPushSubscriptions,
  releasePushDelivery,
} from "@/lib/server/pushSubscriptions";
import { deleteQuestReminder, listQuestReminders } from "@/lib/server/questReminders";
import { sendWebPush } from "@/lib/server/webPush";

function stringField(value: string) {
  return { stringValue: value };
}

function booleanField(value: boolean) {
  return { booleanValue: value };
}

function timestampField(value: string) {
  return { timestampValue: value };
}

async function deliverCheckinPush(
  uid: string,
  notificationId: string,
  createdAt: string,
  text: string,
  imageUrl: string,
): Promise<boolean> {
  const claimed = await claimPushDelivery(uid, notificationId, createdAt);
  if (!claimed) return false;

  const message = pushMessageForNotification(
    notificationId,
    {
      type: "quest_checkin",
      actorId: QUEST_CHECKIN_ACTOR_ID,
      actorName: QUEST_CHECKIN_ACTOR_NAME,
      postId: "",
      text,
    },
    imageUrl,
  );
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

export async function sendQuestCheckins(slot: QuestCheckinSlot): Promise<{
  considered: number;
  created: number;
  pushed: number;
  expired: number;
}> {
  const now = Date.now();
  const { yyyymmdd } = tokyoDateParts(now);
  const slotAt = tokyoSlotTimestamp(now, slot);
  const text = questCheckinMessage(slot);
  const reminders = await listQuestReminders();
  let created = 0;
  let pushed = 0;
  let expired = 0;

  for (const reminder of reminders) {
    if (now - reminder.startTimestamp > MAX_QUEST_DURATION_MS) {
      await deleteQuestReminder(reminder.uid);
      expired += 1;
      continue;
    }
    if (reminder.startTimestamp > slotAt) continue;

    const notificationId = questCheckinNotificationId(reminder.questId, yyyymmdd, slot);
    const path = `users/${reminder.uid}/notifications/${notificationId}`;
    const existing = await pushStoreGet(path);
    if (existing) continue;

    const createdAt = new Date().toISOString();
    const write = await pushStoreCreate(`users/${reminder.uid}/notifications`, notificationId, {
      type: stringField("quest_checkin"),
      actorId: stringField(QUEST_CHECKIN_ACTOR_ID),
      actorName: stringField(QUEST_CHECKIN_ACTOR_NAME),
      postId: stringField(""),
      text: stringField(text),
      read: booleanField(false),
      createdAt: timestampField(createdAt),
    });
    if (write !== "created") continue;
    created += 1;
    if (await deliverCheckinPush(reminder.uid, notificationId, createdAt, text, reminder.startPhotoUrl)) {
      pushed += 1;
    }
  }

  return {
    considered: reminders.length,
    created,
    pushed,
    expired,
  };
}

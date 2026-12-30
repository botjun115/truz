import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from "firebase/firestore";
import { COLLECTIONS, userNotificationsPath } from "@/lib/firebase/collections";
import { requestPushDelivery } from "@/lib/push/deliver";
import { claimProfileName, isUsableProfileName } from "@/lib/uniqueName";
import type { AppNotification, NotificationType } from "@/types/notification";

const NOTIFICATION_TYPES: readonly NotificationType[] = [
  "comment",
  "follow",
  "follow_request",
  "follow_accepted",
  "like",
  "quest_checkin",
  "team_invite",
  "team_goal",
  "team_complete",
  "team_remind",
];

const PENDING_OPEN_KEY = "truz-pending-notification-open";
const DELETE_BATCH_LIMIT = 400;

export type NotificationOpenTarget =
  | { kind: "post"; targetId: string }
  | { kind: "profile"; targetId: string }
  | { kind: "home"; targetId: string }
  | { kind: "team"; targetId: string };

type PendingNotificationOpen = NotificationOpenTarget & {
  notificationId: string;
};

function notificationsCollection(db: Firestore, userId: string) {
  return collection(db, userNotificationsPath(userId));
}

function isNotificationType(value: unknown): value is NotificationType {
  return typeof value === "string" && NOTIFICATION_TYPES.includes(value as NotificationType);
}

function readCreatedAtMs(value: unknown): number {
  if (value && typeof value === "object" && "toMillis" in value) {
    const toMillis = (value as { toMillis?: unknown }).toMillis;
    if (typeof toMillis === "function") {
      const millis = toMillis.call(value);
      if (typeof millis === "number" && Number.isFinite(millis)) return millis;
    }
  }
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number" && Number.isFinite(value)) return value;
  return 0;
}

export function readNotification(
  id: string,
  data: Record<string, unknown>,
): AppNotification | null {
  if (!isNotificationType(data.type)) return null;
  if (typeof data.actorId !== "string" || !data.actorId) return null;
  const actorName =
    typeof data.actorName === "string" && data.actorName.trim()
      ? data.actorName.trim()
      : "ユーザー";
  return {
    id,
    type: data.type,
    actorId: data.actorId,
    actorName,
    postId: typeof data.postId === "string" ? data.postId : "",
    text: typeof data.text === "string" ? data.text : "",
    read: data.read === true,
    createdAt: readCreatedAtMs(data.createdAt),
  };
}

export function notificationMessage(notification: AppNotification): string {
  if (notification.type === "comment") {
    return "あなたの投稿にコメントしました";
  }
  if (notification.type === "like") {
    return "あなたの投稿にいいねしました";
  }
  if (notification.type === "follow") {
    return "フォローされました";
  }
  if (notification.type === "follow_request") {
    return "フォローリクエストが届きました";
  }
  if (notification.type === "quest_checkin") {
    return notification.text.trim() || "ちゃんとやってる？";
  }
  if (notification.type === "team_invite") {
    return notification.text.trim() || "チームに招待されました";
  }
  if (notification.type === "team_goal") {
    return notification.text.trim() || "今日の目標が決まりました";
  }
  if (notification.type === "team_complete" || notification.type === "team_remind") {
    return notification.text.trim() || "チームの通知があります";
  }
  return "フォローリクエストを承認しました";
}

export function notificationOpenTarget(
  notification: AppNotification,
): NotificationOpenTarget | null {
  if (notification.type === "comment" || notification.type === "like") {
    return notification.postId ? { kind: "post", targetId: notification.postId } : null;
  }
  if (notification.type === "quest_checkin") {
    return { kind: "home", targetId: "home" };
  }
  if (notification.type === "team_invite") {
    return { kind: "team", targetId: "list" };
  }
  if (
    notification.type === "team_goal" ||
    notification.type === "team_complete" ||
    notification.type === "team_remind"
  ) {
    return notification.postId ? { kind: "team", targetId: notification.postId } : { kind: "team", targetId: "list" };
  }
  return notification.actorId ? { kind: "profile", targetId: notification.actorId } : null;
}

async function writeNotification(
  db: Firestore,
  recipientId: string,
  notificationId: string | null,
  payload: {
    type: NotificationType;
    actorId: string;
    actorName: string;
    postId: string;
    text: string;
  },
): Promise<{ created: boolean; notificationId: string | null }> {
  if (!recipientId || !payload.actorId || recipientId === payload.actorId) {
    return { created: false, notificationId: null };
  }
  const actorName = payload.actorName.trim().slice(0, 30) || "ユーザー";
  if (isUsableProfileName(actorName)) {
    await claimProfileName(db, actorName, payload.actorId);
  }
  const data = {
    type: payload.type,
    actorId: payload.actorId,
    actorName,
    postId: payload.postId,
    text: payload.text.trim().slice(0, 500),
    read: false,
    createdAt: serverTimestamp(),
  };
  if (notificationId) {
    try {
      await setDoc(doc(db, userNotificationsPath(recipientId), notificationId), data);
    } catch (error) {
      const code =
        error && typeof error === "object" && "code" in error
          ? String((error as { code?: unknown }).code)
          : "";
      if (code === "permission-denied") {
        return { created: false, notificationId };
      }
      throw error;
    }
    return { created: true, notificationId };
  }
  const ref = doc(notificationsCollection(db, recipientId));
  await setDoc(ref, data);
  return { created: true, notificationId: ref.id };
}

async function deliverCreatedNotification(
  recipientId: string,
  result: { created: boolean; notificationId: string | null },
): Promise<void> {
  if (!result.created || !result.notificationId) return;
  await requestPushDelivery({
    recipientId,
    notificationId: result.notificationId,
  });
}

export async function notifyQuietly(
  task: () => Promise<void>,
): Promise<void> {
  try {
    await task();
  } catch (error) {
    console.error("[TRUZ] notification write failed:", error);
  }
}

export async function notifyComment(input: {
  db: Firestore;
  recipientId: string;
  actorId: string;
  actorName: string;
  postId: string;
  commentId: string;
  text: string;
}): Promise<void> {
  const result = await writeNotification(
    input.db,
    input.recipientId,
    input.commentId ? `comment_${input.commentId}` : null,
    {
      type: "comment",
      actorId: input.actorId,
      actorName: input.actorName,
      postId: input.postId,
      text: input.text,
    },
  );
  await deliverCreatedNotification(input.recipientId, result);
}

export async function notifyLike(input: {
  db: Firestore;
  recipientId: string;
  actorId: string;
  actorName: string;
  postId: string;
}): Promise<void> {
  const result = await writeNotification(
    input.db,
    input.recipientId,
    `like_${input.postId}_${input.actorId}`,
    {
      type: "like",
      actorId: input.actorId,
      actorName: input.actorName,
      postId: input.postId,
      text: "",
    },
  );
  await deliverCreatedNotification(input.recipientId, result);
}

export async function notifyFollow(input: {
  db: Firestore;
  recipientId: string;
  actorId: string;
  actorName: string;
}): Promise<void> {
  const result = await writeNotification(input.db, input.recipientId, `follow_${input.actorId}`, {
    type: "follow",
    actorId: input.actorId,
    actorName: input.actorName,
    postId: "",
    text: "",
  });
  await deliverCreatedNotification(input.recipientId, result);
}

export async function notifyFollowRequest(input: {
  db: Firestore;
  recipientId: string;
  actorId: string;
  actorName: string;
}): Promise<void> {
  const result = await writeNotification(
    input.db,
    input.recipientId,
    `follow_request_${input.actorId}`,
    {
      type: "follow_request",
      actorId: input.actorId,
      actorName: input.actorName,
      postId: "",
      text: "",
    },
  );
  await deliverCreatedNotification(input.recipientId, result);
}

export async function notifyFollowAccepted(input: {
  db: Firestore;
  recipientId: string;
  actorId: string;
  actorName: string;
}): Promise<void> {
  const result = await writeNotification(
    input.db,
    input.recipientId,
    `follow_accepted_${input.actorId}`,
    {
      type: "follow_accepted",
      actorId: input.actorId,
      actorName: input.actorName,
      postId: "",
      text: "",
    },
  );
  await deliverCreatedNotification(input.recipientId, result);
}

export async function notifyTeamInvite(input: {
  db: Firestore;
  recipientId: string;
  actorId: string;
  actorName: string;
  teamId: string;
  teamName: string;
}): Promise<void> {
  const teamName = input.teamName.trim().slice(0, 40) || "チーム";
  const result = await writeNotification(
    input.db,
    input.recipientId,
    `team_invite_${input.teamId}_${input.recipientId}`,
    {
      type: "team_invite",
      actorId: input.actorId,
      actorName: input.actorName,
      postId: input.teamId,
      text: `${teamName}に招待されました`,
    },
  );
  await deliverCreatedNotification(input.recipientId, result);
}

export async function notifyTeamGoal(input: {
  db: Firestore;
  recipientId: string;
  actorId: string;
  actorName: string;
  teamId: string;
  date: string;
  goal: string;
}): Promise<void> {
  const goal = input.goal.trim().slice(0, 40);
  const result = await writeNotification(
    input.db,
    input.recipientId,
    `team_goal_${input.teamId}_${input.date}`,
    {
      type: "team_goal",
      actorId: input.actorId,
      actorName: input.actorName,
      postId: input.teamId,
      text: goal ? `今日の目標は『${goal}』です` : "今日の目標が決まりました",
    },
  );
  await deliverCreatedNotification(input.recipientId, result);
}

export function subscribeNotifications(
  db: Firestore,
  userId: string,
  onChange: (notifications: AppNotification[]) => void,
  onError: () => void,
): Unsubscribe {
  return onSnapshot(
    query(notificationsCollection(db, userId), orderBy("createdAt", "desc")),
    (snapshot) => {
      const notifications: AppNotification[] = [];
      snapshot.forEach((notificationDoc) => {
        const mapped = readNotification(notificationDoc.id, notificationDoc.data());
        if (mapped) notifications.push(mapped);
      });
      onChange(notifications);
    },
    () => onError(),
  );
}

export async function markNotificationRead(
  db: Firestore,
  userId: string,
  notificationId: string,
): Promise<void> {
  await updateDoc(doc(db, userNotificationsPath(userId), notificationId), {
    read: true,
  });
}

export async function deleteNotification(
  db: Firestore,
  userId: string,
  notificationId: string,
): Promise<void> {
  await deleteDoc(doc(db, userNotificationsPath(userId), notificationId));
}

export async function deleteAllNotifications(
  db: Firestore,
  userId: string,
  notifications: AppNotification[],
): Promise<void> {
  for (let index = 0; index < notifications.length; index += DELETE_BATCH_LIMIT) {
    const chunk = notifications.slice(index, index + DELETE_BATCH_LIMIT);
    const batch = writeBatch(db);
    for (const notification of chunk) {
      batch.delete(doc(db, userNotificationsPath(userId), notification.id));
    }
    await batch.commit();
  }
}

export async function notificationDestinationExists(
  db: Firestore,
  notification: AppNotification,
): Promise<boolean> {
  const target = notificationOpenTarget(notification);
  if (!target) return false;
  if (target.kind === "profile" || target.kind === "home" || target.kind === "team") return true;
  const postSnap = await getDoc(doc(db, COLLECTIONS.feed, target.targetId));
  return postSnap.exists();
}

function readPendingNotificationOpen(): PendingNotificationOpen | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_OPEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingNotificationOpen>;
    if (
      typeof parsed.notificationId !== "string" ||
      !parsed.notificationId ||
      (parsed.kind !== "post" &&
        parsed.kind !== "profile" &&
        parsed.kind !== "home" &&
        parsed.kind !== "team") ||
      typeof parsed.targetId !== "string" ||
      !parsed.targetId
    ) {
      return null;
    }
    return {
      notificationId: parsed.notificationId,
      kind: parsed.kind,
      targetId: parsed.targetId,
    };
  } catch {
    return null;
  }
}

export function rememberPendingNotificationOpen(
  notificationId: string,
  target: NotificationOpenTarget,
): void {
  if (typeof window === "undefined") return;
  const pending: PendingNotificationOpen = {
    notificationId,
    kind: target.kind,
    targetId: target.targetId,
  };
  window.sessionStorage.setItem(PENDING_OPEN_KEY, JSON.stringify(pending));
}

export function clearPendingNotificationOpen(): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(PENDING_OPEN_KEY);
}

export async function markOpenedNotificationReadIfMatched(
  db: Firestore,
  userId: string,
  target: NotificationOpenTarget,
): Promise<void> {
  const pending = readPendingNotificationOpen();
  if (!pending) return;
  if (pending.kind !== target.kind || pending.targetId !== target.targetId) return;
  await markNotificationRead(db, userId, pending.notificationId);
  clearPendingNotificationOpen();
}

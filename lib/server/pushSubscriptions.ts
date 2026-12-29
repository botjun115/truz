import "server-only";

import { createHash } from "node:crypto";
import { ServerConfigError } from "@/lib/server/errors";
import {
  pushStoreCreate,
  pushStoreDelete,
  pushStoreGet,
  pushStoreList,
  pushStorePatch,
} from "@/lib/server/pushFirestore";

export interface PushSubscriptionInput {
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent: string;
}

export class PushSubscriptionError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "PushSubscriptionError";
    this.status = status;
    this.code = code;
  }
}

export function subscriptionIdForEndpoint(endpoint: string): string {
  return createHash("sha256").update(endpoint).digest("hex");
}

function assertSafeUid(uid: string): void {
  if (!/^[A-Za-z0-9:_-]{1,128}$/.test(uid)) {
    throw new PushSubscriptionError(400, "invalid-uid", "ユーザーを確認できませんでした。");
  }
}

function stringField(value: string) {
  return { stringValue: value };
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

function readTimestampField(fields: Record<string, unknown> | undefined, key: string): string {
  const field = fields?.[key];
  if (!field || typeof field !== "object" || !("timestampValue" in field)) return "";
  const value = (field as { timestampValue?: unknown }).timestampValue;
  return typeof value === "string" ? value : "";
}

function documentIdFromName(name: unknown): string {
  if (typeof name !== "string") return "";
  const parts = name.split("/");
  return parts[parts.length - 1] ?? "";
}

async function getDocument(path: string) {
  try {
    return await pushStoreGet(path);
  } catch (error) {
    if (error instanceof ServerConfigError) throw error;
    throw new PushSubscriptionError(500, "store-read-failed", "購読情報を確認できませんでした。");
  }
}

export async function savePushSubscription(
  uid: string,
  input: PushSubscriptionInput,
): Promise<{ subscriptionId: string }> {
  assertSafeUid(uid);

  const subscriptionId = subscriptionIdForEndpoint(input.endpoint);
  const path = `users/${uid}/pushSubscriptions/${subscriptionId}`;
  const existing = await getDocument(path);
  const createdAt =
    readTimestampField(existing?.fields, "createdAt") || new Date().toISOString();

  const siblings = await pushStoreList(`users/${uid}/pushSubscriptions`);
  await Promise.all(
    siblings.map(async (document) => {
      const otherId = documentIdFromName(document.name);
      if (!otherId || otherId === subscriptionId) return;
      if (readStringField(document.fields, "endpoint") !== input.endpoint) return;
      await deletePushSubscription(uid, input.endpoint, otherId);
    }),
  );

  try {
    await pushStorePatch(path, {
      endpoint: stringField(input.endpoint),
      p256dh: stringField(input.p256dh),
      auth: stringField(input.auth),
      userAgent: stringField(input.userAgent),
      createdAt: timestampField(createdAt),
    });
  } catch (error) {
    if (error instanceof ServerConfigError) throw error;
    throw new PushSubscriptionError(500, "store-write-failed", "購読情報を保存できませんでした。");
  }
  return { subscriptionId };
}

export async function deletePushSubscription(
  uid: string,
  endpoint: string,
  subscriptionId = subscriptionIdForEndpoint(endpoint),
): Promise<void> {
  assertSafeUid(uid);
  const result = await pushStoreDelete(`users/${uid}/pushSubscriptions/${subscriptionId}`);
  if (result === "failed") {
    throw new PushSubscriptionError(500, "store-delete-failed", "購読情報を削除できませんでした。");
  }
}

export interface StoredPushSubscription {
  subscriptionId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export async function listPushSubscriptions(uid: string): Promise<StoredPushSubscription[]> {
  assertSafeUid(uid);
  const documents = await pushStoreList(`users/${uid}/pushSubscriptions`);
  const subscriptions: StoredPushSubscription[] = [];
  for (const document of documents) {
    const endpoint = readStringField(document.fields, "endpoint");
    const p256dh = readStringField(document.fields, "p256dh");
    const auth = readStringField(document.fields, "auth");
    const subscriptionId = documentIdFromName(document.name);
    if (!subscriptionId || !endpoint || !p256dh || !auth) continue;
    subscriptions.push({ subscriptionId, endpoint, p256dh, auth });
  }
  return subscriptions;
}

function deliveryIdForNotification(notificationId: string, createdAt: string): string {
  return createHash("sha256")
    .update(`${notificationId}:${createdAt.trim() || "unknown"}`)
    .digest("hex");
}

export async function readStoredNotification(
  uid: string,
  notificationId: string,
): Promise<{
  type: string;
  actorId: string;
  actorName: string;
  postId: string;
  text: string;
  createdAt: string;
} | null> {
  assertSafeUid(uid);
  if (!/^[A-Za-z0-9_-]{1,256}$/.test(notificationId)) return null;
  const document = await getDocument(`users/${uid}/notifications/${notificationId}`);
  if (!document) return null;
  const actorId = readStringField(document.fields, "actorId");
  const type = readStringField(document.fields, "type");
  if (!actorId || !type) return null;
  return {
    type,
    actorId,
    actorName: readStringField(document.fields, "actorName") || "ユーザー",
    postId: readStringField(document.fields, "postId"),
    text: readStringField(document.fields, "text"),
    createdAt: readTimestampField(document.fields, "createdAt"),
  };
}

export async function claimPushDelivery(
  uid: string,
  notificationId: string,
  createdAt: string,
): Promise<boolean> {
  assertSafeUid(uid);
  if (!/^[A-Za-z0-9_-]{1,256}$/.test(notificationId)) {
    throw new PushSubscriptionError(400, "invalid-notification", "通知を確認できませんでした。");
  }
  const deliveryId = deliveryIdForNotification(notificationId, createdAt);
  try {
    const result = await pushStoreCreate(`users/${uid}/pushDeliveries`, deliveryId, {
      notificationId: stringField(notificationId),
      createdAt: timestampField(new Date().toISOString()),
    });
    return result === "created";
  } catch (error) {
    if (error instanceof ServerConfigError) throw error;
    throw new PushSubscriptionError(500, "delivery-claim-failed", "通知の送信状態を記録できませんでした。");
  }
}

export async function releasePushDelivery(
  uid: string,
  notificationId: string,
  createdAt: string,
): Promise<void> {
  assertSafeUid(uid);
  await pushStoreDelete(
    `users/${uid}/pushDeliveries/${deliveryIdForNotification(notificationId, createdAt)}`,
  );
}

export async function hasPushSubscription(uid: string, endpoint: string): Promise<boolean> {
  assertSafeUid(uid);
  const document = await getDocument(
    `users/${uid}/pushSubscriptions/${subscriptionIdForEndpoint(endpoint)}`,
  );
  if (!document) return false;
  return readStringField(document.fields, "endpoint") === endpoint;
}

import { NextResponse } from "next/server";
import { ServerConfigError } from "@/lib/server/errors";
import { FirebaseTokenError } from "@/lib/server/firebaseIdToken";
import { relatedNotificationPhoto } from "@/lib/server/notificationPhoto";
import { pushMessageForNotification } from "@/lib/server/pushMessage";
import { verifyPushRequestUser } from "@/lib/server/pushAuth";
import {
  PushSubscriptionError,
  claimPushDelivery,
  deletePushSubscription,
  listPushSubscriptions,
  readStoredNotification,
  releasePushDelivery,
} from "@/lib/server/pushSubscriptions";
import { sendWebPush } from "@/lib/server/webPush";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function errorResponse(status: number, code: string, message: string) {
  return NextResponse.json({ code, message }, { status });
}

function readBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice("Bearer ".length).trim();
  if (!token || token.length > 8192 || token.split(".").length !== 3) return null;
  return token;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, "invalid-body", "リクエストの形式が正しくありません。");
  }

  try {
    const token = readBearerToken(request);
    if (!token) throw new FirebaseTokenError();
    const { uid } = await verifyPushRequestUser(token);
    const record = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    const recipientId = typeof record.recipientId === "string" ? record.recipientId.trim() : "";
    const notificationId =
      typeof record.notificationId === "string" ? record.notificationId.trim() : "";
    if (
      !/^[A-Za-z0-9:_-]{1,128}$/.test(recipientId) ||
      !/^[A-Za-z0-9_-]{1,256}$/.test(notificationId) ||
      recipientId === uid
    ) {
      return errorResponse(400, "invalid-target", "送信先を確認できませんでした。");
    }

    const notification = await readStoredNotification(recipientId, notificationId);
    if (!notification) {
      return errorResponse(404, "notification-missing", "通知が見つかりません。");
    }
    if (notification.actorId !== uid) {
      return errorResponse(403, "forbidden", "この通知は送信できません。");
    }

    const claimed = await claimPushDelivery(recipientId, notificationId, notification.createdAt);
    if (!claimed) {
      return NextResponse.json({ sent: false, reason: "already-sent" });
    }

    const imageUrl = await relatedNotificationPhoto({
      type: notification.type,
      actorId: notification.actorId,
      postId: notification.postId,
      recipientId,
    });
    const message = pushMessageForNotification(notificationId, notification, imageUrl);
    const subscriptions = await listPushSubscriptions(recipientId);
    let delivered = 0;
    let removed = 0;
    for (const subscription of subscriptions) {
      const result = await sendWebPush(
        subscription,
        JSON.stringify(message),
      );
      if (result.expired) {
        await deletePushSubscription(recipientId, subscription.endpoint, subscription.subscriptionId);
        removed += 1;
        continue;
      }
      if (result.statusCode >= 200 && result.statusCode < 300) {
        delivered += 1;
      }
    }
    if (delivered === 0) {
      await releasePushDelivery(recipientId, notificationId, notification.createdAt);
    }
    return NextResponse.json({ sent: delivered > 0, delivered, removed });
  } catch (error) {
    if (error instanceof FirebaseTokenError) {
      return errorResponse(401, "unauthorized", "ログインが必要です。");
    }
    if (error instanceof PushSubscriptionError) {
      return errorResponse(error.status, error.code, error.message);
    }
    if (error instanceof ServerConfigError) {
      return errorResponse(503, error.code, "プッシュ通知の送信設定が完了していません。");
    }
    console.error("[TRUZ] push send failed:", error instanceof Error ? error.name : "unknown");
    return errorResponse(500, "push-send-failed", "プッシュ通知を送信できませんでした。");
  }
}

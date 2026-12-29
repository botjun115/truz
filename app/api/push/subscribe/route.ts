import { NextResponse } from "next/server";
import { ServerConfigError } from "@/lib/server/errors";
import { FirebaseTokenError } from "@/lib/server/firebaseIdToken";
import { verifyPushRequestUser } from "@/lib/server/pushAuth";
import {
  PushSubscriptionError,
  deletePushSubscription,
  hasPushSubscription,
  savePushSubscription,
} from "@/lib/server/pushSubscriptions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ENDPOINT_MAX = 2048;
const KEY_MAX = 512;
const USER_AGENT_MAX = 512;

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

function readUserAgent(request: Request): string {
  return (request.headers.get("user-agent") ?? "").trim().slice(0, USER_AGENT_MAX);
}

function parseSubscriptionBody(body: unknown): {
  endpoint: string;
  p256dh: string;
  auth: string;
} {
  if (!body || typeof body !== "object") {
    throw new PushSubscriptionError(400, "invalid-body", "リクエストの形式が正しくありません。");
  }
  const record = body as Record<string, unknown>;
  const keys =
    record.keys && typeof record.keys === "object"
      ? (record.keys as Record<string, unknown>)
      : null;
  const endpoint = typeof record.endpoint === "string" ? record.endpoint.trim() : "";
  const p256dh =
    typeof record.p256dh === "string"
      ? record.p256dh.trim()
      : typeof keys?.p256dh === "string"
        ? keys.p256dh.trim()
        : "";
  const auth =
    typeof record.auth === "string"
      ? record.auth.trim()
      : typeof keys?.auth === "string"
        ? keys.auth.trim()
        : "";

  if (!endpoint.startsWith("https://") || endpoint.length > ENDPOINT_MAX) {
    throw new PushSubscriptionError(400, "invalid-endpoint", "購読情報が正しくありません。");
  }
  if (!p256dh || p256dh.length > KEY_MAX || !auth || auth.length > KEY_MAX) {
    throw new PushSubscriptionError(400, "invalid-keys", "購読情報が正しくありません。");
  }
  return { endpoint, p256dh, auth };
}

function parseEndpoint(value: unknown): string {
  const endpoint = typeof value === "string" ? value.trim() : "";
  if (!endpoint.startsWith("https://") || endpoint.length > ENDPOINT_MAX) {
    throw new PushSubscriptionError(400, "invalid-endpoint", "購読情報が正しくありません。");
  }
  return endpoint;
}

async function readUid(request: Request): Promise<string> {
  const token = readBearerToken(request);
  if (!token) {
    throw new FirebaseTokenError();
  }
  const { uid } = await verifyPushRequestUser(token);
  return uid;
}

function handleError(error: unknown) {
  if (error instanceof FirebaseTokenError) {
    return errorResponse(401, "unauthorized", "ログインが必要です。");
  }
  if (error instanceof PushSubscriptionError) {
    return errorResponse(error.status, error.code, error.message);
  }
  if (error instanceof ServerConfigError) {
    return errorResponse(
      503,
      error.code,
      "プッシュ通知の保存設定が完了していないため、有効にしていません。",
    );
  }
  console.error(
    "[TRUZ] push subscribe failed:",
    error instanceof Error ? error.name : "unknown",
  );
  return errorResponse(500, "push-subscribe-failed", "購読情報を処理できませんでした。");
}

export async function GET(request: Request) {
  try {
    const uid = await readUid(request);
    const endpoint = parseEndpoint(new URL(request.url).searchParams.get("endpoint"));
    const saved = await hasPushSubscription(uid, endpoint);
    return NextResponse.json({ saved });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, "invalid-body", "リクエストの形式が正しくありません。");
  }

  try {
    const uid = await readUid(request);
    const subscription = parseSubscriptionBody(body);
    const saved = await savePushSubscription(uid, {
      ...subscription,
      userAgent: readUserAgent(request),
    });
    return NextResponse.json({ saved: true, subscriptionId: saved.subscriptionId });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, "invalid-body", "リクエストの形式が正しくありません。");
  }

  try {
    const uid = await readUid(request);
    const endpoint =
      body && typeof body === "object" && "endpoint" in body
        ? parseEndpoint((body as { endpoint?: unknown }).endpoint)
        : parseSubscriptionBody(body).endpoint;
    await deletePushSubscription(uid, endpoint);
    return NextResponse.json({ saved: false });
  } catch (error) {
    return handleError(error);
  }
}

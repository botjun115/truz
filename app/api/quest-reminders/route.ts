import { NextResponse } from "next/server";
import { ServerConfigError } from "@/lib/server/errors";
import { FirebaseTokenError } from "@/lib/server/firebaseIdToken";
import { verifyPushRequestUser } from "@/lib/server/pushAuth";
import { PushSubscriptionError } from "@/lib/server/pushSubscriptions";
import {
  deleteQuestReminder,
  parseQuestReminderInput,
  saveQuestReminder,
} from "@/lib/server/questReminders";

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

async function requireUser(request: Request): Promise<string> {
  const token = readBearerToken(request);
  if (!token) throw new FirebaseTokenError();
  const { uid } = await verifyPushRequestUser(token);
  return uid;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, "invalid-body", "リクエストの形式が正しくありません。");
  }

  try {
    const uid = await requireUser(request);
    const input = parseQuestReminderInput(body);
    await saveQuestReminder(uid, input);
    return NextResponse.json({ saved: true });
  } catch (error) {
    if (error instanceof FirebaseTokenError) {
      return errorResponse(401, "unauthorized", "ログインが必要です。");
    }
    if (error instanceof PushSubscriptionError) {
      return errorResponse(error.status, error.code, error.message);
    }
    if (error instanceof ServerConfigError) {
      return errorResponse(503, error.code, "確認通知の準備が完了していません。");
    }
    console.error("[TRUZ] quest reminder save failed:", error instanceof Error ? error.name : "unknown");
    return errorResponse(500, "reminder-save-failed", "確認通知の準備ができませんでした。");
  }
}

export async function DELETE(request: Request) {
  try {
    const uid = await requireUser(request);
    await deleteQuestReminder(uid);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    if (error instanceof FirebaseTokenError) {
      return errorResponse(401, "unauthorized", "ログインが必要です。");
    }
    if (error instanceof PushSubscriptionError) {
      return errorResponse(error.status, error.code, error.message);
    }
    if (error instanceof ServerConfigError) {
      return errorResponse(503, error.code, "確認通知の準備が完了していません。");
    }
    console.error("[TRUZ] quest reminder delete failed:", error instanceof Error ? error.name : "unknown");
    return errorResponse(500, "reminder-delete-failed", "確認通知を止められませんでした。");
  }
}

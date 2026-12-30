import { NextResponse } from "next/server";
import { ServerConfigError } from "@/lib/server/errors";
import { FirebaseTokenError } from "@/lib/server/firebaseIdToken";
import { verifyPushRequestUser } from "@/lib/server/pushAuth";
import { TeamCompleteError, completeTeamProof } from "@/lib/server/teamComplete";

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
  const token = readBearerToken(request);
  if (!token) {
    return errorResponse(401, "unauthorized", "ログインが必要です。");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, "invalid-body", "リクエストの形式が正しくありません。");
  }

  if (!body || typeof body !== "object") {
    return errorResponse(400, "invalid-body", "リクエストの形式が正しくありません。");
  }

  try {
    const { uid } = await verifyPushRequestUser(token);
    const record = body as Record<string, unknown>;
    const result = await completeTeamProof({
      uid,
      teamId: record.teamId,
      videoUrl: record.videoUrl,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof TeamCompleteError) {
      return errorResponse(error.status, error.code, error.message);
    }
    if (error instanceof FirebaseTokenError) {
      return errorResponse(401, "unauthorized", "ログインが必要です。");
    }
    if (error instanceof ServerConfigError) {
      console.error("[TRUZ] team complete config:", error.code);
      return errorResponse(503, error.code, "達成の保存設定が完了していません。");
    }
    console.error(
      "[TRUZ] team complete failed:",
      error instanceof Error ? error.name : "unknown",
    );
    return errorResponse(500, "team-complete-failed", "達成を保存できませんでした。");
  }
}

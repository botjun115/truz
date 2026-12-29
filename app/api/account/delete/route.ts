import { NextResponse } from "next/server";
import { deleteOwnAccount } from "@/lib/server/accountDelete";
import { ServerConfigError } from "@/lib/server/errors";
import { FirebaseTokenError } from "@/lib/server/firebaseIdToken";
import { verifyPushRequestUser } from "@/lib/server/pushAuth";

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
  try {
    const token = readBearerToken(request);
    if (!token) throw new FirebaseTokenError();
    const { uid } = await verifyPushRequestUser(token);
    await deleteOwnAccount(uid);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof FirebaseTokenError) {
      return errorResponse(401, "unauthorized", "ログインが必要です。");
    }
    if (error instanceof ServerConfigError) {
      return errorResponse(503, error.code, "アカウントを削除できませんでした。");
    }
    console.error(
      "[TRUZ] account delete failed:",
      error instanceof Error ? error.name : "unknown",
    );
    return errorResponse(500, "account-delete-failed", "アカウントを削除できませんでした。");
  }
}

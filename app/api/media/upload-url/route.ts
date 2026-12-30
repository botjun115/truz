import { NextResponse } from "next/server";
import {
  UPLOAD_URL_TTL_SECONDS,
  UploadValidationError,
  buildObjectKey,
  parseUploadRequest,
  type PresignedUploadResponse,
} from "@/lib/media/uploadPolicy";
import { ServerConfigError } from "@/lib/server/errors";
import { FirebaseTokenError } from "@/lib/server/firebaseIdToken";
import { verifyPushRequestUser } from "@/lib/server/pushAuth";
import { createPresignedUpload, publicObjectUrl } from "@/lib/server/r2";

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

  let uploadKind: "photo" | "video" | null = null;
  try {
    const upload = parseUploadRequest(body);
    uploadKind = upload.kind;
    const { uid } = await verifyPushRequestUser(token);
    const key = buildObjectKey(uid, upload);
    const publicUrl = publicObjectUrl(key);
    const uploadUrl = await createPresignedUpload({
      key,
      contentType: upload.contentType,
      size: upload.size,
      expiresInSeconds: UPLOAD_URL_TTL_SECONDS,
    });

    const response: PresignedUploadResponse = {
      key,
      uploadUrl,
      publicUrl,
      method: "PUT",
      headers: { "Content-Type": upload.contentType },
      expiresInSeconds: UPLOAD_URL_TTL_SECONDS,
      expiresAt: new Date(Date.now() + UPLOAD_URL_TTL_SECONDS * 1000).toISOString(),
    };
    return NextResponse.json(response);
  } catch (error) {
    if (error instanceof UploadValidationError) {
      const status = error.code === "unsupported-media-type" ? 415 : 400;
      return errorResponse(status, error.code, error.message);
    }
    if (error instanceof FirebaseTokenError) {
      return errorResponse(401, "unauthorized", "ログインが必要です。");
    }
    if (error instanceof ServerConfigError) {
      console.error("[TRUZ] media upload config:", error.code);
      const message =
        error.code === "public-url-not-configured"
          ? uploadKind === "video"
            ? "動画の公開URLが設定されていません。"
            : "写真の公開URLが設定されていません。"
          : "アップロードの設定が完了していません。";
      return errorResponse(503, error.code, message);
    }
    console.error(
      "[TRUZ] media upload url failed:",
      error instanceof Error ? error.name : "unknown",
    );
    return errorResponse(500, "upload-url-failed", "アップロードURLを発行できませんでした。");
  }
}

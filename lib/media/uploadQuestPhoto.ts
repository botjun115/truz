export interface UploadedQuestPhoto {
  key: string;
  publicUrl: string;
}

interface UploadUrlPayload {
  key: string;
  uploadUrl: string;
  publicUrl: string;
  method: "PUT";
  headers: {
    "Content-Type": string;
  };
}

function errorMessage(payload: unknown, fallback: string): string {
  if (typeof payload !== "object" || payload === null) return fallback;
  const message = (payload as Record<string, unknown>).message;
  return typeof message === "string" && message.trim() ? message : fallback;
}

function readUploadPayload(payload: unknown): UploadUrlPayload {
  if (typeof payload !== "object" || payload === null) {
    throw new Error("アップロードURLを発行できませんでした。");
  }
  const record = payload as Record<string, unknown>;
  const headers = record.headers;
  const contentType =
    typeof headers === "object" && headers !== null
      ? (headers as Record<string, unknown>)["Content-Type"]
      : null;
  if (
    record.method !== "PUT" ||
    typeof record.key !== "string" ||
    typeof record.uploadUrl !== "string" ||
    !record.uploadUrl.startsWith("https://") ||
    typeof record.publicUrl !== "string" ||
    !record.publicUrl.startsWith("https://") ||
    typeof contentType !== "string"
  ) {
    throw new Error("写真の公開URLが設定されていません。");
  }
  return {
    key: record.key,
    uploadUrl: record.uploadUrl,
    publicUrl: record.publicUrl,
    method: "PUT",
    headers: { "Content-Type": contentType },
  };
}

export async function uploadQuestPhoto(input: {
  file: Blob;
  contentType: string;
  idToken: string;
}): Promise<UploadedQuestPhoto> {
  const response = await fetch("/api/media/upload-url", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.idToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      kind: "photo",
      contentType: input.contentType,
      size: input.file.size,
    }),
  });

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(errorMessage(payload, "アップロードURLを発行できませんでした。"));
  }

  const upload = readUploadPayload(payload);
  const putResponse = await fetch(upload.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": upload.headers["Content-Type"] },
    body: input.file,
  });
  if (!putResponse.ok) {
    throw new Error("写真を保存できませんでした。");
  }

  return { key: upload.key, publicUrl: upload.publicUrl };
}

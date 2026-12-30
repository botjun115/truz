export interface UploadedQuestPhoto {
  key: string;
  publicUrl: string;
}

export type QuestPhotoUploadStage = "upload-url" | "put";

export class QuestPhotoUploadError extends Error {
  readonly stage: QuestPhotoUploadStage;
  readonly status: number | null;
  readonly detail: string;

  constructor(input: {
    stage: QuestPhotoUploadStage;
    message: string;
    status?: number | null;
    detail?: string;
  }) {
    super(input.message);
    this.name = "QuestPhotoUploadError";
    this.stage = input.stage;
    this.status = input.status ?? null;
    this.detail = input.detail ?? input.message;
  }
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

function isNetworkFetchError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const message = error.message.trim();
  return (
    error.name === "TypeError" &&
    (message === "Load failed" ||
      message === "Failed to fetch" ||
      message === "NetworkError when attempting to fetch resource." ||
      message.toLowerCase().includes("fetch"))
  );
}

function networkDetail(error: unknown): string {
  if (error instanceof Error) {
    return `${error.name}: ${error.message}`;
  }
  return "unknown network error";
}

function uploadWording(kind: "photo" | "video") {
  return kind === "video"
    ? {
        publicUrl: "動画の公開URLが設定されていません。",
        putNetwork: "動画を保存先へ送信できませんでした。通信状態を確認して、もう一度お試しください。",
        putFailed: "動画を保存できませんでした。",
        putRejected: "動画を保存先へ送信できませんでした。",
      }
    : {
        publicUrl: "写真の公開URLが設定されていません。",
        putNetwork: "写真を保存先へ送信できませんでした。通信状態を確認して、もう一度お試しください。",
        putFailed: "写真を保存できませんでした。",
        putRejected: "写真を保存先へ送信できませんでした。",
      };
}

function readUploadPayload(payload: unknown, kind: "photo" | "video"): UploadUrlPayload {
  if (typeof payload !== "object" || payload === null) {
    throw new QuestPhotoUploadError({
      stage: "upload-url",
      message: "アップロードURLを発行できませんでした。",
      detail: "upload-url payload is empty",
    });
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
    throw new QuestPhotoUploadError({
      stage: "upload-url",
      message: uploadWording(kind).publicUrl,
      detail: "upload-url payload is invalid",
    });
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
  kind?: "photo" | "video";
}): Promise<UploadedQuestPhoto> {
  let response: Response;
  try {
    response = await fetch("/api/media/upload-url", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.idToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        kind: input.kind ?? "photo",
        contentType: input.contentType,
        size: input.file.size,
      }),
    });
  } catch (error) {
    throw new QuestPhotoUploadError({
      stage: "upload-url",
      message: isNetworkFetchError(error)
        ? "アップロードURLの取得に失敗しました。通信状態を確認して、もう一度お試しください。"
        : "アップロードURLを発行できませんでした。",
      detail: networkDetail(error),
    });
  }

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const apiMessage = errorMessage(payload, "アップロードURLを発行できませんでした。");
    throw new QuestPhotoUploadError({
      stage: "upload-url",
      status: response.status,
      message: `アップロードURLを取得できませんでした。${apiMessage}`,
      detail: apiMessage,
    });
  }

  const kind = input.kind ?? "photo";
  const wording = uploadWording(kind);
  const upload = readUploadPayload(payload, kind);
  let putResponse: Response;
  try {
    putResponse = await fetch(upload.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": upload.headers["Content-Type"] },
      body: input.file,
    });
  } catch (error) {
    throw new QuestPhotoUploadError({
      stage: "put",
      message: isNetworkFetchError(error) ? wording.putNetwork : wording.putFailed,
      detail: networkDetail(error),
    });
  }

  if (!putResponse.ok) {
    throw new QuestPhotoUploadError({
      stage: "put",
      status: putResponse.status,
      message: wording.putRejected,
      detail: `PUT ${putResponse.status} ${putResponse.statusText}`.trim(),
    });
  }

  return { key: upload.key, publicUrl: upload.publicUrl };
}

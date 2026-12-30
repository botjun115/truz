export const UPLOAD_URL_TTL_SECONDS = 120;
export const PHOTO_MAX_BYTES = 10 * 1024 * 1024;
export const VIDEO_MAX_BYTES = 100 * 1024 * 1024;

const PHOTO_CONTENT_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
} as const;

const VIDEO_CONTENT_TYPES = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
} as const;

export type UploadKind = "photo" | "video";
export type PhotoContentType = keyof typeof PHOTO_CONTENT_TYPES;
export type VideoContentType = keyof typeof VIDEO_CONTENT_TYPES;
export type UploadContentType = PhotoContentType | VideoContentType;

export function videoUploadContentType(value: string): VideoContentType | null {
  const contentType = value.toLowerCase().split(";", 1)[0]?.trim() ?? "";
  if (contentType in VIDEO_CONTENT_TYPES) return contentType as VideoContentType;
  return null;
}

export function videoUploadExtension(contentType: VideoContentType): string {
  return VIDEO_CONTENT_TYPES[contentType];
}

export interface ValidatedUpload {
  kind: UploadKind;
  contentType: UploadContentType;
  size: number;
  extension: string;
}

export interface PresignedUploadResponse {
  key: string;
  uploadUrl: string;
  publicUrl: string;
  method: "PUT";
  headers: {
    "Content-Type": string;
  };
  expiresInSeconds: number;
  expiresAt: string;
}

export class UploadValidationError extends Error {
  readonly code: "invalid-body" | "invalid-kind" | "unsupported-media-type" | "invalid-size" | "file-too-large";

  constructor(code: UploadValidationError["code"], message: string) {
    super(message);
    this.name = "UploadValidationError";
    this.code = code;
  }
}

function contentTypeOf(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.toLowerCase().split(";", 1)[0]?.trim() ?? "";
}

export function parseUploadRequest(body: unknown): ValidatedUpload {
  if (typeof body !== "object" || body === null) {
    throw new UploadValidationError("invalid-body", "リクエストの形式が正しくありません。");
  }

  const record = body as Record<string, unknown>;
  const kind = record.kind;
  if (kind !== "photo" && kind !== "video") {
    throw new UploadValidationError("invalid-kind", "写真か動画だけを投稿できます。");
  }

  const contentType = contentTypeOf(record.contentType);
  const extensions = kind === "photo" ? PHOTO_CONTENT_TYPES : VIDEO_CONTENT_TYPES;
  if (!(contentType in extensions)) {
    throw new UploadValidationError("unsupported-media-type", "このファイル形式は投稿できません。");
  }

  const size = record.size;
  if (typeof size !== "number" || !Number.isInteger(size) || size < 1) {
    throw new UploadValidationError("invalid-size", "ファイルサイズが正しくありません。");
  }

  const maxBytes = kind === "photo" ? PHOTO_MAX_BYTES : VIDEO_MAX_BYTES;
  if (size > maxBytes) {
    throw new UploadValidationError("file-too-large", "ファイルサイズが上限を超えています。");
  }

  return {
    kind,
    contentType: contentType as UploadContentType,
    size,
    extension: extensions[contentType as keyof typeof extensions],
  };
}

export function buildObjectKey(uid: string, upload: ValidatedUpload): string {
  const folder = upload.kind === "photo" ? "photos" : "videos";
  return `users/${uid}/${folder}/${crypto.randomUUID()}.${upload.extension}`;
}

import "server-only";

import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { ServerConfigError } from "@/lib/server/errors";

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
}

const ACCOUNT_ID_PATTERN = /^[a-f0-9]{32}$/i;
const BUCKET_NAME_PATTERN = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;

let client: S3Client | null = null;
let clientAccountId = "";
let clockOffsetMs: number | null = null;
let clockOffsetCheckedAt = 0;

const CLOCK_OFFSET_TTL_MS = 5 * 60 * 1000;

async function signingClockOffsetMs(): Promise<number> {
  const now = Date.now();
  if (clockOffsetMs !== null && now - clockOffsetCheckedAt < CLOCK_OFFSET_TTL_MS) {
    return clockOffsetMs;
  }

  const startedAt = Date.now();
  try {
    const response = await fetch("https://www.cloudflare.com/", { method: "HEAD" });
    const remoteTime = Date.parse(response.headers.get("date") ?? "");
    if (Number.isFinite(remoteTime)) {
      const localMidpoint = startedAt + (Date.now() - startedAt) / 2;
      clockOffsetMs = Math.round(remoteTime - localMidpoint);
      clockOffsetCheckedAt = Date.now();
      if (Math.abs(clockOffsetMs) > 30_000) {
        console.error("[TRUZ] r2 signing clock adjusted by seconds:", Math.round(clockOffsetMs / 1000));
      }
      return clockOffsetMs;
    }
  } catch (error) {
    console.error(
      "[TRUZ] r2 signing clock check failed:",
      error instanceof Error ? error.name : "unknown",
    );
  }

  clockOffsetMs = 0;
  clockOffsetCheckedAt = Date.now();
  return 0;
}

export function readR2Config(): R2Config {
  const accountId = process.env.R2_ACCOUNT_ID?.trim() ?? "";
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim() ?? "";
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim() ?? "";
  const bucketName = process.env.R2_BUCKET_NAME?.trim() ?? "";

  if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
    throw new ServerConfigError("R2 is not configured.");
  }
  if (!ACCOUNT_ID_PATTERN.test(accountId) || !BUCKET_NAME_PATTERN.test(bucketName)) {
    throw new ServerConfigError("R2 configuration is invalid.");
  }

  return { accountId, accessKeyId, secretAccessKey, bucketName };
}

export function publicObjectBaseUrl(): string {
  const base = process.env.R2_PUBLIC_BASE_URL?.trim().replace(/\/+$/, "") ?? "";
  if (!base) {
    throw new ServerConfigError(
      "R2_PUBLIC_BASE_URL is not configured.",
      "public-url-not-configured",
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(base);
  } catch {
    throw new ServerConfigError("R2_PUBLIC_BASE_URL is invalid.", "public-url-not-configured");
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new ServerConfigError("R2_PUBLIC_BASE_URL is invalid.", "public-url-not-configured");
  }
  return `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}`;
}

export function publicObjectUrl(key: string): string {
  const baseUrl = publicObjectBaseUrl();
  if (!key.startsWith("users/") || key.includes("..") || key.includes("\\")) {
    throw new ServerConfigError("R2 object key is invalid.", "public-url-not-configured");
  }

  const encodedKey = key.split("/").map((segment) => encodeURIComponent(segment)).join("/");
  return `${baseUrl}/${encodedKey}`;
}

function getR2Client(config: R2Config): S3Client {
  if (!client || clientAccountId !== config.accountId) {
    client = new S3Client({
      region: "auto",
      endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });
    clientAccountId = config.accountId;
  }
  return client;
}

export async function createPresignedUpload(input: {
  key: string;
  contentType: string;
  size: number;
  expiresInSeconds: number;
}): Promise<string> {
  const config = readR2Config();
  const command = new PutObjectCommand({
    Bucket: config.bucketName,
    Key: input.key,
    ContentType: input.contentType,
  });

  const signingDate = new Date(Date.now() + (await signingClockOffsetMs()));
  return getSignedUrl(getR2Client(config), command, {
    expiresIn: input.expiresInSeconds,
    signingDate,
  });
}

export function objectKeyFromPublicUrl(videoUrl: string): string | null {
  let baseUrl: string;
  try {
    baseUrl = publicObjectBaseUrl();
  } catch {
    return null;
  }
  if (!videoUrl.startsWith(`${baseUrl}/`)) return null;
  const encodedKey = videoUrl.slice(baseUrl.length + 1);
  if (!encodedKey || encodedKey.includes("..") || encodedKey.includes("\\")) return null;
  let key: string;
  try {
    key = encodedKey
      .split("/")
      .map((segment) => decodeURIComponent(segment))
      .join("/");
  } catch {
    return null;
  }
  if (!key.startsWith("users/") || key.includes("..") || key.includes("\\")) return null;
  return key;
}

export async function deletePublicObject(key: string): Promise<void> {
  if (!key.startsWith("users/") || key.includes("..") || key.includes("\\")) {
    throw new ServerConfigError("R2 object key is invalid.", "public-url-not-configured");
  }
  const config = readR2Config();
  await getR2Client(config).send(
    new DeleteObjectCommand({
      Bucket: config.bucketName,
      Key: key,
    }),
  );
}

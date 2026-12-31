import "server-only";

import { importPKCS8, SignJWT } from "jose";
import { ServerConfigError } from "@/lib/server/errors";
import { isDemoTruzEmulator } from "@/lib/server/pushAuth";

const EMULATOR_HOST = "127.0.0.1";
const FIRESTORE_PORT = 8080;
const EMULATOR_PROJECT_ID = "demo-truz";
const PRODUCTION_PROJECT_ID = "truz-befa5";
const PRODUCTION_HOST = "https://firestore.googleapis.com";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const DATASTORE_SCOPE = "https://www.googleapis.com/auth/datastore";

const USER_CHILD_PATH =
  /^users\/[A-Za-z0-9:_-]{1,128}\/(notifications|pushSubscriptions|pushDeliveries)(\/[A-Za-z0-9_-]{1,256})?$/;
const USER_DOC_PATH = /^users\/[A-Za-z0-9:_-]{1,128}$/;
const QUEST_REMINDER_PATH = /^questReminders(\/[A-Za-z0-9:_-]{1,128})?$/;
const TEAM_COLLECTION_PATH = /^teams$/;
const TEAM_DOC_PATH = /^teams\/[A-Za-z0-9_-]{1,128}$/;
const TEAM_DAY_PATH = /^teamDays\/[A-Za-z0-9_-]{1,128}_[0-9]{8}$/;
const TEAM_COMPLETION_PATH =
  /^teamCompletions\/[A-Za-z0-9_-]{1,128}_[0-9]{8}_[A-Za-z0-9:_-]{1,128}$/;
const TEAM_COMPLETION_COLLECTION_PATH = /^teamCompletions$/;

export interface PushFirestoreDocument {
  name?: string;
  fields?: Record<string, unknown>;
}

interface ServiceAccount {
  clientEmail: string;
  privateKey: string;
}

interface TokenCache {
  accessToken: string;
  expiresAt: number;
}

let tokenCache: TokenCache | null = null;

function projectId(): string {
  return process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ?? "";
}

function emulatorFlag(): boolean {
  return process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS?.trim() === "true";
}

function assertSafePath(path: string): void {
  if (
    !USER_CHILD_PATH.test(path) &&
    !USER_DOC_PATH.test(path) &&
    !QUEST_REMINDER_PATH.test(path) &&
    !TEAM_COLLECTION_PATH.test(path) &&
    !TEAM_DOC_PATH.test(path) &&
    !TEAM_DAY_PATH.test(path) &&
    !TEAM_COMPLETION_PATH.test(path) &&
    !TEAM_COMPLETION_COLLECTION_PATH.test(path)
  ) {
    throw new ServerConfigError("Refusing to access an unexpected Push Firestore path.");
  }
}

function encodePath(path: string): string {
  return path
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function documentRoot(mode: "emulator" | "production"): string {
  if (mode === "emulator") {
    return `http://${EMULATOR_HOST}:${FIRESTORE_PORT}/v1/projects/${EMULATOR_PROJECT_ID}/databases/(default)/documents`;
  }
  return `${PRODUCTION_HOST}/v1/projects/${PRODUCTION_PROJECT_ID}/databases/(default)/documents`;
}

function resolveStoreMode(): "emulator" | "production" {
  const currentProject = projectId();
  if (isDemoTruzEmulator()) {
    if (currentProject !== EMULATOR_PROJECT_ID) {
      throw new ServerConfigError(
        "Push subscription storage refused a non-emulator project.",
        "push-store-unavailable",
      );
    }
    return "emulator";
  }
  if (emulatorFlag() || currentProject === EMULATOR_PROJECT_ID) {
    throw new ServerConfigError(
      "Push subscription storage refused a mixed emulator configuration.",
      "push-store-unavailable",
    );
  }
  if (currentProject !== PRODUCTION_PROJECT_ID) {
    throw new ServerConfigError(
      "Push subscription storage is only enabled for truz-befa5.",
      "push-store-unavailable",
    );
  }
  return "production";
}

function normalizePrivateKey(value: string): string {
  return value.replace(/\\n/g, "\n").trim();
}

function readServiceAccount(): ServiceAccount {
  const json = process.env.FIREBASE_SERVICE_ACCOUNT?.trim() ?? "";
  if (json) {
    try {
      const parsed = JSON.parse(json) as {
        client_email?: unknown;
        private_key?: unknown;
        project_id?: unknown;
      };
      const clientEmail = typeof parsed.client_email === "string" ? parsed.client_email.trim() : "";
      const privateKey =
        typeof parsed.private_key === "string" ? normalizePrivateKey(parsed.private_key) : "";
      const accountProject = typeof parsed.project_id === "string" ? parsed.project_id.trim() : "";
      if (accountProject && accountProject !== PRODUCTION_PROJECT_ID) {
        throw new ServerConfigError(
          "Push subscription storage refused a non-production service account.",
          "push-store-unavailable",
        );
      }
      if (clientEmail && privateKey.includes("BEGIN PRIVATE KEY")) {
        return { clientEmail, privateKey };
      }
    } catch (error) {
      if (error instanceof ServerConfigError) throw error;
      throw new ServerConfigError(
        "Firebase service account JSON is invalid.",
        "push-store-unavailable",
      );
    }
  }

  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim() ?? "";
  const privateKey = normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY ?? "");
  if (!clientEmail || !privateKey.includes("BEGIN PRIVATE KEY")) {
    throw new ServerConfigError(
      "Firebase Admin credentials are not configured.",
      "push-store-unavailable",
    );
  }
  return { clientEmail, privateKey };
}

async function productionAccessToken(): Promise<string> {
  const now = Date.now();
  if (tokenCache && tokenCache.expiresAt - 60_000 > now) {
    return tokenCache.accessToken;
  }

  const account = readServiceAccount();
  const key = await importPKCS8(account.privateKey, "RS256");
  const assertion = await new SignJWT({ scope: DATASTORE_SCOPE })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(account.clientEmail)
    .setSubject(account.clientEmail)
    .setAudience(TOKEN_URL)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(key);

  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
    cache: "no-store",
  });
  if (!response.ok) {
    throw new ServerConfigError(
      "Firebase Admin credentials could not be exchanged.",
      "push-store-unavailable",
    );
  }
  const body = (await response.json()) as { access_token?: unknown; expires_in?: unknown };
  const accessToken = typeof body.access_token === "string" ? body.access_token : "";
  const expiresIn = typeof body.expires_in === "number" ? body.expires_in : 0;
  if (!accessToken || expiresIn <= 0) {
    throw new ServerConfigError(
      "Firebase Admin credentials could not be exchanged.",
      "push-store-unavailable",
    );
  }
  tokenCache = {
    accessToken,
    expiresAt: now + expiresIn * 1000,
  };
  return accessToken;
}

async function storeFetch(path: string, init: RequestInit, query = ""): Promise<Response> {
  assertSafePath(path);
  const mode = resolveStoreMode();
  const root = documentRoot(mode);
  const url = `${root}/${encodePath(path)}${query}`;
  if (mode === "emulator") {
    if (!url.startsWith(`http://${EMULATOR_HOST}:${FIRESTORE_PORT}/v1/projects/${EMULATOR_PROJECT_ID}/`)) {
      throw new ServerConfigError("Refusing to contact a non-emulator Firestore host.");
    }
    return fetch(url, {
      ...init,
      headers: {
        Authorization: "Bearer owner",
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
      cache: "no-store",
    });
  }

  if (!url.startsWith(`${PRODUCTION_HOST}/v1/projects/${PRODUCTION_PROJECT_ID}/`)) {
    throw new ServerConfigError("Refusing to contact a non-production Firestore host.");
  }
  const accessToken = await productionAccessToken();
  return fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });
}

export async function pushStoreGet(path: string): Promise<PushFirestoreDocument | null> {
  const response = await storeFetch(path, { method: "GET" });
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new ServerConfigError("Push Firestore read failed.", "push-store-unavailable");
  }
  return (await response.json()) as PushFirestoreDocument;
}

export async function pushStoreList(collectionPath: string): Promise<PushFirestoreDocument[]> {
  const documents: PushFirestoreDocument[] = [];
  let pageToken = "";
  do {
    const query = pageToken
      ? `?pageSize=100&pageToken=${encodeURIComponent(pageToken)}`
      : "?pageSize=100";
    const response = await storeFetch(collectionPath, { method: "GET" }, query);
    if (response.status === 404) return documents;
    if (!response.ok) {
      throw new ServerConfigError("Push Firestore read failed.", "push-store-unavailable");
    }
    const body = (await response.json()) as {
      documents?: PushFirestoreDocument[];
      nextPageToken?: string;
    };
    if (Array.isArray(body.documents)) documents.push(...body.documents);
    pageToken = typeof body.nextPageToken === "string" ? body.nextPageToken : "";
  } while (pageToken);
  return documents;
}

export async function pushStorePatch(
  path: string,
  fields: Record<string, unknown>,
  updateMask?: string[],
): Promise<void> {
  const maskQuery =
    updateMask && updateMask.length > 0
      ? `?${updateMask.map((field) => `updateMask.fieldPaths=${encodeURIComponent(field)}`).join("&")}`
      : "";
  const response = await storeFetch(
    path,
    {
      method: "PATCH",
      body: JSON.stringify({ fields }),
    },
    maskQuery,
  );
  if (!response.ok) {
    throw new ServerConfigError("Push Firestore write failed.", "push-store-unavailable");
  }
}

export async function pushStoreDelete(path: string): Promise<"deleted" | "missing" | "failed"> {
  const response = await storeFetch(path, { method: "DELETE" });
  if (response.status === 404) return "missing";
  if (response.ok) return "deleted";
  return "failed";
}

export async function pushStoreCreate(
  parentPath: string,
  documentId: string,
  fields: Record<string, unknown>,
): Promise<"created" | "exists"> {
  const response = await storeFetch(
    parentPath,
    {
      method: "POST",
      body: JSON.stringify({ fields }),
    },
    `?documentId=${encodeURIComponent(documentId)}`,
  );
  if (response.status === 409) return "exists";
  if (!response.ok) {
    throw new ServerConfigError("Push Firestore write failed.", "push-store-unavailable");
  }
  return "created";
}

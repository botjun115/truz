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
const DOC_ID = /^[A-Za-z0-9:_-]{1,128}$/;

export interface ShareFirestoreDocument {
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

function resolveStoreMode(): "emulator" | "production" {
  const currentProject = projectId();
  if (isDemoTruzEmulator()) {
    if (currentProject !== EMULATOR_PROJECT_ID) {
      throw new ServerConfigError("Share preview refused a non-emulator project.");
    }
    return "emulator";
  }
  if (emulatorFlag() || currentProject === EMULATOR_PROJECT_ID) {
    throw new ServerConfigError("Share preview refused a mixed emulator configuration.");
  }
  if (currentProject !== PRODUCTION_PROJECT_ID) {
    throw new ServerConfigError("Share preview is only enabled for truz-befa5.");
  }
  return "production";
}

function normalizePrivateKey(value: string): string {
  return value.replace(/\\n/g, "\n").trim();
}

function readServiceAccount(): ServiceAccount {
  const json = process.env.FIREBASE_SERVICE_ACCOUNT?.trim() ?? "";
  if (json) {
    let parsed: {
      client_email?: unknown;
      private_key?: unknown;
      project_id?: unknown;
    };
    try {
      parsed = JSON.parse(json) as {
        client_email?: unknown;
        private_key?: unknown;
        project_id?: unknown;
      };
    } catch {
      throw new ServerConfigError("Firebase service account JSON is invalid.");
    }
    const clientEmail = typeof parsed.client_email === "string" ? parsed.client_email.trim() : "";
    const privateKey =
      typeof parsed.private_key === "string" ? normalizePrivateKey(parsed.private_key) : "";
    const accountProject = typeof parsed.project_id === "string" ? parsed.project_id.trim() : "";
    if (accountProject && accountProject !== PRODUCTION_PROJECT_ID) {
      throw new ServerConfigError("Share preview refused a non-production service account.");
    }
    if (clientEmail && privateKey.includes("BEGIN PRIVATE KEY")) {
      return { clientEmail, privateKey };
    }
  }

  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim() ?? "";
  const privateKey = normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY ?? "");
  if (!clientEmail || !privateKey.includes("BEGIN PRIVATE KEY")) {
    throw new ServerConfigError("Firebase Admin credentials are not configured.");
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
    throw new ServerConfigError("Firebase Admin credentials could not be exchanged.");
  }
  const body = (await response.json()) as { access_token?: unknown; expires_in?: unknown };
  const accessToken = typeof body.access_token === "string" ? body.access_token : "";
  const expiresIn = typeof body.expires_in === "number" ? body.expires_in : 0;
  if (!accessToken || expiresIn <= 0) {
    throw new ServerConfigError("Firebase Admin credentials could not be exchanged.");
  }
  tokenCache = {
    accessToken,
    expiresAt: now + expiresIn * 1000,
  };
  return accessToken;
}

function documentRoot(mode: "emulator" | "production"): string {
  if (mode === "emulator") {
    return `http://${EMULATOR_HOST}:${FIRESTORE_PORT}/v1/projects/${EMULATOR_PROJECT_ID}/databases/(default)/documents`;
  }
  return `${PRODUCTION_HOST}/v1/projects/${PRODUCTION_PROJECT_ID}/databases/(default)/documents`;
}

function encodePath(path: string): string {
  return path
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

async function storeFetch(url: string, init: RequestInit): Promise<Response> {
  const mode = resolveStoreMode();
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

export function isShareDocumentId(value: string): boolean {
  return DOC_ID.test(value);
}

export async function shareStoreGet(path: string): Promise<ShareFirestoreDocument | null> {
  if (!/^(feed|users)\/[A-Za-z0-9:_-]{1,128}$/.test(path)) {
    throw new ServerConfigError("Refusing to access an unexpected share preview path.");
  }
  const mode = resolveStoreMode();
  const response = await storeFetch(`${documentRoot(mode)}/${encodePath(path)}`, { method: "GET" });
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new ServerConfigError("Share preview Firestore read failed.");
  }
  return (await response.json()) as ShareFirestoreDocument;
}

export async function shareStoreFindUsername(uid: string): Promise<string | null> {
  if (!isShareDocumentId(uid)) return null;
  const mode = resolveStoreMode();
  const response = await storeFetch(`${documentRoot(mode)}:runQuery`, {
    method: "POST",
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "usernames" }],
        where: {
          fieldFilter: {
            field: { fieldPath: "uid" },
            op: "EQUAL",
            value: { stringValue: uid },
          },
        },
        limit: 1,
      },
    }),
  });
  if (!response.ok) {
    throw new ServerConfigError("Share preview username lookup failed.");
  }
  const rows = (await response.json()) as Array<{ document?: ShareFirestoreDocument }>;
  const name = readStringField(rows.find((row) => row.document)?.document?.fields, "name");
  return name;
}

export function readStringField(
  fields: Record<string, unknown> | undefined,
  key: string,
): string | null {
  if (!fields) return null;
  const value = fields[key];
  if (!value || typeof value !== "object") return null;
  const stringValue = (value as { stringValue?: unknown }).stringValue;
  return typeof stringValue === "string" && stringValue.trim() ? stringValue.trim() : null;
}

export function readBooleanField(
  fields: Record<string, unknown> | undefined,
  key: string,
): boolean {
  if (!fields) return false;
  const value = fields[key];
  if (!value || typeof value !== "object") return false;
  return (value as { booleanValue?: unknown }).booleanValue === true;
}

import "server-only";

import { decodeProtectedHeader, importX509, jwtVerify } from "jose";
import { ServerConfigError } from "@/lib/server/errors";

type FirebaseSigningKey = Awaited<ReturnType<typeof importX509>>;

const CERTS_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";

const UID_PATTERN = /^[A-Za-z0-9]{1,128}$/;

interface KeyCache {
  keys: Map<string, FirebaseSigningKey>;
  expiresAt: number;
}

let keyCache: KeyCache | null = null;

export class FirebaseTokenError extends Error {
  constructor() {
    super("Invalid Firebase ID token.");
    this.name = "FirebaseTokenError";
  }
}

function firebaseProjectId(): string {
  const projectId =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ||
    "";
  if (!projectId) {
    throw new ServerConfigError("FIREBASE_PROJECT_ID is not configured.");
  }
  return projectId;
}

async function signingKey(kid: string): Promise<FirebaseSigningKey> {
  const now = Date.now();
  if (!keyCache || keyCache.expiresAt <= now) {
    const response = await fetch(CERTS_URL, { cache: "no-store" });
    if (!response.ok) {
      throw new ServerConfigError("Firebase token certificates are unavailable.");
    }

    const maxAgeMatch = /max-age=(\d+)/.exec(response.headers.get("cache-control") ?? "");
    const maxAgeSeconds = maxAgeMatch ? Number(maxAgeMatch[1]) : 60 * 60;
    const certs = (await response.json()) as Record<string, unknown>;
    const keys = new Map<string, FirebaseSigningKey>();

    await Promise.all(
      Object.entries(certs).map(async ([keyId, certificate]) => {
        if (typeof certificate !== "string") return;
        keys.set(keyId, await importX509(certificate, "RS256"));
      }),
    );

    keyCache = {
      keys,
      expiresAt: now + Math.max(60, maxAgeSeconds) * 1000,
    };
  }

  const key = keyCache.keys.get(kid);
  if (!key) {
    keyCache = null;
    throw new FirebaseTokenError();
  }
  return key;
}

export async function verifyFirebaseIdToken(idToken: string): Promise<{ uid: string }> {
  if (!idToken || idToken.length > 8192) {
    throw new FirebaseTokenError();
  }

  const projectId = firebaseProjectId();
  let kid = "";

  try {
    const header = decodeProtectedHeader(idToken);
    if (header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid) {
      throw new FirebaseTokenError();
    }
    kid = header.kid;
  } catch (error) {
    if (error instanceof FirebaseTokenError || error instanceof ServerConfigError) throw error;
    throw new FirebaseTokenError();
  }

  const key = await signingKey(kid);

  try {
    const { payload } = await jwtVerify(idToken, key, {
      algorithms: ["RS256"],
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    });
    const uid = payload.sub;
    if (!uid || !UID_PATTERN.test(uid)) {
      throw new FirebaseTokenError();
    }
    return { uid };
  } catch (error) {
    if (error instanceof FirebaseTokenError || error instanceof ServerConfigError) throw error;
    throw new FirebaseTokenError();
  }
}

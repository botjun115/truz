import "server-only";

import { decodeJwt, decodeProtectedHeader } from "jose";
import { FirebaseTokenError, verifyFirebaseIdToken } from "@/lib/server/firebaseIdToken";
import { ServerConfigError } from "@/lib/server/errors";

const UID_PATTERN = /^[A-Za-z0-9:_-]{1,128}$/;
const EMULATOR_PROJECT_ID = "demo-truz";
const PRODUCTION_PROJECT_ID = "truz-befa5";

export function isDemoTruzEmulator(): boolean {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ?? "";
  const emulatorFlag = process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS?.trim() ?? "";
  if (projectId === PRODUCTION_PROJECT_ID) return false;
  return emulatorFlag === "true" && projectId === EMULATOR_PROJECT_ID;
}

function readUid(value: unknown): string | null {
  return typeof value === "string" && UID_PATTERN.test(value) ? value : null;
}

function verifyEmulatorIdToken(idToken: string): { uid: string } {
  if (!isDemoTruzEmulator()) {
    throw new ServerConfigError("Emulator token verification is disabled.");
  }

  try {
    const header = decodeProtectedHeader(idToken);
    if (header.alg !== "none") {
      throw new FirebaseTokenError();
    }
    const payload = decodeJwt(idToken);
    const audience = payload.aud;
    const issuer = payload.iss;
    const uid = readUid(payload.sub) ?? readUid(payload.user_id);
    const expiresAt = typeof payload.exp === "number" ? payload.exp : 0;
    if (
      audience !== EMULATOR_PROJECT_ID ||
      issuer !== `https://securetoken.google.com/${EMULATOR_PROJECT_ID}` ||
      !uid ||
      expiresAt * 1000 <= Date.now()
    ) {
      throw new FirebaseTokenError();
    }
    return { uid };
  } catch (error) {
    if (error instanceof FirebaseTokenError) throw error;
    throw new FirebaseTokenError();
  }
}

export async function verifyPushRequestUser(idToken: string): Promise<{ uid: string }> {
  if (!idToken || idToken.length > 8192) {
    throw new FirebaseTokenError();
  }
  if (isDemoTruzEmulator()) {
    return verifyEmulatorIdToken(idToken);
  }
  return verifyFirebaseIdToken(idToken);
}

import "server-only";

import { importPKCS8, SignJWT } from "jose";
import { ServerConfigError } from "@/lib/server/errors";
import { isDemoTruzEmulator } from "@/lib/server/pushAuth";

const EMULATOR_HOST = "127.0.0.1";
const FIRESTORE_PORT = 8080;
const AUTH_PORT = 9099;
const EMULATOR_PROJECT_ID = "demo-truz";
const PRODUCTION_PROJECT_ID = "truz-befa5";
const PRODUCTION_FIRESTORE = "https://firestore.googleapis.com";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const DATASTORE_SCOPE = "https://www.googleapis.com/auth/datastore";
const IDENTITY_SCOPE = "https://www.googleapis.com/auth/identitytoolkit";
const UID_PATTERN = /^[A-Za-z0-9:_-]{1,128}$/;

interface ServiceAccount {
  clientEmail: string;
  privateKey: string;
}

interface TokenCache {
  accessToken: string;
  expiresAt: number;
  scope: string;
}

interface QueryDocument {
  name?: string;
  fields?: Record<string, unknown>;
}

const tokenCache = new Map<string, TokenCache>();

function projectId(): string {
  return process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ?? "";
}

function emulatorFlag(): boolean {
  return process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS?.trim() === "true";
}

function resolveMode(): "emulator" | "production" {
  const currentProject = projectId();
  if (isDemoTruzEmulator()) {
    if (currentProject !== EMULATOR_PROJECT_ID) {
      throw new ServerConfigError("Account deletion refused a non-emulator project.");
    }
    return "emulator";
  }
  if (emulatorFlag() || currentProject === EMULATOR_PROJECT_ID) {
    throw new ServerConfigError("Account deletion refused a mixed emulator configuration.");
  }
  if (currentProject !== PRODUCTION_PROJECT_ID) {
    throw new ServerConfigError("Account deletion is only enabled for truz-befa5.");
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
        throw new ServerConfigError("Account deletion refused a non-production service account.");
      }
      if (clientEmail && privateKey.includes("BEGIN PRIVATE KEY")) {
        return { clientEmail, privateKey };
      }
    } catch (error) {
      if (error instanceof ServerConfigError) throw error;
      throw new ServerConfigError("Firebase service account JSON is invalid.");
    }
  }

  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim() ?? "";
  const privateKey = normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY ?? "");
  if (!clientEmail || !privateKey.includes("BEGIN PRIVATE KEY")) {
    throw new ServerConfigError("Firebase Admin credentials are not configured.");
  }
  return { clientEmail, privateKey };
}

async function productionAccessToken(scope: string): Promise<string> {
  const now = Date.now();
  const cached = tokenCache.get(scope);
  if (cached && cached.expiresAt - 60_000 > now) {
    return cached.accessToken;
  }

  const account = readServiceAccount();
  const key = await importPKCS8(account.privateKey, "RS256");
  const assertion = await new SignJWT({ scope })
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
  tokenCache.set(scope, {
    accessToken,
    expiresAt: now + expiresIn * 1000,
    scope,
  });
  return accessToken;
}

function documentRoot(mode: "emulator" | "production"): string {
  if (mode === "emulator") {
    return `http://${EMULATOR_HOST}:${FIRESTORE_PORT}/v1/projects/${EMULATOR_PROJECT_ID}/databases/(default)/documents`;
  }
  return `${PRODUCTION_FIRESTORE}/v1/projects/${PRODUCTION_PROJECT_ID}/databases/(default)/documents`;
}

function encodePath(path: string): string {
  return path
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function documentPathFromName(name: string): string | null {
  const marker = "/documents/";
  const index = name.indexOf(marker);
  if (index < 0) return null;
  return name.slice(index + marker.length);
}

async function storeFetch(path: string, init: RequestInit, query = ""): Promise<Response> {
  const mode = resolveMode();
  const root = documentRoot(mode);
  const url = path ? `${root}/${encodePath(path)}${query}` : `${root}${query}`;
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

  if (!url.startsWith(`${PRODUCTION_FIRESTORE}/v1/projects/${PRODUCTION_PROJECT_ID}/`)) {
    throw new ServerConfigError("Refusing to contact a non-production Firestore host.");
  }
  const accessToken = await productionAccessToken(DATASTORE_SCOPE);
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

async function deleteDocument(path: string): Promise<void> {
  const response = await storeFetch(path, { method: "DELETE" });
  if (response.status === 404 || response.ok) return;
  throw new ServerConfigError("Account data could not be deleted.");
}

async function listDocuments(path: string): Promise<QueryDocument[]> {
  const documents: QueryDocument[] = [];
  let pageToken = "";
  do {
    const query = pageToken
      ? `?pageSize=100&pageToken=${encodeURIComponent(pageToken)}`
      : "?pageSize=100";
    const response = await storeFetch(path, { method: "GET" }, query);
    if (response.status === 404) return documents;
    if (!response.ok) {
      throw new ServerConfigError("Account data could not be read.");
    }
    const body = (await response.json()) as {
      documents?: QueryDocument[];
      nextPageToken?: string;
    };
    if (Array.isArray(body.documents)) documents.push(...body.documents);
    pageToken = typeof body.nextPageToken === "string" ? body.nextPageToken : "";
  } while (pageToken);
  return documents;
}

async function queryDocuments(
  collectionId: string,
  fieldPath: string,
  uid: string,
  allDescendants = false,
): Promise<QueryDocument[]> {
  const response = await storeFetch("", {
    method: "POST",
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId, allDescendants }],
        where: {
          fieldFilter: {
            field: { fieldPath },
            op: "EQUAL",
            value: { stringValue: uid },
          },
        },
      },
    }),
  }, ":runQuery");
  if (!response.ok) {
    throw new ServerConfigError("Account data could not be read.");
  }
  const rows = (await response.json()) as Array<{ document?: QueryDocument }>;
  return rows.flatMap((row) => (row.document ? [row.document] : []));
}

async function deleteDocuments(documents: QueryDocument[]): Promise<void> {
  for (const document of documents) {
    const path = typeof document.name === "string" ? documentPathFromName(document.name) : null;
    if (!path) continue;
    await deleteDocument(path);
  }
}

function stringField(document: QueryDocument, field: string): string {
  const value = document.fields?.[field];
  if (!value || typeof value !== "object" || !("stringValue" in value)) return "";
  const stringValue = (value as { stringValue?: unknown }).stringValue;
  return typeof stringValue === "string" ? stringValue : "";
}

function stringListField(document: QueryDocument, field: string): string[] {
  const value = document.fields?.[field];
  if (!value || typeof value !== "object" || !("arrayValue" in value)) return [];
  const values = (value as { arrayValue?: { values?: unknown } }).arrayValue?.values;
  if (!Array.isArray(values)) return [];
  return values.flatMap((item) => {
    if (!item || typeof item !== "object" || !("stringValue" in item)) return [];
    const stringValue = (item as { stringValue?: unknown }).stringValue;
    return typeof stringValue === "string" && stringValue ? [stringValue] : [];
  });
}

function arrayField(values: string[]) {
  return { arrayValue: { values: values.map((value) => ({ stringValue: value })) } };
}

async function readDocument(path: string): Promise<QueryDocument | null> {
  const response = await storeFetch(path, { method: "GET" });
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new ServerConfigError("Account data could not be read.");
  }
  return (await response.json()) as QueryDocument;
}

async function patchDocument(path: string, fields: Record<string, unknown>, fieldPaths: string[]): Promise<void> {
  const mask = fieldPaths.map((field) => `updateMask.fieldPaths=${encodeURIComponent(field)}`).join("&");
  const response = await storeFetch(path, {
    method: "PATCH",
    body: JSON.stringify({ fields }),
  }, `?${mask}`);
  if (!response.ok) {
    throw new ServerConfigError("Account data could not be deleted.");
  }
}

async function deleteTeamDataForUser(uid: string): Promise<void> {
  const memberships = await queryDocuments("teamMembers", "uid", uid);
  for (const membership of memberships) {
    const teamId = stringField(membership, "teamId");
    if (!teamId) continue;
    const team = await readDocument(`teams/${teamId}`);
    if (!team) {
      const membershipPath = typeof membership.name === "string" ? documentPathFromName(membership.name) : null;
      if (membershipPath) await deleteDocument(membershipPath);
      continue;
    }

    const memberIds = stringListField(team, "memberIds").filter((memberId) => memberId !== uid);
    const memberOrder = stringListField(team, "memberOrder").filter((memberId) => memberId !== uid);
    if (memberIds.length === 0) {
      const days = await listDocuments("teamDays");
      await deleteDocuments(days.filter((day) => stringField(day, "teamId") === teamId));
      const completions = await listDocuments("teamCompletions");
      await deleteDocuments(completions.filter((completion) => stringField(completion, "teamId") === teamId));
      const invites = await listDocuments("teamInvites");
      await deleteDocuments(invites.filter((invite) => stringField(invite, "teamId") === teamId));
      const members = await listDocuments("teamMembers");
      await deleteDocuments(members.filter((member) => stringField(member, "teamId") === teamId));
      await deleteDocument(`teams/${teamId}`);
      continue;
    }

    const nextOwner = stringField(team, "ownerId") === uid ? memberOrder[0] ?? memberIds[0] : stringField(team, "ownerId");
    await patchDocument(
      `teams/${teamId}`,
      {
        memberIds: arrayField(memberIds),
        memberOrder: arrayField(memberOrder),
        ownerId: { stringValue: nextOwner },
      },
      ["memberIds", "memberOrder", "ownerId"],
    );
    if (nextOwner && nextOwner !== uid) {
      await patchDocument(
        `teamMembers/${teamId}_${nextOwner}`,
        { role: { stringValue: "owner" } },
        ["role"],
      );
    }
    const membershipPath = typeof membership.name === "string" ? documentPathFromName(membership.name) : null;
    if (membershipPath) await deleteDocument(membershipPath);
  }

  await deleteDocuments(await queryDocuments("teamInvites", "fromId", uid));
  await deleteDocuments(await queryDocuments("teamInvites", "toId", uid));
  await deleteDocuments(await queryDocuments("teamCompletions", "uid", uid));
}

async function deletePostTree(postPath: string): Promise<void> {
  const comments = await listDocuments(`${postPath}/comments`);
  await deleteDocuments(comments);
  await deleteDocument(postPath);
}

async function deleteAuthorComments(uid: string): Promise<void> {
  const posts = await listDocuments("feed");
  for (const post of posts) {
    const path = typeof post.name === "string" ? documentPathFromName(post.name) : null;
    if (!path) continue;
    const comments = await listDocuments(`${path}/comments`);
    await deleteDocuments(comments.filter((comment) => stringField(comment, "authorId") === uid));
  }
}

async function deleteActorNotifications(uid: string): Promise<void> {
  const users = await listDocuments("users");
  for (const user of users) {
    const path = typeof user.name === "string" ? documentPathFromName(user.name) : null;
    if (!path) continue;
    const notifications = await listDocuments(`${path}/notifications`);
    await deleteDocuments(
      notifications.filter((notification) => stringField(notification, "actorId") === uid),
    );
  }
}

async function deleteUserTree(uid: string): Promise<void> {
  for (const child of ["notifications", "pushSubscriptions", "pushDeliveries"]) {
    const documents = await listDocuments(`users/${uid}/${child}`);
    await deleteDocuments(documents);
  }
  await deleteDocument(`users/${uid}`);
}

async function deleteAuthUser(uid: string): Promise<void> {
  const mode = resolveMode();
  if (mode === "emulator") {
    const response = await fetch(
      `http://${EMULATOR_HOST}:${AUTH_PORT}/identitytoolkit.googleapis.com/v1/accounts:delete`,
      {
        method: "POST",
        headers: {
          Authorization: "Bearer owner",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ localId: uid }),
        cache: "no-store",
      },
    );
    if (!response.ok) {
      throw new ServerConfigError("Account login could not be deleted.");
    }
    return;
  }

  const accessToken = await productionAccessToken(IDENTITY_SCOPE);
  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/projects/${PRODUCTION_PROJECT_ID}/accounts:delete`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ localId: uid }),
      cache: "no-store",
    },
  );
  if (!response.ok) {
    throw new ServerConfigError("Account login could not be deleted.");
  }
}

export async function deleteOwnAccount(uid: string): Promise<void> {
  if (!UID_PATTERN.test(uid)) {
    throw new ServerConfigError("Account deletion refused an invalid user.");
  }

  const posts = await queryDocuments("feed", "authorId", uid);
  for (const post of posts) {
    const path = typeof post.name === "string" ? documentPathFromName(post.name) : null;
    if (path) await deletePostTree(path);
  }

  await deleteAuthorComments(uid);
  await deleteDocuments(await queryDocuments("likes", "userId", uid));
  await deleteDocuments(await queryDocuments("follows", "followerId", uid));
  await deleteDocuments(await queryDocuments("follows", "followedId", uid));
  await deleteDocuments(await queryDocuments("followRequests", "fromId", uid));
  await deleteDocuments(await queryDocuments("followRequests", "toId", uid));
  await deleteDocuments(await queryDocuments("usernames", "uid", uid));
  await deleteTeamDataForUser(uid);
  await deleteActorNotifications(uid);
  await deleteDocument(`profileShares/${uid}`);
  await deleteDocument(`profileComments/${uid}`);
  await deleteDocument(`questReminders/${uid}`);
  await deleteUserTree(uid);
  await deleteAuthUser(uid);
}

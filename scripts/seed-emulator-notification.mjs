const HOST = "127.0.0.1";
const FIRESTORE_PORT = 8080;
const AUTH_PORT = 9099;
const PROJECT_ID = "demo-truz";
const PRODUCTION_PROJECT_ID = "truz-befa5";
const ACTOR_ID = "emulator_actor";
const ACTOR_NAME = "Emulator Tester";
const POST_ID = "emulator_test_post";
const NOTIFICATION_ID = "test_comment_1";
const DOCUMENT_ROOT = `http://${HOST}:${FIRESTORE_PORT}/v1/projects/${PROJECT_ID}/databases/(default)/documents`;

function fail(message) {
  console.error(message);
  process.exit(1);
}

function readEnv(name) {
  return process.env[name]?.trim() ?? "";
}

function assertLocalTarget() {
  if (HOST !== "127.0.0.1" || FIRESTORE_PORT !== 8080) {
    fail("テスト通知の投入先は 127.0.0.1:8080 に固定されています。");
  }
  if (PROJECT_ID !== "demo-truz") {
    fail("テスト通知は demo-truz 以外へ投入できません。");
  }

  const emulatorHost = readEnv("FIRESTORE_EMULATOR_HOST");
  if (emulatorHost && emulatorHost !== `${HOST}:${FIRESTORE_PORT}`) {
    fail("FIRESTORE_EMULATOR_HOST が 127.0.0.1:8080 以外です。投入を停止します。");
  }

  const projectIds = [
    readEnv("GCLOUD_PROJECT"),
    readEnv("GOOGLE_CLOUD_PROJECT"),
    readEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID"),
    readEnv("FIREBASE_PROJECT"),
    readEnv("FIREBASE_PROJECT_ID"),
  ].filter(Boolean);

  for (const projectId of projectIds) {
    if (projectId === PRODUCTION_PROJECT_ID || projectId !== PROJECT_ID) {
      fail("demo-truz 以外のプロジェクトIDが指定されています。投入を停止します。");
    }
  }
}

function assertSafeUrl(url) {
  if (!url.startsWith(`${DOCUMENT_ROOT}/`) && url !== DOCUMENT_ROOT) {
    fail("書き込み先URLが demo-truz の 127.0.0.1:8080 以外です。投入を停止します。");
  }
}

async function assertEmulatorReachable() {
  try {
    const firestoreResponse = await fetch(`http://${HOST}:${FIRESTORE_PORT}/`);
    const authResponse = await fetch(`http://${HOST}:${AUTH_PORT}/`);
    if (!firestoreResponse.ok && firestoreResponse.status !== 404) {
      fail("Firestore Emulator に接続できません。本番へは書き込みません。");
    }
    if (!authResponse.ok && authResponse.status !== 404) {
      fail("Auth Emulator に接続できません。本番へは書き込みません。");
    }
  } catch {
    fail("Emulator に接続できません。本番Firebaseへは書き込みません。");
  }
}

function documentUrl(path) {
  const encodedPath = path
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  const url = `${DOCUMENT_ROOT}/${encodedPath}`;
  assertSafeUrl(url);
  return url;
}

function createUrl(path) {
  const segments = path.split("/");
  const documentId = segments.pop();
  if (!documentId || segments.length === 0) {
    fail("作成先パスが不正です。");
  }
  const collectionPath = segments.map((segment) => encodeURIComponent(segment)).join("/");
  const url = `${DOCUMENT_ROOT}/${collectionPath}?documentId=${encodeURIComponent(documentId)}`;
  assertSafeUrl(`${DOCUMENT_ROOT}/${collectionPath}`);
  return url;
}

async function documentExists(path) {
  const response = await fetch(documentUrl(path), {
    method: "GET",
    headers: {
      Authorization: "Bearer owner",
    },
  });
  if (response.status === 404) return false;
  if (response.ok) return true;
  const body = await response.text();
  fail(`対象ドキュメントの確認に失敗しました (${response.status}): ${body}`);
}

async function assertTargetsDoNotExist(paths) {
  const existing = [];
  for (const path of paths) {
    if (await documentExists(path)) existing.push(path);
  }
  if (existing.length > 0) {
    fail(
      `対象ドキュメントが既に存在するため、何も書き込まず停止します: ${existing.join(", ")}`,
    );
  }
}

async function createDocument(path, fields) {
  const response = await fetch(createUrl(path), {
    method: "POST",
    headers: {
      Authorization: "Bearer owner",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ fields }),
  });
  if (response.status === 409) {
    fail(`対象ドキュメントが既に存在するため、上書きせず停止します: ${path}`);
  }
  if (!response.ok) {
    const body = await response.text();
    fail(`Emulatorへの作成に失敗しました (${response.status}): ${body}`);
  }
}

function stringField(value) {
  return { stringValue: value };
}

function assertRecipientId(recipientId) {
  if (!recipientId) {
    fail("使い方: node scripts/seed-emulator-notification.mjs <emulator-uid>");
  }
  if (recipientId === ACTOR_ID) {
    fail("受信者uidがテスト用actorと同じです。");
  }
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(recipientId)) {
    fail("受信者uidの形式が不正です。");
  }
}

async function main() {
  assertLocalTarget();

  const recipientId = process.argv[2]?.trim() ?? "";
  assertRecipientId(recipientId);

  await assertEmulatorReachable();

  const usernamePath = `usernames/${ACTOR_NAME.trim().toLowerCase()}`;
  const postPath = `feed/${POST_ID}`;
  const notificationPath = `users/${recipientId}/notifications/${NOTIFICATION_ID}`;
  const targetPaths = [usernamePath, postPath, notificationPath];

  await assertTargetsDoNotExist(targetPaths);

  const now = new Date().toISOString();
  await createDocument(usernamePath, {
    uid: stringField(ACTOR_ID),
    name: stringField(ACTOR_NAME),
  });
  await createDocument(postPath, {
    authorId: stringField(recipientId),
    authorName: stringField("You"),
    text: stringField("emulator test post"),
    createdAt: { timestampValue: now },
  });
  await createDocument(notificationPath, {
    type: stringField("comment"),
    actorId: stringField(ACTOR_ID),
    actorName: stringField(ACTOR_NAME),
    postId: stringField(POST_ID),
    text: stringField("emulator test comment"),
    read: { booleanValue: false },
    createdAt: { timestampValue: now },
  });

  console.log(
    `demo-truz の ${HOST} にテスト通知を1件作成しました。本番Firebaseには書き込んでいません。`,
  );
}

await main();

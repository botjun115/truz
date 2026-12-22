import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  type Firestore,
} from "firebase/firestore";
import { COLLECTIONS } from "@/lib/firebase/collections";

export const PROFILE_NAME_MAX = 30;
export const NAME_TAKEN_MESSAGE = "この名前はすでに使われています。";
export const NAME_UNUSABLE_MESSAGE = "この名前は使えません。";
export const NAME_CHECK_FAILED_MESSAGE = "名前を確認できませんでした。もう一度お試しください。";

export function normalizeProfileName(name: string): string {
  return name.trim().toLowerCase();
}

export function isUsableProfileName(name: string): boolean {
  const trimmed = name.trim();
  const key = normalizeProfileName(trimmed);
  if (!key || trimmed.length > PROFILE_NAME_MAX) return false;
  if (key === "." || key === "..") return false;
  if (key.includes("/")) return false;
  if (/^__.*__$/.test(key)) return false;
  return true;
}

export function isNameTakenInPosts(
  name: string,
  posts: Array<{ authorId: string; authorName: string }>,
  currentUserId: string | null,
): boolean {
  const key = normalizeProfileName(name);
  if (!key) return false;
  let usedBySelf = false;
  let usedByOthers = false;
  for (const post of posts) {
    if (normalizeProfileName(post.authorName) !== key) continue;
    if (currentUserId !== null && post.authorId === currentUserId) {
      usedBySelf = true;
    } else {
      usedByOthers = true;
    }
  }
  return usedByOthers && !usedBySelf;
}

async function readReservation(
  db: Firestore,
  name: string,
): Promise<{ uid: string; name: string } | null> {
  const key = normalizeProfileName(name);
  if (!key) return null;
  const snapshot = await getDoc(doc(db, "usernames", key));
  if (!snapshot.exists()) return null;
  const uid = snapshot.data().uid;
  const reservedName = snapshot.data().name;
  if (typeof uid !== "string" || !uid) return null;
  return {
    uid,
    name: typeof reservedName === "string" ? reservedName : name.trim(),
  };
}

async function readFeedNameUsage(
  db: Firestore,
  name: string,
  currentUserId: string | null,
): Promise<{ usedBySelf: boolean; usedByOthers: boolean }> {
  const key = normalizeProfileName(name);
  const snapshot = await getDocs(collection(db, COLLECTIONS.feed));
  let usedBySelf = false;
  let usedByOthers = false;
  for (const postDoc of snapshot.docs) {
    const authorName = postDoc.data().authorName;
    const authorId = postDoc.data().authorId;
    if (typeof authorName !== "string" || normalizeProfileName(authorName) !== key) continue;
    if (typeof authorId === "string" && currentUserId !== null && authorId === currentUserId) {
      usedBySelf = true;
    } else {
      usedByOthers = true;
    }
  }
  return { usedBySelf, usedByOthers };
}

export async function isReservedNameTaken(
  db: Firestore,
  name: string,
  currentUserId: string | null,
): Promise<boolean> {
  const reservation = await readReservation(db, name);
  return reservation !== null && reservation.uid !== currentUserId;
}

export async function isFeedNameTaken(
  db: Firestore,
  name: string,
  currentUserId: string | null,
): Promise<boolean> {
  const usage = await readFeedNameUsage(db, name, currentUserId);
  return usage.usedByOthers && !usage.usedBySelf;
}

export async function isProfileNameTaken(
  db: Firestore,
  name: string,
  currentUserId: string | null,
  posts: Array<{ authorId: string; authorName: string }> = [],
): Promise<boolean> {
  if (!isUsableProfileName(name)) return false;
  if (await isReservedNameTaken(db, name, currentUserId)) return true;
  const reservation = await readReservation(db, name);
  if (reservation && reservation.uid === currentUserId) return false;
  if (isNameTakenInPosts(name, posts, currentUserId)) return true;
  return isFeedNameTaken(db, name, currentUserId);
}

export async function reserveProfileName(
  db: Firestore,
  name: string,
  uid: string,
): Promise<void> {
  const trimmed = name.trim();
  if (!isUsableProfileName(trimmed)) {
    throw new Error(NAME_UNUSABLE_MESSAGE);
  }
  const key = normalizeProfileName(trimmed);
  const ref = doc(db, "usernames", key);
  const existing = await getDoc(ref);
  if (existing.exists()) {
    const owner = existing.data().uid;
    if (typeof owner === "string" && owner !== uid) {
      throw new Error(NAME_TAKEN_MESSAGE);
    }
    if (typeof owner === "string" && owner === uid) return;
    throw new Error(NAME_CHECK_FAILED_MESSAGE);
  }
  try {
    await setDoc(ref, { uid, name: trimmed });
  } catch (error) {
    const reserved = await getDoc(ref);
    if (reserved.exists()) {
      const owner = reserved.data().uid;
      if (typeof owner === "string" && owner === uid) return;
      if (typeof owner === "string" && owner !== uid) {
        throw new Error(NAME_TAKEN_MESSAGE);
      }
    }
    throw error instanceof Error ? error : new Error(NAME_CHECK_FAILED_MESSAGE);
  }
}

export async function claimProfileName(
  db: Firestore,
  name: string,
  uid: string,
  posts: Array<{ authorId: string; authorName: string }> = [],
): Promise<void> {
  const trimmed = name.trim();
  if (!isUsableProfileName(trimmed)) {
    throw new Error(NAME_UNUSABLE_MESSAGE);
  }
  if (await isProfileNameTaken(db, trimmed, uid, posts)) {
    throw new Error(NAME_TAKEN_MESSAGE);
  }
  await reserveProfileName(db, trimmed, uid);
}

import {
  collection,
  getDocs,
  query,
  where,
  type Firestore,
} from "firebase/firestore";
import { COLLECTIONS } from "@/lib/firebase/collections";
import { loadUserAvatar, loadUserCover } from "@/lib/publicAvatar";
import { loadUserPrivacy } from "@/lib/privacy";
import type { UserProfile } from "@/types/profile";

function readPostTime(value: unknown): number {
  if (value && typeof value === "object" && "toMillis" in value) {
    const toMillis = (value as { toMillis?: unknown }).toMillis;
    if (typeof toMillis === "function") {
      const millis = toMillis.call(value);
      if (typeof millis === "number" && Number.isFinite(millis)) return millis;
    }
  }
  return 0;
}

async function loadNameFromPosts(db: Firestore, uid: string): Promise<string> {
  const snapshot = await getDocs(query(collection(db, COLLECTIONS.feed), where("authorId", "==", uid)));
  let latestName = "";
  let latestAt = -1;
  snapshot.forEach((postDoc) => {
    const authorName = postDoc.data().authorName;
    if (typeof authorName !== "string" || !authorName.trim()) return;
    const createdAt = readPostTime(postDoc.data().createdAt);
    if (createdAt >= latestAt) {
      latestAt = createdAt;
      latestName = authorName.trim();
    }
  });
  return latestName;
}

export async function restoreProfileFromAccount(
  db: Firestore,
  uid: string,
): Promise<Partial<UserProfile> | null> {
  let reservedName = "";
  try {
    const snapshot = await getDocs(query(collection(db, "usernames"), where("uid", "==", uid)));
    snapshot.forEach((nameDoc) => {
      const name = nameDoc.data().name;
      if (!reservedName && typeof name === "string" && name.trim()) {
        reservedName = name.trim();
      }
    });
  } catch {
    reservedName = "";
  }

  const [avatarPublicUrl, coverPublicUrl, isPrivate, postedName] = await Promise.all([
    loadUserAvatar(db, uid).catch(() => null),
    loadUserCover(db, uid).catch(() => null),
    loadUserPrivacy(db, uid).catch(() => false),
    reservedName ? Promise.resolve("") : loadNameFromPosts(db, uid).catch(() => ""),
  ]);

  const name = reservedName || postedName;
  if (!name && !avatarPublicUrl && !coverPublicUrl) return null;

  return {
    name: name || "あなた",
    avatarPublicUrl,
    coverPublicUrl,
    isPrivate,
  };
}

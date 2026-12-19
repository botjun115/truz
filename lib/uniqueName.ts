import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
  type Firestore,
} from "firebase/firestore";
import { COLLECTIONS } from "@/lib/firebase/collections";

export function normalizeProfileName(name: string): string {
  return name.trim().toLowerCase();
}

export function isNameTakenInPosts(
  name: string,
  posts: Array<{ authorId: string; authorName: string }>,
  currentUserId: string | null,
): boolean {
  const key = normalizeProfileName(name);
  if (!key) return false;
  return posts.some(
    (post) =>
      normalizeProfileName(post.authorName) === key &&
      (currentUserId === null || post.authorId !== currentUserId),
  );
}

export async function isReservedNameTaken(
  db: Firestore,
  name: string,
  currentUserId: string | null,
): Promise<boolean> {
  const key = normalizeProfileName(name);
  if (!key) return false;
  try {
    const snapshot = await getDoc(doc(db, "usernames", key));
    if (!snapshot.exists()) return false;
    const uid = snapshot.data().uid;
    return typeof uid === "string" && uid !== currentUserId;
  } catch {
    return false;
  }
}

export async function isFeedNameTaken(
  db: Firestore,
  name: string,
  currentUserId: string | null,
): Promise<boolean> {
  const trimmed = name.trim();
  if (!trimmed) return false;
  const snapshot = await getDocs(
    query(collection(db, COLLECTIONS.feed), where("authorName", "==", trimmed)),
  );
  return snapshot.docs.some((postDoc) => {
    const authorId = postDoc.data().authorId;
    return typeof authorId === "string" && authorId !== currentUserId;
  });
}

export async function reserveProfileName(
  db: Firestore,
  name: string,
  uid: string,
): Promise<void> {
  const trimmed = name.trim();
  const key = normalizeProfileName(trimmed);
  if (!key) return;
  try {
    const ref = doc(db, "usernames", key);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      const owner = existing.data().uid;
      if (typeof owner === "string" && owner !== uid) {
        throw new Error("この名前はすでに使われています。");
      }
      return;
    }
    await setDoc(ref, { uid, name: trimmed });
  } catch (error) {
    if (error instanceof Error && error.message === "この名前はすでに使われています。") {
      throw error;
    }
  }
}

import {
  collection,
  doc,
  documentId,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
  type Firestore,
} from "firebase/firestore";
import { COLLECTIONS } from "@/lib/firebase/collections";

export function readIsPrivate(value: unknown): boolean {
  return value === true;
}

export function canViewAuthorPosts(
  viewerId: string | null,
  authorId: string,
  isPrivate: boolean,
  followingIds: ReadonlySet<string>,
): boolean {
  if (!isPrivate) return true;
  if (viewerId !== null && viewerId === authorId) return true;
  return followingIds.has(authorId);
}

export async function saveUserPrivacy(
  db: Firestore,
  uid: string,
  isPrivate: boolean,
): Promise<void> {
  await setDoc(doc(db, COLLECTIONS.users, uid), { isPrivate }, { merge: true });
}

export async function loadUserPrivacy(db: Firestore, uid: string): Promise<boolean> {
  const snapshot = await getDoc(doc(db, COLLECTIONS.users, uid));
  if (!snapshot.exists()) return false;
  return readIsPrivate(snapshot.data().isPrivate);
}

export async function loadAuthorPrivacy(
  db: Firestore,
  authorIds: string[],
): Promise<Record<string, boolean>> {
  const ids = [...new Set(authorIds.filter((id) => id.length > 0))];
  const privacy: Record<string, boolean> = {};
  for (const id of ids) privacy[id] = false;
  for (let index = 0; index < ids.length; index += 10) {
    const chunk = ids.slice(index, index + 10);
    const snapshot = await getDocs(
      query(collection(db, COLLECTIONS.users), where(documentId(), "in", chunk)),
    );
    snapshot.forEach((userDoc) => {
      privacy[userDoc.id] = readIsPrivate(userDoc.data().isPrivate);
    });
  }
  return privacy;
}

import {
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  type Firestore,
  type Unsubscribe,
} from "firebase/firestore";
import { COLLECTIONS } from "@/lib/firebase/collections";

function readCommentCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

export async function loadProfileCommentCount(db: Firestore, userId: string): Promise<number> {
  const snapshot = await getDoc(doc(db, COLLECTIONS.profileComments, userId));
  return readCommentCount(snapshot.data()?.count);
}

export function subscribeProfileCommentCount(
  db: Firestore,
  userId: string,
  onChange: (count: number) => void,
  onError: () => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, COLLECTIONS.profileComments, userId),
    (snapshot) => onChange(readCommentCount(snapshot.data()?.count)),
    () => onError(),
  );
}

export async function recordProfileComment(db: Firestore, userId: string): Promise<void> {
  if (!userId) return;
  const commentRef = doc(db, COLLECTIONS.profileComments, userId);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(commentRef);
    const current = snapshot.data()?.count;
    const next = typeof current === "number" && Number.isFinite(current) ? Math.floor(current) + 1 : 1;
    transaction.set(commentRef, {
      count: next,
      updatedAt: serverTimestamp(),
    });
  });
}

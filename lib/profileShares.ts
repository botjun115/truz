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

function readShareCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

export async function loadProfileShareCount(db: Firestore, userId: string): Promise<number> {
  const snapshot = await getDoc(doc(db, COLLECTIONS.profileShares, userId));
  return readShareCount(snapshot.data()?.count);
}

export function subscribeProfileShareCount(
  db: Firestore,
  userId: string,
  onChange: (count: number) => void,
  onError: () => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, COLLECTIONS.profileShares, userId),
    (snapshot) => onChange(readShareCount(snapshot.data()?.count)),
    () => onError(),
  );
}

export async function recordProfileShare(db: Firestore, userId: string): Promise<void> {
  if (!userId) return;
  const shareRef = doc(db, COLLECTIONS.profileShares, userId);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(shareRef);
    const current = snapshot.data()?.count;
    const next = typeof current === "number" && Number.isFinite(current) ? Math.floor(current) + 1 : 1;
    transaction.set(shareRef, {
      count: next,
      updatedAt: serverTimestamp(),
    });
  });
}

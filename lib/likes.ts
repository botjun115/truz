import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  type Firestore,
} from "firebase/firestore";
import { COLLECTIONS, likeDocId } from "@/lib/firebase/collections";
import { notifyLike, notifyQuietly } from "@/lib/notifications";
import { loadProfile } from "@/lib/profileStorage";
import { claimProfileName } from "@/lib/uniqueName";

export async function loadPostLiked(
  db: Firestore,
  postId: string,
  userId: string,
): Promise<boolean> {
  if (!postId || !userId) return false;
  const snap = await getDoc(doc(db, COLLECTIONS.likes, likeDocId(postId, userId)));
  return snap.exists();
}

export async function likePost(input: {
  db: Firestore;
  postId: string;
  userId: string;
  authorId: string;
}): Promise<void> {
  const { db, postId, userId, authorId } = input;
  if (!postId || !userId) {
    throw new Error("ログインしていないためいいねできません。");
  }

  const profile = loadProfile();
  const actorName = (profile.name.trim() || "あなた").slice(0, 40);
  await claimProfileName(db, actorName, userId);
  const likeRef = doc(db, COLLECTIONS.likes, likeDocId(postId, userId));
  const existing = await getDoc(likeRef);
  if (!existing.exists()) {
    await setDoc(likeRef, {
      postId,
      userId,
      createdAt: serverTimestamp(),
    });
  }

  if (!authorId || authorId === userId) return;
  await notifyQuietly(() =>
    notifyLike({
      db,
      recipientId: authorId,
      actorId: userId,
      actorName,
      postId,
    }),
  );
}

export async function unlikePost(
  db: Firestore,
  postId: string,
  userId: string,
): Promise<void> {
  if (!postId || !userId) {
    throw new Error("ログインしていないためいいねを外せません。");
  }
  await deleteDoc(doc(db, COLLECTIONS.likes, likeDocId(postId, userId)));
}

import {
  Timestamp,
  addDoc,
  collection,
  serverTimestamp,
  type Firestore,
} from "firebase/firestore";
import { COLLECTIONS } from "@/lib/firebase/collections";

export const TEXT_POST_MAX_LENGTH = 500;
export const AUTHOR_NAME_MAX_LENGTH = 40;

export interface TextPost {
  id: string;
  authorId: string;
  authorName: string;
  text: string;
  photoUrl: string | null;
  startPhotoUrl: string | null;
  endPhotoUrl: string | null;
  durationMs: number | null;
  createdAt: Date | null;
}

export function isQuestFeedPost(post: TextPost): post is TextPost & {
  startPhotoUrl: string;
  endPhotoUrl: string;
  durationMs: number;
} {
  return post.startPhotoUrl !== null && post.endPhotoUrl !== null && post.durationMs !== null;
}

function readPhotoUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const photoUrl = value.trim();
  if (!photoUrl.startsWith("https://") || photoUrl.length > 2048) return null;
  return photoUrl;
}

function readDurationMs(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) return null;
  return value;
}

export function textPostsCollection(db: Firestore) {
  return collection(db, COLLECTIONS.feed);
}

export function readTextPost(id: string, data: Record<string, unknown>): TextPost | null {
  if (typeof data.authorId !== "string" || typeof data.text !== "string" || !data.text.trim()) {
    return null;
  }

  const authorName =
    typeof data.authorName === "string" && data.authorName.trim()
      ? data.authorName.trim()
      : "You";
  const createdAt = data.createdAt instanceof Timestamp ? data.createdAt.toDate() : null;

  return {
    id,
    authorId: data.authorId,
    authorName,
    text: data.text,
    photoUrl: readPhotoUrl(data.photoUrl),
    startPhotoUrl: readPhotoUrl(data.startPhotoUrl),
    endPhotoUrl: readPhotoUrl(data.endPhotoUrl),
    durationMs: readDurationMs(data.durationMs),
    createdAt,
  };
}

export async function saveQuestFeedPost(
  db: Firestore,
  input: {
    authorId: string;
    authorName: string;
    text: string;
    startPhotoUrl: string;
    endPhotoUrl: string;
    durationMs: number;
  },
): Promise<void> {
  await addDoc(textPostsCollection(db), {
    authorId: input.authorId,
    authorName: input.authorName,
    text: input.text,
    startPhotoUrl: input.startPhotoUrl,
    endPhotoUrl: input.endPhotoUrl,
    durationMs: input.durationMs,
    createdAt: serverTimestamp(),
  });
}

export async function savePhotoFeedPost(
  db: Firestore,
  input: {
    authorId: string;
    authorName: string;
    text: string;
    photoUrl: string;
  },
): Promise<void> {
  await addDoc(textPostsCollection(db), {
    authorId: input.authorId,
    authorName: input.authorName,
    text: input.text,
    photoUrl: input.photoUrl,
    createdAt: serverTimestamp(),
  });
}

export function formatPostedAt(value: Date | null): string {
  if (!value) return "たった今";
  return new Intl.DateTimeFormat("ja-JP", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(value);
}

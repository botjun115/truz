import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  updateDoc,
  type Firestore,
} from "firebase/firestore";
import { COLLECTIONS } from "@/lib/firebase/collections";
import { MAX_MOMENT_CARDS } from "@/types/capture";

export const TEXT_POST_MAX_LENGTH = 500;
export const AUTHOR_NAME_MAX_LENGTH = 30;

export interface TextPost {
  id: string;
  authorId: string;
  authorName: string;
  text: string;
  photoUrl: string | null;
  startPhotoUrl: string | null;
  endPhotoUrl: string | null;
  startVideoUrl: string | null;
  endVideoUrl: string | null;
  momentPhotoUrls: string[];
  momentCapturedAtMs: number[];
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

function readMomentPhotoUrls(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => readPhotoUrl(item))
    .filter((item): item is string => item !== null)
    .slice(0, MAX_MOMENT_CARDS);
}

function readDurationMs(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) return null;
  return value;
}

function readMomentCapturedAtMs(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === "number" && Number.isInteger(item) && item > 0 ? item : 0))
    .slice(0, MAX_MOMENT_CARDS);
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
      : "あなた";
  const createdAt = data.createdAt instanceof Timestamp ? data.createdAt.toDate() : null;

  return {
    id,
    authorId: data.authorId,
    authorName,
    text: data.text,
    photoUrl: readPhotoUrl(data.photoUrl),
    startPhotoUrl: readPhotoUrl(data.startPhotoUrl),
    endPhotoUrl: readPhotoUrl(data.endPhotoUrl),
    startVideoUrl: readPhotoUrl(data.startVideoUrl),
    endVideoUrl: readPhotoUrl(data.endVideoUrl),
    momentPhotoUrls: readMomentPhotoUrls(data.momentPhotoUrls),
    momentCapturedAtMs: readMomentCapturedAtMs(data.momentCapturedAtMs),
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
    momentPhotoUrls?: string[];
    momentCapturedAtMs?: number[];
    startVideoUrl?: string | null;
    endVideoUrl?: string | null;
  },
): Promise<string> {
  const momentPhotoUrls = (input.momentPhotoUrls ?? [])
    .map((url) => url.trim())
    .filter((url) => url.startsWith("https://") && url.length <= 2048)
    .slice(0, MAX_MOMENT_CARDS);
  const momentCapturedAtMs = (input.momentCapturedAtMs ?? [])
    .filter((value) => Number.isInteger(value) && value > 0)
    .slice(0, momentPhotoUrls.length);
  const startVideoUrl = readPhotoUrl(input.startVideoUrl);
  const endVideoUrl = readPhotoUrl(input.endVideoUrl);

  const created = await addDoc(textPostsCollection(db), {
    authorId: input.authorId,
    authorName: input.authorName,
    text: input.text,
    startPhotoUrl: input.startPhotoUrl,
    endPhotoUrl: input.endPhotoUrl,
    durationMs: input.durationMs,
    ...(momentPhotoUrls.length > 0 ? { momentPhotoUrls } : {}),
    ...(momentPhotoUrls.length > 0 && momentCapturedAtMs.length === momentPhotoUrls.length
      ? { momentCapturedAtMs }
      : {}),
    ...(startVideoUrl ? { startVideoUrl } : {}),
    ...(endVideoUrl ? { endVideoUrl } : {}),
    createdAt: serverTimestamp(),
  });
  return created.id;
}

export async function attachQuestFeedMedia(
  db: Firestore,
  postId: string,
  input: {
    momentPhotoUrls?: string[];
    momentCapturedAtMs?: number[];
    startVideoUrl?: string | null;
    endVideoUrl?: string | null;
  },
): Promise<void> {
  const patch: Record<string, string | string[] | number[]> = {};
  const momentPhotoUrls = (input.momentPhotoUrls ?? [])
    .map((url) => url.trim())
    .filter((url) => url.startsWith("https://") && url.length <= 2048)
    .slice(0, MAX_MOMENT_CARDS);
  const momentCapturedAtMs = (input.momentCapturedAtMs ?? [])
    .filter((value) => Number.isInteger(value) && value > 0)
    .slice(0, momentPhotoUrls.length);
  const startVideoUrl = readPhotoUrl(input.startVideoUrl);
  const endVideoUrl = readPhotoUrl(input.endVideoUrl);
  if (momentPhotoUrls.length > 0) patch.momentPhotoUrls = momentPhotoUrls;
  if (momentPhotoUrls.length > 0 && momentCapturedAtMs.length === momentPhotoUrls.length) {
    patch.momentCapturedAtMs = momentCapturedAtMs;
  }
  if (startVideoUrl) patch.startVideoUrl = startVideoUrl;
  if (endVideoUrl) patch.endVideoUrl = endVideoUrl;
  if (Object.keys(patch).length === 0) return;
  await updateDoc(doc(db, COLLECTIONS.feed, postId), patch);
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

export async function deleteOwnFeedPost(
  db: Firestore,
  postId: string,
  userId: string,
): Promise<void> {
  if (!postId || !userId) {
    throw new Error("投稿を削除できません。");
  }
  const postRef = doc(db, COLLECTIONS.feed, postId);
  const snapshot = await getDoc(postRef);
  if (!snapshot.exists()) {
    throw new Error("投稿が見つかりません。");
  }
  if (snapshot.data()?.authorId !== userId) {
    throw new Error("自分の投稿だけ削除できます。");
  }
  await deleteDoc(postRef);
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

import {
  Timestamp,
  collection,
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
  createdAt: Date | null;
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
    createdAt,
  };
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

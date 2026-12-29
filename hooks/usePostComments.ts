"use client";

import { useEffect, useState } from "react";
import { FirebaseError } from "firebase/app";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
} from "firebase/firestore";
import { useAuth } from "@/context/AuthContext";
import { COLLECTIONS } from "@/lib/firebase/collections";
import { db } from "@/lib/firebase/firebase";
import { AUTHOR_NAME_MAX_LENGTH } from "@/lib/textPost";
import { loadProfile } from "@/lib/profileStorage";
import { notifyComment, notifyQuietly } from "@/lib/notifications";
import { recordProfileComment } from "@/lib/profileComments";
import { claimProfileName } from "@/lib/uniqueName";

export interface PostComment {
  id: string;
  author: string;
  text: string;
}

interface UsePostCommentsResult {
  comments: PostComment[];
  loading: boolean;
  error: string | null;
  submitting: boolean;
  submit: (text: string) => Promise<void>;
}

function commentsCollection(postId: string) {
  return collection(db, COLLECTIONS.feed, postId, "comments");
}

function readComment(
  id: string,
  data: Record<string, unknown>,
): PostComment | null {
  if (typeof data.text !== "string" || !data.text) return null;

  const author =
    typeof data.authorName === "string" && data.authorName.trim()
      ? data.authorName
      : "あなた";

  return { id, author, text: data.text };
}

function commentErrorMessage(error: unknown, action: "read" | "write"): string {
  const code = error instanceof FirebaseError ? error.code : "unknown";
  const verb = action === "read" ? "読み取れません" : "保存できません";
  return `コメントを${verb}。`;
}

export function usePostComments(postId: string): UsePostCommentsResult {
  const { user, status } = useAuth();
  const [comments, setComments] = useState<PostComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setLoading(true);
    setError(null);

    const commentsQuery = query(
      commentsCollection(postId),
      orderBy("createdAt", "asc"),
    );

    const unsubscribe = onSnapshot(
      commentsQuery,
      (snapshot) => {
        const next: PostComment[] = [];

        for (const docSnap of snapshot.docs) {
          const mapped = readComment(docSnap.id, docSnap.data());
          if (mapped) next.push(mapped);
        }

        setComments(next);
        setLoading(false);
      },
      (listenError) => {
        setError(commentErrorMessage(listenError, "read"));
        setLoading(false);
      },
    );

    return unsubscribe;
  }, [postId]);

  const submit = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || submitting) return;
    if (status !== "authenticated" || !user) {
      setError("ログインしていないためコメントを保存できません。");
      throw new Error("ログインしていないためコメントを保存できません。");
    }

    setSubmitting(true);

    try {
      const profile = loadProfile();
      const authorName = (profile.name.trim() || "あなた").slice(0, AUTHOR_NAME_MAX_LENGTH);
      await claimProfileName(db, authorName, user.id);
      const commentRef = await addDoc(commentsCollection(postId), {
        authorId: user.id,
        authorName,
        text: trimmed,
        createdAt: serverTimestamp(),
      });
      const postSnap = await getDoc(doc(db, COLLECTIONS.feed, postId));
      const recipientId = postSnap.data()?.authorId;
      if (typeof recipientId === "string" && recipientId && recipientId !== user.id) {
        await recordProfileComment(db, user.id).catch(() => undefined);
      }
      await notifyQuietly(async () => {
        if (typeof recipientId !== "string" || !recipientId) return;
        await notifyComment({
          db,
          recipientId,
          actorId: user.id,
          actorName: authorName,
          postId,
          commentId: commentRef.id,
          text: trimmed,
        });
      });
      setError(null);
    } catch (submitError) {
      setError(
        submitError instanceof Error && !(submitError instanceof FirebaseError)
          ? submitError.message
          : commentErrorMessage(submitError, "write"),
      );
      throw submitError;
    } finally {
      setSubmitting(false);
    }
  };

  return { comments, loading, error, submitting, submit };
}

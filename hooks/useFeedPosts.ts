"use client";

import { useEffect, useState } from "react";
import { FirebaseError } from "firebase/app";
import { onSnapshot, orderBy, query } from "firebase/firestore";
import { useAuth } from "@/context/AuthContext";
import { db } from "@/lib/firebase/firebase";
import { readTextPost, textPostsCollection, type TextPost } from "@/lib/textPost";

export interface UseFeedPostsResult {
  posts: TextPost[];
  loading: boolean;
  error: string | null;
}

export function useFeedPosts(): UseFeedPostsResult {
  const { status, authError } = useAuth();
  const [posts, setPosts] = useState<TextPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status === "loading") {
      setLoading(true);
      return;
    }

    if (status !== "authenticated") {
      setPosts([]);
      setLoading(false);
      setError(authError ?? "ログインしていないため、投稿を表示できません。");
      return;
    }

    setLoading(true);
    setError(null);

    const postsQuery = query(textPostsCollection(db), orderBy("createdAt", "desc"));
    const unsubscribe = onSnapshot(
      postsQuery,
      (snapshot) => {
        const next: TextPost[] = [];
        for (const docSnap of snapshot.docs) {
          const post = readTextPost(docSnap.id, docSnap.data());
          if (post) next.push(post);
        }
        setPosts(next);
        setLoading(false);
      },
      (listenError) => {
        const code = listenError instanceof FirebaseError ? listenError.code : "unknown";
        setPosts([]);
        setLoading(false);
        setError(
          code === "permission-denied"
            ? "投稿を読み取れません (permission-denied)。ログイン済みユーザーへの読み取りがルールで許可されていません。"
            : `投稿を読み取れません (${code})`,
        );
      },
    );

    return unsubscribe;
  }, [status, authError]);

  return { posts, loading, error };
}

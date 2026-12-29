"use client";

import { useEffect, useState } from "react";
import { db } from "@/lib/firebase/firebase";
import { loadFollowerCount } from "@/lib/follows";
import { subscribeProfileCommentCount } from "@/lib/profileComments";
import { subscribeProfileShareCount } from "@/lib/profileShares";

export function useProfileLevelStats(userId: string | null): {
  followerCount: number;
  shareCount: number;
  commentCount: number;
} {
  const [stats, setStats] = useState({ followerCount: 0, shareCount: 0, commentCount: 0 });

  useEffect(() => {
    if (!userId) {
      setStats({ followerCount: 0, shareCount: 0, commentCount: 0 });
      return;
    }
    let cancelled = false;
    void loadFollowerCount(db, userId)
      .then((followerCount) => {
        if (!cancelled) setStats((current) => ({ ...current, followerCount }));
      })
      .catch(() => {
        if (!cancelled) setStats((current) => ({ ...current, followerCount: 0 }));
      });
    const unsubscribeShares = subscribeProfileShareCount(
      db,
      userId,
      (shareCount) => {
        if (!cancelled) setStats((current) => ({ ...current, shareCount }));
      },
      () => {
        if (!cancelled) setStats((current) => ({ ...current, shareCount: 0 }));
      },
    );
    const unsubscribeComments = subscribeProfileCommentCount(
      db,
      userId,
      (commentCount) => {
        if (!cancelled) setStats((current) => ({ ...current, commentCount }));
      },
      () => {
        if (!cancelled) setStats((current) => ({ ...current, commentCount: 0 }));
      },
    );
    return () => {
      cancelled = true;
      unsubscribeShares();
      unsubscribeComments();
    };
  }, [userId]);

  return stats;
}

"use client";

import { useEffect, useState } from "react";
import { db } from "@/lib/firebase/firebase";
import { doc, getDoc } from "firebase/firestore";
import { COLLECTIONS } from "@/lib/firebase/collections";
import { loadFollowerCount } from "@/lib/follows";
import { subscribeProfileCommentCount } from "@/lib/profileComments";
import { subscribeProfileShareCount } from "@/lib/profileShares";

function readTeamDayCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

export function useProfileLevelStats(userId: string | null): {
  followerCount: number;
  shareCount: number;
  commentCount: number;
  teamDayCount: number;
} {
  const [stats, setStats] = useState({
    followerCount: 0,
    shareCount: 0,
    commentCount: 0,
    teamDayCount: 0,
  });

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void loadFollowerCount(db, userId)
      .then((followerCount) => {
        if (!cancelled) setStats((current) => ({ ...current, followerCount }));
      })
      .catch(() => {
        if (!cancelled) setStats((current) => ({ ...current, followerCount: 0 }));
      });
    void getDoc(doc(db, COLLECTIONS.users, userId))
      .then((snapshot) => {
        if (!cancelled) {
          setStats((current) => ({
            ...current,
            teamDayCount: readTeamDayCount(snapshot.data()?.teamDayCount),
          }));
        }
      })
      .catch(() => {
        if (!cancelled) setStats((current) => ({ ...current, teamDayCount: 0 }));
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

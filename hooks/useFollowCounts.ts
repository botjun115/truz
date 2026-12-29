"use client";

import { useEffect, useState } from "react";
import { db } from "@/lib/firebase/firebase";
import { loadFollowingCount } from "@/lib/follows";

export function useFollowingCount(userId: string | null): number {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!userId) {
      setCount(0);
      return;
    }
    let cancelled = false;
    void loadFollowingCount(db, userId)
      .then((next) => {
        if (!cancelled) setCount(next);
      })
      .catch(() => {
        if (!cancelled) setCount(0);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  return count;
}

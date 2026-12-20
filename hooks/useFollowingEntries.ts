"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { db } from "@/lib/firebase/firebase";
import { subscribeFollowingEntries, type FollowingEntry } from "@/lib/follows";

export function useFollowingEntries(): FollowingEntry[] {
  const { user, status } = useAuth();
  const [entries, setEntries] = useState<FollowingEntry[]>([]);

  useEffect(() => {
    if (status !== "authenticated" || !user) {
      setEntries([]);
      return;
    }
    return subscribeFollowingEntries(
      db,
      user.id,
      (next) => setEntries(next),
      () => setEntries([]),
    );
  }, [status, user]);

  return entries;
}

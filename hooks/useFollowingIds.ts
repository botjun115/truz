"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { db } from "@/lib/firebase/firebase";
import { subscribeFollowingIds } from "@/lib/follows";

export function useFollowingIds(): Set<string> {
  const { user, status } = useAuth();
  const [ids, setIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (status !== "authenticated" || !user) {
      setIds(new Set());
      return;
    }
    return subscribeFollowingIds(
      db,
      user.id,
      (next) => setIds(next),
      () => setIds(new Set()),
    );
  }, [status, user]);

  return ids;
}

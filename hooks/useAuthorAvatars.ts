"use client";

import { useEffect, useState } from "react";
import { db } from "@/lib/firebase/firebase";
import { loadAuthorAvatars } from "@/lib/publicAvatar";

export function useAuthorAvatars(
  authorIds: string[],
  refreshKey = 0,
): Record<string, string> {
  const [avatars, setAvatars] = useState<Record<string, string>>({});
  const key = [...new Set(authorIds.filter((id) => id.length > 0))].sort().join("\n");

  useEffect(() => {
    const ids = key ? key.split("\n") : [];
    if (ids.length === 0) return;
    let cancelled = false;
    void loadAuthorAvatars(db, ids)
      .then((next) => {
        if (!cancelled) setAvatars(next);
      })
      .catch(() => {
        if (!cancelled) setAvatars({});
      });
    return () => {
      cancelled = true;
    };
  }, [key, refreshKey]);

  return avatars;
}

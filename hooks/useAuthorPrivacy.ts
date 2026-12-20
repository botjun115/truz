"use client";

import { useEffect, useState } from "react";
import { db } from "@/lib/firebase/firebase";
import { loadAuthorPrivacy } from "@/lib/privacy";

export function useAuthorPrivacy(authorIds: string[]): Record<string, boolean> {
  const [privacy, setPrivacy] = useState<Record<string, boolean>>({});
  const key = [...new Set(authorIds.filter((id) => id.length > 0))].sort().join("\n");

  useEffect(() => {
    const ids = key ? key.split("\n") : [];
    if (ids.length === 0) {
      setPrivacy({});
      return;
    }
    let cancelled = false;
    void loadAuthorPrivacy(db, ids)
      .then((next) => {
        if (!cancelled) setPrivacy(next);
      })
      .catch(() => {
        if (!cancelled) {
          const fallback: Record<string, boolean> = {};
          for (const id of ids) fallback[id] = false;
          setPrivacy(fallback);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [key]);

  return privacy;
}

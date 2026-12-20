"use client";

import { useEffect, useState } from "react";
import { db } from "@/lib/firebase/firebase";
import {
  cancelFollowRequest,
  followUser,
  loadFollowRelation,
  unfollowUser,
  type FollowRelation,
} from "@/lib/follows";

export function FollowButton({
  viewerId,
  viewerName,
  targetId,
}: {
  viewerId: string;
  viewerName: string;
  targetId: string;
}) {
  const [relation, setRelation] = useState<FollowRelation>("none");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void loadFollowRelation(db, viewerId, targetId)
      .then((next) => {
        if (!cancelled) setRelation(next);
      })
      .catch(() => {
        if (!cancelled) setRelation("none");
      });
    return () => {
      cancelled = true;
    };
  }, [viewerId, targetId]);

  const label =
    relation === "following" ? "Following" : relation === "requested" ? "Requested" : "Follow";

  const onClick = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (relation === "following") {
        await unfollowUser(db, viewerId, targetId);
        setRelation("none");
      } else if (relation === "requested") {
        await cancelFollowRequest(db, viewerId, targetId);
        setRelation("none");
      } else {
        setRelation(await followUser(db, viewerId, targetId, viewerName));
      }
    } catch {
      const next = await loadFollowRelation(db, viewerId, targetId).catch(() => relation);
      setRelation(next);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void onClick()}
      disabled={busy}
      className={`rounded-full px-4 py-2 text-sm font-semibold ${
        relation === "none"
          ? "bg-ink text-bg"
          : "border border-line bg-surface text-ink"
      }`}
    >
      {label}
    </button>
  );
}

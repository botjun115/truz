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
  targetIsPrivate = false,
}: {
  viewerId: string;
  viewerName: string;
  targetId: string;
  targetIsPrivate?: boolean;
}) {
  const [relation, setRelation] = useState<FollowRelation>("none");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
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
    relation === "following" ? "フォロー中" : relation === "requested" ? "リクエスト中" : "フォロー";

  const onClick = async () => {
    if (busy) return;
    if (!viewerId) {
      setError("ログインしていないためフォローできません。");
      return;
    }
    if (viewerId === targetId) {
      setError("自分自身はフォローできません。");
      return;
    }

    const previous = relation;
    const optimistic: FollowRelation =
      previous === "following" || previous === "requested"
        ? "none"
        : targetIsPrivate
          ? "requested"
          : "following";

    setBusy(true);
    setError(null);
    setRelation(optimistic);

    try {
      let next: FollowRelation = optimistic;
      if (previous === "following") {
        await unfollowUser(db, viewerId, targetId);
        next = "none";
      } else if (previous === "requested") {
        await cancelFollowRequest(db, viewerId, targetId);
        next = "none";
      } else {
        next = await followUser(db, viewerId, targetId, viewerName);
      }
      if (next !== optimistic) {
        setRelation(next);
      }
    } catch (followError) {
      const restored = await loadFollowRelation(db, viewerId, targetId).catch(() => previous);
      setRelation(restored);
      setError(
        followError instanceof Error && followError.message
          ? followError.message
          : "フォローを更新できませんでした。",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-end gap-1">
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
      {error ? <p className="max-w-40 text-right text-[11px] leading-4 text-danger">{error}</p> : null}
    </div>
  );
}

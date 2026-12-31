"use client";

import { useEffect, useState } from "react";
import { useRegisterGate } from "@/context/RegisterGateContext";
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
  fullWidth = false,
}: {
  viewerId: string;
  viewerName: string;
  targetId: string;
  targetIsPrivate?: boolean;
  fullWidth?: boolean;
}) {
  const { requireRegister } = useRegisterGate();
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
    if (!requireRegister()) return;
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
    <div className={`flex flex-col gap-1 ${fullWidth ? "items-stretch" : "items-end"}`}>
      <button
        type="button"
        onClick={() => void onClick()}
        disabled={busy}
        className={`text-sm font-semibold ${
          fullWidth
            ? "flex h-11 w-full items-center justify-center rounded-control"
            : "rounded-full px-4 py-2"
        } ${
          relation === "none"
            ? "bg-ink text-bg"
            : "border border-line bg-surface text-ink"
        }`}
      >
        {label}
      </button>
      {error ? (
        <p className={`text-[11px] leading-4 text-danger ${fullWidth ? "text-center" : "max-w-40 text-right"}`}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { loadActiveQuestMeta } from "@/lib/activeQuestStorage";
import { COLLECTIONS } from "@/lib/firebase/collections";
import { db } from "@/lib/firebase/firebase";
import { readPublicAvatarUrl } from "@/lib/publicAvatar";
import type { AppNotification } from "@/types/notification";

function readPostPhotos(data: Record<string, unknown>): string[] {
  const startPhotoUrl = readPublicAvatarUrl(data.startPhotoUrl);
  const endPhotoUrl = readPublicAvatarUrl(data.endPhotoUrl);
  const photoUrl = readPublicAvatarUrl(data.photoUrl);
  if (startPhotoUrl && endPhotoUrl) return [startPhotoUrl, endPhotoUrl];
  if (startPhotoUrl) return [startPhotoUrl];
  if (photoUrl) return [photoUrl];
  if (endPhotoUrl) return [endPhotoUrl];
  return [];
}

export function useNotificationPhotos(
  notifications: AppNotification[],
  userId: string | null,
  avatars: Record<string, string>,
): Record<string, string[]> {
  const [photos, setPhotos] = useState<Record<string, string[]>>({});
  const key = notifications
    .map((notification) => `${notification.id}:${notification.type}:${notification.postId}:${notification.actorId}`)
    .join("|");
  const avatarKey = Object.keys(avatars)
    .sort()
    .map((id) => `${id}:${avatars[id]}`)
    .join("|");

  useEffect(() => {
    let cancelled = false;
    const postIds = [
      ...new Set(
        notifications
          .filter((notification) => notification.type === "comment" || notification.type === "like")
          .map((notification) => notification.postId)
          .filter((postId) => postId.length > 0),
      ),
    ];

    void Promise.all(
      postIds.map(async (postId) => {
        try {
          const snap = await getDoc(doc(db, COLLECTIONS.feed, postId));
          return [postId, snap.exists() ? readPostPhotos(snap.data()) : []] as const;
        } catch {
          return [postId, []] as const;
        }
      }),
    ).then((entries) => {
      if (cancelled) return;
      const posts = Object.fromEntries(entries);
      const next: Record<string, string[]> = {};
      const questPhoto = userId ? loadActiveQuestMeta(userId)?.startPhotoUrl ?? null : null;
      for (const notification of notifications) {
        if (notification.type === "comment" || notification.type === "like") {
          next[notification.id] = posts[notification.postId] ?? [];
          continue;
        }
        if (notification.type === "quest_checkin") {
          next[notification.id] = questPhoto ? [questPhoto] : [];
          continue;
        }
        next[notification.id] = [];
      }
      setPhotos(next);
    });

    return () => {
      cancelled = true;
    };
  }, [avatarKey, avatars, key, notifications, userId]);

  return photos;
}

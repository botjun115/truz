import "server-only";

import {
  readStringField,
  shareStoreGet,
} from "@/lib/server/shareFirestore";
import { readQuestReminder } from "@/lib/server/questReminders";

const R2_PUBLIC_PREFIX = "https://pub-fe540460f66949e39ed706f73b6a2af5.r2.dev/";

function readPublicMediaUrl(value: string | null): string | null {
  if (!value) return null;
  if (!value.startsWith(R2_PUBLIC_PREFIX) || value.length > 2048) return null;
  return value;
}

async function loadPostPhoto(postId: string): Promise<string | null> {
  if (!postId) return null;
  try {
    const postDoc = await shareStoreGet(`feed/${postId}`);
    return (
      readPublicMediaUrl(readStringField(postDoc?.fields, "startPhotoUrl")) ??
      readPublicMediaUrl(readStringField(postDoc?.fields, "photoUrl")) ??
      readPublicMediaUrl(readStringField(postDoc?.fields, "endPhotoUrl"))
    );
  } catch {
    return null;
  }
}

async function loadUserPhoto(userId: string): Promise<string | null> {
  if (!userId) return null;
  try {
    const userDoc = await shareStoreGet(`users/${userId}`);
    return (
      readPublicMediaUrl(readStringField(userDoc?.fields, "avatarUrl")) ??
      readPublicMediaUrl(readStringField(userDoc?.fields, "coverUrl"))
    );
  } catch {
    return null;
  }
}

export async function relatedNotificationPhoto(input: {
  type: string;
  actorId: string;
  postId: string;
  recipientId: string;
}): Promise<string | null> {
  if (input.type === "comment" || input.type === "like") {
    return loadPostPhoto(input.postId);
  }
  if (
    input.type === "follow" ||
    input.type === "follow_request" ||
    input.type === "follow_accepted"
  ) {
    return loadUserPhoto(input.actorId);
  }
  if (input.type === "quest_checkin") {
    try {
      const reminder = await readQuestReminder(input.recipientId);
      return readPublicMediaUrl(reminder?.startPhotoUrl ?? null);
    } catch {
      return null;
    }
  }
  return null;
}

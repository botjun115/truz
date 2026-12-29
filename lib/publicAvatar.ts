import {
  collection,
  doc,
  documentId,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
  type Firestore,
} from "firebase/firestore";
import { COLLECTIONS } from "@/lib/firebase/collections";
import { uploadQuestPhoto } from "@/lib/media/uploadQuestPhoto";

const R2_PUBLIC_PREFIX = "https://pub-fe540460f66949e39ed706f73b6a2af5.r2.dev/";

export function readPublicAvatarUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const url = value.trim();
  if (!url.startsWith(R2_PUBLIC_PREFIX) || url.length > 2048) return null;
  return url;
}

export function avatarUrlBelongsToUser(url: string, uid: string): boolean {
  return url.includes(`/users/${uid}/`);
}

export function resolveOwnAvatarUrl(profile: {
  avatarDataUrl: string | null;
  avatarPublicUrl?: string | null;
}): string | null {
  if (profile.avatarDataUrl?.startsWith("data:")) return profile.avatarDataUrl;
  return profile.avatarPublicUrl ?? profile.avatarDataUrl;
}

export function resolveOwnCoverUrl(profile: {
  coverDataUrl: string | null;
  coverPublicUrl?: string | null;
}): string | null {
  if (profile.coverDataUrl?.startsWith("data:")) return profile.coverDataUrl;
  return profile.coverPublicUrl ?? profile.coverDataUrl;
}

export async function loadUserAvatar(db: Firestore, uid: string): Promise<string | null> {
  const snapshot = await getDoc(doc(db, COLLECTIONS.users, uid));
  if (!snapshot.exists()) return null;
  return readPublicAvatarUrl(snapshot.data().avatarUrl);
}

export async function loadUserCover(db: Firestore, uid: string): Promise<string | null> {
  const snapshot = await getDoc(doc(db, COLLECTIONS.users, uid));
  if (!snapshot.exists()) return null;
  return readPublicAvatarUrl(snapshot.data().coverUrl);
}

export async function publishProfileAvatar(dataUrl: string, idToken: string): Promise<string> {
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  const uploaded = await uploadQuestPhoto({
    file: blob,
    contentType: blob.type || "image/jpeg",
    idToken,
  });
  return uploaded.publicUrl;
}

export async function saveUserAvatar(db: Firestore, uid: string, avatarUrl: string): Promise<void> {
  await setDoc(doc(db, COLLECTIONS.users, uid), { avatarUrl }, { merge: true });
}

export async function saveUserCover(db: Firestore, uid: string, coverUrl: string): Promise<void> {
  await setDoc(doc(db, COLLECTIONS.users, uid), { coverUrl }, { merge: true });
}

export async function loadAuthorAvatars(
  db: Firestore,
  authorIds: string[],
): Promise<Record<string, string>> {
  const ids = [...new Set(authorIds.filter((id) => id.length > 0))];
  const avatars: Record<string, string> = {};
  for (let index = 0; index < ids.length; index += 10) {
    const chunk = ids.slice(index, index + 10);
    const snapshot = await getDocs(
      query(collection(db, COLLECTIONS.users), where(documentId(), "in", chunk)),
    );
    snapshot.forEach((userDoc) => {
      const url = readPublicAvatarUrl(userDoc.data().avatarUrl);
      if (url) avatars[userDoc.id] = url;
    });
  }
  return avatars;
}

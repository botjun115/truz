import { FirebaseError } from "firebase/app";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Firestore,
  type Unsubscribe,
} from "firebase/firestore";
import { COLLECTIONS } from "@/lib/firebase/collections";
import {
  notifyFollow,
  notifyFollowAccepted,
  notifyFollowRequest,
  notifyQuietly,
} from "@/lib/notifications";
import { loadUserPrivacy } from "@/lib/privacy";

export type FollowRelation = "none" | "requested" | "following";

export interface FollowRequest {
  id: string;
  fromId: string;
  fromName: string;
}

export interface FollowEstablishedEvent {
  followerId: string;
  followedId: string;
}

export interface FollowingEntry {
  id: string;
  createdAtMs: number;
}

type FollowEstablishedListener = (event: FollowEstablishedEvent) => void;

const followEstablishedListeners = new Set<FollowEstablishedListener>();

export function followDocId(followerId: string, followedId: string): string {
  return `${followerId}_${followedId}`;
}

export function followRequestDocId(fromId: string, toId: string): string {
  return `${fromId}_${toId}`;
}

export function subscribeFollowEstablished(
  listener: FollowEstablishedListener,
): () => void {
  followEstablishedListeners.add(listener);
  return () => {
    followEstablishedListeners.delete(listener);
  };
}

function emitFollowEstablished(event: FollowEstablishedEvent): void {
  for (const listener of followEstablishedListeners) {
    listener(event);
  }
}

function isPermissionDenied(error: unknown): boolean {
  return error instanceof FirebaseError && error.code === "permission-denied";
}

function assertFollowActors(viewerId: string, targetId: string): void {
  if (!viewerId) {
    throw new Error("ログインしていないためフォローできません。");
  }
  if (!targetId) {
    throw new Error("フォロー対象が見つかりません。");
  }
  if (viewerId === targetId) {
    throw new Error("自分自身はフォローできません。");
  }
}

async function loadFollowRequestExists(
  db: Firestore,
  viewerId: string,
  targetId: string,
): Promise<boolean> {
  try {
    const requestSnap = await getDoc(
      doc(db, COLLECTIONS.followRequests, followRequestDocId(viewerId, targetId)),
    );
    return requestSnap.exists();
  } catch (error) {
    if (isPermissionDenied(error)) return false;
    throw error;
  }
}

export async function loadFollowRelation(
  db: Firestore,
  viewerId: string,
  targetId: string,
): Promise<FollowRelation> {
  if (!viewerId || !targetId || viewerId === targetId) return "none";
  const followSnap = await getDoc(doc(db, COLLECTIONS.follows, followDocId(viewerId, targetId)));
  if (followSnap.exists()) return "following";
  return (await loadFollowRequestExists(db, viewerId, targetId)) ? "requested" : "none";
}

export async function followUser(
  db: Firestore,
  viewerId: string,
  targetId: string,
  viewerName: string,
): Promise<FollowRelation> {
  assertFollowActors(viewerId, targetId);
  const current = await loadFollowRelation(db, viewerId, targetId);
  if (current !== "none") return current;

  const isPrivate = await loadUserPrivacy(db, targetId);
  if (isPrivate) {
    await setDoc(doc(db, COLLECTIONS.followRequests, followRequestDocId(viewerId, targetId)), {
      fromId: viewerId,
      toId: targetId,
      fromName: viewerName.trim().slice(0, 30) || "ユーザー",
      createdAt: serverTimestamp(),
    });
    await notifyQuietly(() =>
      notifyFollowRequest({
        db,
        recipientId: targetId,
        actorId: viewerId,
        actorName: viewerName,
      }),
    );
    return "requested";
  }

  await setDoc(doc(db, COLLECTIONS.follows, followDocId(viewerId, targetId)), {
    followerId: viewerId,
    followedId: targetId,
    createdAt: serverTimestamp(),
  });
  emitFollowEstablished({ followerId: viewerId, followedId: targetId });
  await notifyQuietly(() =>
    notifyFollow({
      db,
      recipientId: targetId,
      actorId: viewerId,
      actorName: viewerName,
    }),
  );
  return "following";
}

export async function unfollowUser(
  db: Firestore,
  viewerId: string,
  targetId: string,
): Promise<void> {
  assertFollowActors(viewerId, targetId);
  await deleteDoc(doc(db, COLLECTIONS.follows, followDocId(viewerId, targetId)));
  if (await loadFollowRequestExists(db, viewerId, targetId)) {
    await deleteDoc(doc(db, COLLECTIONS.followRequests, followRequestDocId(viewerId, targetId)));
  }
}

export async function cancelFollowRequest(
  db: Firestore,
  viewerId: string,
  targetId: string,
): Promise<void> {
  assertFollowActors(viewerId, targetId);
  await deleteDoc(doc(db, COLLECTIONS.followRequests, followRequestDocId(viewerId, targetId)));
}

export async function approveFollowRequest(
  db: Firestore,
  ownerId: string,
  fromId: string,
  ownerName = "ユーザー",
): Promise<void> {
  if (!ownerId || !fromId || ownerId === fromId) {
    throw new Error("フォローリクエストを承認できません。");
  }
  await setDoc(doc(db, COLLECTIONS.follows, followDocId(fromId, ownerId)), {
    followerId: fromId,
    followedId: ownerId,
    createdAt: serverTimestamp(),
  });
  await deleteDoc(doc(db, COLLECTIONS.followRequests, followRequestDocId(fromId, ownerId)));
  emitFollowEstablished({ followerId: fromId, followedId: ownerId });
  await notifyQuietly(() =>
    notifyFollowAccepted({
      db,
      recipientId: fromId,
      actorId: ownerId,
      actorName: ownerName,
    }),
  );
}

export async function denyFollowRequest(
  db: Firestore,
  ownerId: string,
  fromId: string,
): Promise<void> {
  await deleteDoc(doc(db, COLLECTIONS.followRequests, followRequestDocId(fromId, ownerId)));
}

function readCreatedAtMs(value: unknown): number {
  if (value && typeof value === "object" && "toMillis" in value) {
    const toMillis = (value as { toMillis?: unknown }).toMillis;
    if (typeof toMillis === "function") {
      const millis = toMillis.call(value);
      if (typeof millis === "number" && Number.isFinite(millis)) return millis;
    }
  }
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number" && Number.isFinite(value)) return value;
  return 0;
}

export function subscribeFollowingEntries(
  db: Firestore,
  viewerId: string,
  onChange: (entries: FollowingEntry[]) => void,
  onError: () => void,
): Unsubscribe {
  return onSnapshot(
    query(collection(db, COLLECTIONS.follows), where("followerId", "==", viewerId)),
    (snapshot) => {
      const entries: FollowingEntry[] = [];
      snapshot.forEach((followDoc) => {
        const data = followDoc.data();
        const followedId = data.followedId;
        if (typeof followedId !== "string" || !followedId || followedId === viewerId) return;
        entries.push({
          id: followedId,
          createdAtMs: readCreatedAtMs(data.createdAt),
        });
      });
      entries.sort((left, right) => right.createdAtMs - left.createdAtMs || left.id.localeCompare(right.id));
      onChange(entries);
    },
    () => onError(),
  );
}

export function subscribeFollowingIds(
  db: Firestore,
  viewerId: string,
  onChange: (ids: Set<string>) => void,
  onError: () => void,
): Unsubscribe {
  return subscribeFollowingEntries(
    db,
    viewerId,
    (entries) => onChange(new Set(entries.map((entry) => entry.id))),
    onError,
  );
}

export function subscribeIncomingFollowRequests(
  db: Firestore,
  ownerId: string,
  onChange: (requests: FollowRequest[]) => void,
  onError: () => void,
): Unsubscribe {
  return onSnapshot(
    query(collection(db, COLLECTIONS.followRequests), where("toId", "==", ownerId)),
    (snapshot) => {
      const requests: FollowRequest[] = [];
      snapshot.forEach((requestDoc) => {
        const data = requestDoc.data();
        if (typeof data.fromId !== "string" || !data.fromId) return;
        requests.push({
          id: requestDoc.id,
          fromId: data.fromId,
          fromName:
            typeof data.fromName === "string" && data.fromName.trim()
              ? data.fromName.trim()
              : "ユーザー",
        });
      });
      onChange(requests);
    },
    () => onError(),
  );
}

export async function loadFollowingIds(db: Firestore, viewerId: string): Promise<Set<string>> {
  const snapshot = await getDocs(
    query(collection(db, COLLECTIONS.follows), where("followerId", "==", viewerId)),
  );
  const ids = new Set<string>();
  snapshot.forEach((followDoc) => {
    const followedId = followDoc.data().followedId;
    if (typeof followedId === "string" && followedId) ids.add(followedId);
  });
  return ids;
}

export async function loadFollowingCount(db: Firestore, userId: string): Promise<number> {
  const snapshot = await getDocs(
    query(collection(db, COLLECTIONS.follows), where("followerId", "==", userId)),
  );
  return snapshot.size;
}

export async function loadFollowerCount(db: Firestore, userId: string): Promise<number> {
  const snapshot = await getDocs(
    query(collection(db, COLLECTIONS.follows), where("followedId", "==", userId)),
  );
  return snapshot.size;
}

export async function loadRegisteredUsers(
  db: Firestore,
): Promise<Array<{ id: string; name: string }>> {
  const snapshot = await getDocs(collection(db, "usernames"));
  const people: Array<{ id: string; name: string }> = [];
  const seen = new Set<string>();
  snapshot.forEach((nameDoc) => {
    const data = nameDoc.data();
    if (typeof data.uid !== "string" || !data.uid || seen.has(data.uid)) return;
    if (typeof data.name !== "string" || !data.name.trim()) return;
    seen.add(data.uid);
    people.push({ id: data.uid, name: data.name.trim() });
  });
  return people;
}

export async function loadUserDisplayNames(
  db: Firestore,
  userIds: string[],
  knownNames: Record<string, string> = {},
): Promise<Record<string, string>> {
  const names: Record<string, string> = { ...knownNames };
  const missing = [...new Set(userIds.filter((id) => id && !names[id]))];
  for (let index = 0; index < missing.length; index += 10) {
    const chunk = missing.slice(index, index + 10);
    const snapshot = await getDocs(
      query(collection(db, "usernames"), where("uid", "in", chunk)),
    );
    snapshot.forEach((nameDoc) => {
      const data = nameDoc.data();
      if (typeof data.uid !== "string" || typeof data.name !== "string") return;
      const trimmed = data.name.trim();
      if (!trimmed || names[data.uid]) return;
      names[data.uid] = trimmed;
    });
  }
  for (const id of userIds) {
    if (!names[id]) names[id] = "ユーザー";
  }
  return names;
}

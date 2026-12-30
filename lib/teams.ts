import { FirebaseError } from "firebase/app";
import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type DocumentReference,
  type DocumentSnapshot,
  type Firestore,
  type Query,
  type QuerySnapshot,
  type Timestamp,
  type Unsubscribe,
} from "firebase/firestore";
import {
  COLLECTIONS,
  teamInviteDocId,
  teamMemberDocId,
} from "@/lib/firebase/collections";
import { loadUserDisplayNames } from "@/lib/follows";
import { notifyQuietly, notifyTeamInvite } from "@/lib/notifications";
import { tokyoDateParts } from "@/lib/questCheckin";
import { TEAM_INITIAL_LEVEL } from "@/types/team";
import type { Team, TeamInvite } from "@/types/team";

export const TEAM_NAME_MAX = 40;

async function retryTeamRead<T>(task: () => Promise<T>, attempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await task();
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => {
        setTimeout(resolve, 350 * (attempt + 1));
      });
    }
  }
  throw lastError;
}

function isPermissionDenied(error: unknown): boolean {
  return error instanceof FirebaseError && error.code === "permission-denied";
}

function readDocOnce(ref: DocumentReference): Promise<DocumentSnapshot> {
  return new Promise((resolve, reject) => {
    let stop: Unsubscribe = () => undefined;
    stop = onSnapshot(
      ref,
      { includeMetadataChanges: true },
      (snapshot) => {
        if (snapshot.metadata.fromCache) return;
        stop();
        resolve(snapshot);
      },
      (error) => {
        stop();
        reject(error);
      },
    );
  });
}

function readQueryOnce(target: Query): Promise<QuerySnapshot> {
  return new Promise((resolve, reject) => {
    let stop: Unsubscribe = () => undefined;
    stop = onSnapshot(
      target,
      { includeMetadataChanges: true },
      (snapshot) => {
        if (snapshot.metadata.fromCache) return;
        stop();
        resolve(snapshot);
      },
      (error) => {
        stop();
        reject(error);
      },
    );
  });
}

async function loadFollowingIdsOnce(db: Firestore, viewerId: string): Promise<Set<string>> {
  const snapshot = await readQueryOnce(
    query(collection(db, COLLECTIONS.follows), where("followerId", "==", viewerId)),
  );
  const ids = new Set<string>();
  snapshot.forEach((followDoc) => {
    const followedId = followDoc.data().followedId;
    if (typeof followedId === "string" && followedId) ids.add(followedId);
  });
  return ids;
}

async function isFollowingOnce(db: Firestore, fromId: string, toId: string): Promise<boolean> {
  const snapshot = await readDocOnce(doc(db, COLLECTIONS.follows, `${fromId}_${toId}`));
  return snapshot.exists();
}

function readDate(value: unknown): Date | null {
  if (value && typeof value === "object" && "toDate" in value) {
    const toDate = (value as Timestamp).toDate;
    if (typeof toDate === "function") {
      const date = toDate.call(value);
      if (date instanceof Date && !Number.isNaN(date.getTime())) return date;
    }
  }
  return null;
}

function readStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.length > 0);
}

export function normalizeTeamName(name: string): string {
  return name.trim().slice(0, TEAM_NAME_MAX);
}

export function readTeam(id: string, data: Record<string, unknown>): Team | null {
  if (typeof data.name !== "string" || !data.name.trim()) return null;
  if (typeof data.ownerId !== "string" || !data.ownerId) return null;
  const memberIds = readStringList(data.memberIds);
  const memberOrder = readStringList(data.memberOrder);
  if (memberIds.length === 0 || memberOrder.length === 0) return null;
  const level = typeof data.level === "number" && Number.isInteger(data.level) ? data.level : TEAM_INITIAL_LEVEL;
  const levelUpdatedOn =
    typeof data.levelUpdatedOn === "string" && data.levelUpdatedOn ? data.levelUpdatedOn : "";
  return {
    id,
    name: data.name.trim(),
    ownerId: data.ownerId,
    memberIds,
    memberOrder,
    createdAt: readDate(data.createdAt),
    level,
    levelUpdatedOn,
  };
}

function readInvite(id: string, data: Record<string, unknown>): TeamInvite | null {
  if (typeof data.teamId !== "string" || !data.teamId) return null;
  if (typeof data.fromId !== "string" || !data.fromId) return null;
  if (typeof data.toId !== "string" || !data.toId) return null;
  if (data.status !== "pending") return null;
  return {
    id,
    teamId: data.teamId,
    fromId: data.fromId,
    toId: data.toId,
    fromName: typeof data.fromName === "string" && data.fromName.trim() ? data.fromName.trim() : "ユーザー",
    status: "pending",
    createdAt: readDate(data.createdAt),
  };
}

export async function createTeam(
  db: Firestore,
  uid: string,
  rawName: string,
): Promise<string> {
  if (!uid) throw new Error("ログインしていないためチームを作れません。");
  const name = normalizeTeamName(rawName);
  if (!name) throw new Error("チーム名を入力してください。");

  const teamRef = doc(collection(db, COLLECTIONS.teams));
  const memberRef = doc(db, COLLECTIONS.teamMembers, teamMemberDocId(teamRef.id, uid));
  const batch = writeBatch(db);
  batch.set(teamRef, {
    name,
    ownerId: uid,
    memberIds: [uid],
    memberOrder: [uid],
    createdAt: serverTimestamp(),
    level: TEAM_INITIAL_LEVEL,
    levelUpdatedOn: tokyoDateParts(Date.now()).yyyymmdd,
  });
  batch.set(memberRef, {
    teamId: teamRef.id,
    uid,
    role: "owner",
    joinedAt: serverTimestamp(),
  });
  await batch.commit();
  return teamRef.id;
}

export async function loadTeam(db: Firestore, teamId: string): Promise<Team | null> {
  if (!teamId) return null;
  try {
    const snapshot = await readDocOnce(doc(db, COLLECTIONS.teams, teamId));
    if (!snapshot.exists()) return null;
    return readTeam(snapshot.id, snapshot.data());
  } catch (error) {
    if (isPermissionDenied(error)) return null;
    throw error;
  }
}

export function subscribeTeam(
  db: Firestore,
  teamId: string,
  onChange: (team: Team | null) => void,
  onError: () => void,
): Unsubscribe {
  if (!teamId) {
    onChange(null);
    return () => undefined;
  }
  return onSnapshot(
    doc(db, COLLECTIONS.teams, teamId),
    (snapshot) => {
      if (!snapshot.exists()) {
        onChange(null);
        return;
      }
      onChange(readTeam(snapshot.id, snapshot.data()));
    },
    (error) => {
      if (isPermissionDenied(error)) {
        onChange(null);
        return;
      }
      onError();
    },
  );
}

export function subscribeMyTeams(
  db: Firestore,
  uid: string,
  onChange: (teams: Team[]) => void,
  onError: () => void,
): Unsubscribe {
  return onSnapshot(
    query(collection(db, COLLECTIONS.teams), where("memberIds", "array-contains", uid)),
    (snapshot) => {
      const teams: Team[] = [];
      snapshot.forEach((teamDoc) => {
        const team = readTeam(teamDoc.id, teamDoc.data());
        if (team) teams.push(team);
      });
      teams.sort((left, right) => {
        const leftTime = left.createdAt?.getTime() ?? 0;
        const rightTime = right.createdAt?.getTime() ?? 0;
        return rightTime - leftTime || left.name.localeCompare(right.name, "ja");
      });
      onChange(teams);
    },
    () => onError(),
  );
}

export function subscribeIncomingTeamInvites(
  db: Firestore,
  uid: string,
  onChange: (invites: TeamInvite[]) => void,
  onError: () => void,
): Unsubscribe {
  return onSnapshot(
    query(collection(db, COLLECTIONS.teamInvites), where("toId", "==", uid)),
    (snapshot) => {
      const invites: TeamInvite[] = [];
      snapshot.forEach((inviteDoc) => {
        const invite = readInvite(inviteDoc.id, inviteDoc.data());
        if (invite) invites.push(invite);
      });
      invites.sort((left, right) => {
        const leftTime = left.createdAt?.getTime() ?? 0;
        const rightTime = right.createdAt?.getTime() ?? 0;
        return rightTime - leftTime;
      });
      onChange(invites);
    },
    () => onError(),
  );
}

export async function loadTeamDisplayNames(
  db: Firestore,
  userIds: string[],
  knownNames: Record<string, string> = {},
): Promise<Record<string, string>> {
  return retryTeamRead(() => loadUserDisplayNames(db, userIds, knownNames));
}

export async function loadInvitableFollows(
  db: Firestore,
  uid: string,
  memberIds: string[],
): Promise<Array<{ id: string; name: string }>> {
  const following = await retryTeamRead(() => loadFollowingIdsOnce(db, uid));
  const memberSet = new Set(memberIds);
  const ids = [...following].filter((id) => id !== uid && !memberSet.has(id));
  const names = await loadTeamDisplayNames(db, ids);
  return ids
    .map((id) => ({ id, name: names[id] ?? "ユーザー" }))
    .sort((left, right) => left.name.localeCompare(right.name, "ja"));
}

export async function inviteFollowedUser(input: {
  db: Firestore;
  teamId: string;
  fromId: string;
  fromName: string;
  toId: string;
}): Promise<void> {
  const { db, teamId, fromId, toId } = input;
  const fromName = input.fromName.trim().slice(0, 30);
  if (!fromId) throw new Error("ログインしていないため招待できません。");
  if (!teamId || !toId) throw new Error("招待相手が見つかりません。");
  if (fromId === toId) throw new Error("自分自身は招待できません。");
  if (!fromName) throw new Error("表示名を確認できませんでした。");

  const following = await isFollowingOnce(db, fromId, toId);
  if (!following) {
    throw new Error("フォロー中のユーザーだけ招待できます。");
  }

  const team = await loadTeam(db, teamId);
  if (!team || !team.memberIds.includes(fromId)) {
    throw new Error("このチームに招待する権限がありません。");
  }
  if (team.memberIds.includes(toId)) {
    throw new Error("このユーザーはすでに参加しています。");
  }

  const inviteRef = doc(db, COLLECTIONS.teamInvites, teamInviteDocId(teamId, toId));
  const existing = await readDocOnce(inviteRef);
  if (existing.exists()) {
    throw new Error("このユーザーはすでに招待しています。");
  }

  const batch = writeBatch(db);
  batch.set(inviteRef, {
    teamId,
    fromId,
    toId,
    fromName,
    status: "pending",
    createdAt: serverTimestamp(),
  });
  await batch.commit();
  await notifyQuietly(() =>
    notifyTeamInvite({
      db,
      recipientId: toId,
      actorId: fromId,
      actorName: fromName,
      teamId,
      teamName: team.name,
    }),
  );
}

export async function acceptTeamInvite(
  db: Firestore,
  uid: string,
  invite: TeamInvite,
): Promise<void> {
  if (!uid) throw new Error("ログインしていないため参加できません。");
  if (invite.toId !== uid) throw new Error("この招待には参加できません。");

  const teamRef = doc(db, COLLECTIONS.teams, invite.teamId);
  const memberRef = doc(db, COLLECTIONS.teamMembers, teamMemberDocId(invite.teamId, uid));
  const inviteRef = doc(db, COLLECTIONS.teamInvites, invite.id);
  const batch = writeBatch(db);
  batch.update(teamRef, {
    memberIds: arrayUnion(uid),
    memberOrder: arrayUnion(uid),
  });
  batch.set(memberRef, {
    teamId: invite.teamId,
    uid,
    role: "member",
    joinedAt: serverTimestamp(),
  });
  batch.delete(inviteRef);
  await batch.commit();
}

export async function leaveTeam(db: Firestore, teamId: string, uid: string): Promise<void> {
  if (!uid) throw new Error("ログインしていないためチームを抜けられません。");
  if (!teamId) throw new Error("チームが見つかりません。");

  const team = await loadTeam(db, teamId);
  if (!team || !team.memberIds.includes(uid)) {
    throw new Error("このチームには参加していません。");
  }
  if (team.ownerId === uid) {
    throw new Error("作成者はチームを抜けられません。");
  }

  const memberIds = team.memberIds.filter((memberId) => memberId !== uid);
  const memberOrder = team.memberOrder.filter((memberId) => memberId !== uid);
  if (memberIds.length === 0 || memberOrder.length === 0) {
    throw new Error("チームを抜けられませんでした。");
  }

  const batch = writeBatch(db);
  batch.update(doc(db, COLLECTIONS.teams, teamId), {
    memberIds,
    memberOrder,
  });
  batch.delete(doc(db, COLLECTIONS.teamMembers, teamMemberDocId(teamId, uid)));
  await batch.commit();
}

export async function declineTeamInvite(
  db: Firestore,
  uid: string,
  invite: TeamInvite,
): Promise<void> {
  if (!uid || invite.toId !== uid) {
    throw new Error("この招待は取り消せません。");
  }
  await deleteDoc(doc(db, COLLECTIONS.teamInvites, invite.id));
}

import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Firestore,
  type Timestamp,
  type Unsubscribe,
} from "firebase/firestore";
import { COLLECTIONS, teamDayDocId } from "@/lib/firebase/collections";
import { tokyoDateParts } from "@/lib/questCheckin";
import { notifyQuietly, notifyTeamGoal } from "@/lib/notifications";
import { loadTeam } from "@/lib/teams";
import type { TeamDay } from "@/types/team";

export const TEAM_GOAL_MAX = 40;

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

export function tokyoDayNumber(nowMs: number = Date.now()): number {
  const { year, month, day } = tokyoDateParts(nowMs);
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

export function tokyoDayNumberFromYyyymmdd(yyyymmdd: string): number | null {
  if (!/^[0-9]{8}$/.test(yyyymmdd)) return null;
  const year = Number(yyyymmdd.slice(0, 4));
  const month = Number(yyyymmdd.slice(4, 6));
  const day = Number(yyyymmdd.slice(6, 8));
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

export function teamSetterId(memberOrder: string[], dayNumber: number): string | null {
  if (memberOrder.length === 0) return null;
  const index = ((dayNumber % memberOrder.length) + memberOrder.length) % memberOrder.length;
  return memberOrder[index] ?? null;
}

export function todayTeamSetterId(memberOrder: string[], nowMs: number = Date.now()): string | null {
  return teamSetterId(memberOrder, tokyoDayNumber(nowMs));
}

export function readTeamDay(id: string, data: Record<string, unknown>): TeamDay | null {
  if (typeof data.teamId !== "string" || !data.teamId) return null;
  if (typeof data.date !== "string" || !data.date) return null;
  if (typeof data.goal !== "string" || !data.goal.trim()) return null;
  if (typeof data.setterId !== "string" || !data.setterId) return null;
  return {
    id,
    teamId: data.teamId,
    date: data.date,
    goal: data.goal.trim(),
    setterId: data.setterId,
    setterName:
      typeof data.setterName === "string" && data.setterName.trim() ? data.setterName.trim() : "ユーザー",
    setAt: readDate(data.setAt),
  };
}

export function subscribeTeamDay(
  db: Firestore,
  teamId: string,
  yyyymmdd: string,
  onChange: (day: TeamDay | null) => void,
  onError: () => void,
): Unsubscribe {
  if (!teamId || !yyyymmdd) {
    onChange(null);
    return () => undefined;
  }
  return onSnapshot(
    doc(db, COLLECTIONS.teamDays, teamDayDocId(teamId, yyyymmdd)),
    (snapshot) => {
      if (!snapshot.exists()) {
        onChange(null);
        return;
      }
      onChange(readTeamDay(snapshot.id, snapshot.data()));
    },
    () => onError(),
  );
}

export async function setTeamDailyGoal(input: {
  db: Firestore;
  teamId: string;
  uid: string;
  setterName: string;
  goal: string;
  nowMs?: number;
}): Promise<void> {
  const { db, teamId, uid } = input;
  const setterName = input.setterName.trim().slice(0, 30);
  const goal = input.goal.trim().slice(0, TEAM_GOAL_MAX);
  const nowMs = input.nowMs ?? Date.now();
  if (!uid) throw new Error("ログインしていないため目標を決められません。");
  if (!teamId) throw new Error("チームが見つかりません。");
  if (!setterName) throw new Error("表示名を確認できませんでした。");
  if (!goal) throw new Error("目標を入力してください。");

  const team = await loadTeam(db, teamId);
  if (!team || !team.memberIds.includes(uid)) {
    throw new Error("このチームの目標は決められません。");
  }

  const setterId = todayTeamSetterId(team.memberOrder, nowMs);
  if (setterId !== uid) {
    throw new Error("今日の担当者だけが目標を決められます。");
  }

  const date = tokyoDateParts(nowMs).yyyymmdd;
  await setDoc(doc(db, COLLECTIONS.teamDays, teamDayDocId(teamId, date)), {
    teamId,
    date,
    goal,
    setterId: uid,
    setterName,
    setAt: serverTimestamp(),
  });

  for (const memberId of team.memberIds) {
    if (memberId === uid) continue;
    await notifyQuietly(() =>
      notifyTeamGoal({
        db,
        recipientId: memberId,
        actorId: uid,
        actorName: setterName,
        teamId,
        date,
        goal,
      }),
    );
  }
}

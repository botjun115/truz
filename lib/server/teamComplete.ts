import "server-only";

import { teamCompletionDocId, teamDayDocId } from "@/lib/firebase/collections";
import { tokyoDateParts } from "@/lib/questCheckin";
import {
  readTeamStringField,
  readTeamStringList,
  teamStoreCreate,
  teamStoreDisplayName,
  teamStoreGet,
} from "@/lib/server/teamFirestore";
import {
  teamCompleteMessage,
  teamCompleteNotificationId,
  writeTeamServerNotification,
} from "@/lib/server/teamNotifications";

const TEAM_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const UID_PATTERN = /^[A-Za-z0-9:_-]{1,128}$/;
const R2_PUBLIC_PREFIX = "https://pub-fe540460f66949e39ed706f73b6a2af5.r2.dev/";
const VIDEO_FILE_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(mp4|webm|mov)$/i;

export class TeamCompleteError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "TeamCompleteError";
    this.status = status;
    this.code = code;
  }
}

function stringField(value: string) {
  return { stringValue: value };
}

function timestampField(value: string) {
  return { timestampValue: value };
}

function requireTeamId(value: unknown): string {
  if (typeof value !== "string" || !TEAM_ID_PATTERN.test(value)) {
    throw new TeamCompleteError(400, "invalid-team", "チームを確認できませんでした。");
  }
  return value;
}

function requireVideoUrl(value: unknown, uid: string): string {
  if (typeof value !== "string") {
    throw new TeamCompleteError(400, "invalid-video", "達成動画を確認できませんでした。");
  }
  const videoUrl = value.trim();
  if (!videoUrl || videoUrl.length > 2048 || !videoUrl.startsWith(R2_PUBLIC_PREFIX)) {
    throw new TeamCompleteError(400, "invalid-video", "達成動画を確認できませんでした。");
  }

  let parsed: URL;
  try {
    parsed = new URL(videoUrl);
  } catch {
    throw new TeamCompleteError(400, "invalid-video", "達成動画を確認できませんでした。");
  }
  if (
    parsed.protocol !== "https:" ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    parsed.origin + parsed.pathname !== videoUrl
  ) {
    throw new TeamCompleteError(400, "invalid-video", "達成動画を確認できませんでした。");
  }

  const expectedPrefix = `${R2_PUBLIC_PREFIX}users/${uid}/videos/`;
  if (!videoUrl.startsWith(expectedPrefix)) {
    throw new TeamCompleteError(400, "invalid-video", "達成動画を確認できませんでした。");
  }
  const fileName = videoUrl.slice(expectedPrefix.length);
  if (!VIDEO_FILE_PATTERN.test(fileName) || fileName.includes("/") || fileName.includes("..")) {
    throw new TeamCompleteError(400, "invalid-video", "達成動画を確認できませんでした。");
  }
  return videoUrl;
}

export async function completeTeamProof(input: {
  uid: string;
  teamId: unknown;
  videoUrl: unknown;
  nowMs?: number;
}): Promise<{ teamId: string; date: string; videoUrl: string }> {
  const uid = input.uid;
  if (!UID_PATTERN.test(uid)) {
    throw new TeamCompleteError(401, "unauthorized", "ログインが必要です。");
  }

  const teamId = requireTeamId(input.teamId);
  const videoUrl = requireVideoUrl(input.videoUrl, uid);
  const date = tokyoDateParts(input.nowMs ?? Date.now()).yyyymmdd;

  const team = await teamStoreGet(`teams/${teamId}`);
  if (!team) {
    throw new TeamCompleteError(403, "not-member", "このチームでは達成できません。");
  }
  const memberIds = readTeamStringList(team, "memberIds");
  if (!memberIds.includes(uid)) {
    throw new TeamCompleteError(403, "not-member", "このチームでは達成できません。");
  }

  const day = await teamStoreGet(`teamDays/${teamDayDocId(teamId, date)}`);
  const goal = readTeamStringField(day, "goal").trim();
  const dayTeamId = readTeamStringField(day, "teamId");
  const dayDate = readTeamStringField(day, "date");
  if (!day || !goal || dayTeamId !== teamId || dayDate !== date) {
    throw new TeamCompleteError(409, "no-goal", "今日の目標がまだありません。");
  }

  const completionId = teamCompletionDocId(teamId, date, uid);
  const existing = await teamStoreGet(`teamCompletions/${completionId}`);
  if (existing) {
    throw new TeamCompleteError(409, "already-completed", "今日はすでに達成しています。");
  }

  const created = await teamStoreCreate("teamCompletions", completionId, {
    teamId: stringField(teamId),
    date: stringField(date),
    uid: stringField(uid),
    videoUrl: stringField(videoUrl),
    createdAt: timestampField(new Date().toISOString()),
  });
  if (created === "exists") {
    throw new TeamCompleteError(409, "already-completed", "今日はすでに達成しています。");
  }

  const actorName = await teamStoreDisplayName(uid);
  const notificationId = teamCompleteNotificationId(teamId, date, uid);
  const text = teamCompleteMessage(actorName, goal);
  for (const memberId of memberIds) {
    try {
      await writeTeamServerNotification({
        recipientId: memberId,
        notificationId,
        type: "team_complete",
        actorId: uid,
        actorName,
        teamId,
        text,
      });
    } catch (error) {
      console.error(
        "[TRUZ] team complete notification failed:",
        error instanceof Error ? error.name : "unknown",
      );
    }
  }

  return { teamId, date, videoUrl };
}

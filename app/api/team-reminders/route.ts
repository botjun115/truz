import { NextResponse } from "next/server";
import { tokyoDateParts } from "@/lib/questCheckin";
import { ServerConfigError } from "@/lib/server/errors";
import { isDemoTruzEmulator } from "@/lib/server/pushAuth";
import {
  isTeamReminderSlot,
  sendTeamReminders,
  teamReminderSlotMatchesHour,
} from "@/lib/server/teamReminders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

function errorResponse(status: number, code: string, message: string) {
  return NextResponse.json({ code, message }, { status });
}

function readBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice("Bearer ".length).trim();
  return token || null;
}

function authorizeCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim() ?? "";
  const token = readBearerToken(request);
  if (!secret || !token) return false;
  if (token.length !== secret.length) return false;
  let mismatch = 0;
  for (let index = 0; index < secret.length; index += 1) {
    mismatch |= token.charCodeAt(index) ^ secret.charCodeAt(index);
  }
  return mismatch === 0;
}

async function handleReminders(request: Request) {
  if (!authorizeCron(request)) {
    return errorResponse(401, "unauthorized", "チームのリマインドを実行できません。");
  }

  const url = new URL(request.url);
  const slot = url.searchParams.get("slot");
  if (!isTeamReminderSlot(slot)) {
    return errorResponse(400, "invalid-slot", "リマインドの時間を確認できませんでした。");
  }

  if (!isDemoTruzEmulator()) {
    const { hour } = tokyoDateParts(Date.now());
    if (!teamReminderSlotMatchesHour(slot, hour)) {
      return errorResponse(409, "wrong-slot", "この時間のリマインドではありません。");
    }
  }

  try {
    const result = await sendTeamReminders(slot);
    return NextResponse.json({ ok: true, slot, ...result });
  } catch (error) {
    if (error instanceof ServerConfigError) {
      return errorResponse(503, error.code, "チームのリマインド設定が完了していません。");
    }
    console.error("[TRUZ] team reminders failed:", error instanceof Error ? error.name : "unknown");
    return errorResponse(500, "team-reminders-failed", "チームのリマインドを送れませんでした。");
  }
}

export async function GET(request: Request) {
  return handleReminders(request);
}

export async function POST(request: Request) {
  return handleReminders(request);
}

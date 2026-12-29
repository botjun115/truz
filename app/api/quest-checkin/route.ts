import { NextResponse } from "next/server";
import { isQuestCheckinSlot, slotMatchesTokyoHour, tokyoDateParts } from "@/lib/questCheckin";
import { ServerConfigError } from "@/lib/server/errors";
import { isDemoTruzEmulator } from "@/lib/server/pushAuth";
import { sendQuestCheckins } from "@/lib/server/questCheckin";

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

async function handleCheckin(request: Request) {
  if (!authorizeCron(request)) {
    return errorResponse(401, "unauthorized", "確認通知を実行できません。");
  }

  const url = new URL(request.url);
  const slot = url.searchParams.get("slot");
  if (!isQuestCheckinSlot(slot)) {
    return errorResponse(400, "invalid-slot", "確認の時間を確認できませんでした。");
  }

  if (!isDemoTruzEmulator()) {
    const { hour } = tokyoDateParts(Date.now());
    if (!slotMatchesTokyoHour(slot, hour)) {
      return errorResponse(409, "wrong-slot", "この時間の確認通知ではありません。");
    }
  }

  try {
    const result = await sendQuestCheckins(slot);
    return NextResponse.json({ ok: true, slot, ...result });
  } catch (error) {
    if (error instanceof ServerConfigError) {
      return errorResponse(503, error.code, "確認通知の送信設定が完了していません。");
    }
    console.error("[TRUZ] quest check-in failed:", error instanceof Error ? error.name : "unknown");
    return errorResponse(500, "quest-checkin-failed", "確認通知を送れませんでした。");
  }
}

export async function GET(request: Request) {
  return handleCheckin(request);
}

export async function POST(request: Request) {
  return handleCheckin(request);
}

export const QUEST_CHECKIN_SLOTS = ["0700", "1200", "2000"] as const;

export type QuestCheckinSlot = (typeof QUEST_CHECKIN_SLOTS)[number];

export const QUEST_CHECKIN_ACTOR_ID = "truz";
export const QUEST_CHECKIN_ACTOR_NAME = "Litras";
export const QUEST_CHECKIN_TIMEZONE = "Asia/Tokyo";

const SLOT_HOURS: Record<QuestCheckinSlot, number> = {
  "0700": 7,
  "1200": 12,
  "2000": 20,
};

const SLOT_MESSAGES: Record<QuestCheckinSlot, string> = {
  "0700": "ちゃんとやってる？",
  "1200": "投稿しなくていい？",
  "2000": "今日も続けてる？",
};

export function isQuestCheckinSlot(value: unknown): value is QuestCheckinSlot {
  return typeof value === "string" && QUEST_CHECKIN_SLOTS.includes(value as QuestCheckinSlot);
}

export function questCheckinMessage(slot: QuestCheckinSlot): string {
  return SLOT_MESSAGES[slot];
}

export function questCheckinHour(slot: QuestCheckinSlot): number {
  return SLOT_HOURS[slot];
}

export function tokyoDateParts(nowMs: number): {
  year: number;
  month: number;
  day: number;
  hour: number;
  yyyymmdd: string;
} {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: QUEST_CHECKIN_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(nowMs));
  const read = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? "";
  const year = Number(read("year"));
  const month = Number(read("month"));
  const day = Number(read("day"));
  const hour = Number(read("hour"));
  return {
    year,
    month,
    day,
    hour,
    yyyymmdd: `${read("year")}${read("month")}${read("day")}`,
  };
}

export function tokyoSlotTimestamp(nowMs: number, slot: QuestCheckinSlot): number {
  const { year, month, day } = tokyoDateParts(nowMs);
  const hour = String(questCheckinHour(slot)).padStart(2, "0");
  return Date.parse(
    `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}T${hour}:00:00+09:00`,
  );
}

export function questCheckinNotificationId(
  questId: string,
  yyyymmdd: string,
  slot: QuestCheckinSlot,
): string {
  return `quest_checkin_${questId}_${yyyymmdd}_${slot}`.slice(0, 256);
}

export function slotMatchesTokyoHour(slot: QuestCheckinSlot, hour: number): boolean {
  const slotHour = questCheckinHour(slot);
  return hour === slotHour || hour === slotHour + 1;
}

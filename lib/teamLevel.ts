import { TEAM_INITIAL_LEVEL } from "@/types/team";

export const TEAM_LEVEL_FLOOR = TEAM_INITIAL_LEVEL;
export const TEAM_LEVEL_ALL_COMPLETE_DELTA = 0.5;
export const TEAM_LEVEL_MISS_DELTA = -2;

export function normalizeTeamLevel(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < TEAM_LEVEL_FLOOR) {
    return TEAM_LEVEL_FLOOR;
  }
  return Math.round(value * 2) / 2;
}

export function formatTeamLevel(level: number): string {
  const normalized = normalizeTeamLevel(level);
  return Number.isInteger(normalized) ? String(normalized) : normalized.toFixed(1);
}

export function nextTeamLevel(current: number, allCompleted: boolean): number {
  const level = normalizeTeamLevel(current);
  if (allCompleted) {
    return normalizeTeamLevel(level + TEAM_LEVEL_ALL_COMPLETE_DELTA);
  }
  return Math.max(TEAM_LEVEL_FLOOR, normalizeTeamLevel(level + TEAM_LEVEL_MISS_DELTA));
}

export function previousTokyoYyyymmdd(today: { year: number; month: number; day: number }): string {
  const previous = new Date(Date.UTC(today.year, today.month - 1, today.day) - 86_400_000);
  const year = previous.getUTCFullYear();
  const month = String(previous.getUTCMonth() + 1).padStart(2, "0");
  const day = String(previous.getUTCDate()).padStart(2, "0");
  return `${year}${month}${day}`;
}

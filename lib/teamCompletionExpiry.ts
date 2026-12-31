import type { TeamCompletion } from "@/types/team";

export const TEAM_COMPLETION_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function isTeamCompletionVisible(
  completion: Pick<TeamCompletion, "date" | "createdAt">,
  today: string,
  nowMs: number = Date.now(),
): boolean {
  if (completion.date !== today) return false;
  if (!completion.createdAt) return true;
  return nowMs - completion.createdAt.getTime() <= TEAM_COMPLETION_MAX_AGE_MS;
}

export function shouldDeleteTeamCompletion(input: {
  date: string;
  today: string;
  yesterday: string;
  levelUpdatedOn: string;
}): boolean {
  if (!/^[0-9]{8}$/.test(input.date)) return true;
  if (input.date >= input.today) return false;
  if (input.date === input.yesterday && input.levelUpdatedOn !== input.today) return false;
  return true;
}

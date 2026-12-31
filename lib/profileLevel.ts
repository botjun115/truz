const THIRTY_MINUTES_MS = 30 * 60 * 1000;
const MAX_LEVEL_DURATION_MS = 14 * 24 * 60 * 60 * 1000;
export const PROFILE_TEAM_DAY_LEVEL = 0.5;

export function profileLevel(input: {
  durationMs: number;
  followerCount: number;
  shareCount: number;
  commentCount?: number;
  teamDayCount?: number;
}): {
  level: number;
  progress: number;
} {
  const durationMs = Math.min(Math.max(0, input.durationMs), MAX_LEVEL_DURATION_MS);
  const timeLevels = durationMs / THIRTY_MINUTES_MS / 6;
  const followLevels = Math.max(0, input.followerCount) * (4 / 6);
  const shareLevels = Math.max(0, input.shareCount) * (2 / 6);
  const commentLevels = Math.max(0, input.commentCount ?? 0) * 0.1;
  const teamLevels = Math.max(0, input.teamDayCount ?? 0) * PROFILE_TEAM_DAY_LEVEL;
  const earned = timeLevels + followLevels + shareLevels + commentLevels + teamLevels;
  const whole = Math.floor(earned);
  return {
    level: whole + 1,
    progress: earned - whole,
  };
}

export function questDurationTotalMs(
  posts: Array<{ durationMs: number | null }>,
): number {
  return posts.reduce((total, post) => {
    if (post.durationMs === null || !Number.isFinite(post.durationMs) || post.durationMs <= 0) {
      return total;
    }
    return total + post.durationMs;
  }, 0);
}

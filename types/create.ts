import type { VideoAsset } from "./video";

/** フローの進行ステップ */
export type CreateStep =
  | "closed"
  | "sheet"
  | "camera"
  | "processing"
  | "review"
  | "posting"
  | "success";

/** 録画対象の種別(START新規作成 / 中継 / 既存questのEND) */
export type CreateMode = "start" | "moment" | "end";

/** フロー中に持ち回る一時状態(投稿確定でリセット) */
export interface CreateDraft {
  questName: string;
  recordedVideo: VideoAsset | null;
}

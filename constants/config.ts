import type { ShareTarget } from "@/types/share";
import type { SupportReactionType } from "@/types/reaction";

export const APP_NAME = "Litras";
export const APP_NAME_READING = "ラトラス";
export const APP_TAGLINE = "人生のすべての道を記録";
export const APP_DESCRIPTION =
  "Litras（ラトラス）は、人生のさまざまな軌跡を記録し、共有するSNSです。";

export const RECORD_DURATION_MS = 3000;
export const MAX_QUEST_NAME_LENGTH = 40;
export const MAX_QUEST_DURATION_MS = 30 * 24 * 60 * 60 * 1000;
export const HEATMAP_WEEKS = 12;

export interface SupportReactionMeta {
  type: SupportReactionType;
  emoji: string;
  label: string;
}

export const SUPPORT_REACTIONS: readonly SupportReactionMeta[] = [
  { type: "support", emoji: "❤️", label: "応援" },
  { type: "keepGoing", emoji: "🔥", label: "その調子" },
  { type: "greatConsistency", emoji: "👏", label: "継続がすごい" },
  { type: "doItTogether", emoji: "💪", label: "一緒にやろう" },
] as const;

export interface ShareTargetMeta {
  target: ShareTarget;
  label: string;
}

export const SHARE_TARGETS: readonly ShareTargetMeta[] = [
  { target: "instagramStories", label: "Instagramストーリーズ" },
  { target: "x", label: "X" },
  { target: "line", label: "LINE" },
  { target: "copyLink", label: "リンクをコピー" },
  { target: "system", label: "その他…" },
] as const;

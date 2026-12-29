/**
 * 進行中クエストの永続化(localStorage)。
 * 保存するのは START の公開URLと開始時刻だけ。blob URL と写真の実体は保存しない。
 * 30日程度の長時間クエストでも、アプリを閉じたあと再開できるようにする。
 */

export interface ActiveQuestMeta {
  questId: string;
  questName: string;
  startPhotoUrl: string;
  startTimestamp: number;
  status: "active";
}

const STORAGE_PREFIX = "truz.activeQuestMeta.v3";
const LEGACY_UNSCOPED_KEY = "truz.activeQuestMeta.v3";
const OBSOLETE_KEYS = ["truz.activeQuestMeta.v2", "truz.activeQuest.v1"];

function storageKey(userId: string): string {
  return `${STORAGE_PREFIX}.${userId}`;
}

function isHttpsUrl(value: unknown): value is string {
  return typeof value === "string" && value.startsWith("https://") && value.length <= 2048;
}

function isActiveQuestMeta(value: unknown): value is ActiveQuestMeta {
  if (typeof value !== "object" || value === null) return false;
  const m = value as Record<string, unknown>;
  return (
    typeof m.questId === "string" &&
    m.questId.length > 0 &&
    typeof m.questName === "string" &&
    m.questName.trim().length > 0 &&
    isHttpsUrl(m.startPhotoUrl) &&
    typeof m.startTimestamp === "number" &&
    Number.isFinite(m.startTimestamp) &&
    m.status === "active"
  );
}

function readMeta(raw: string | null): ActiveQuestMeta | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isActiveQuestMeta(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function loadActiveQuestMeta(userId: string): ActiveQuestMeta | null {
  if (typeof window === "undefined" || !userId) return null;
  try {
    for (const key of OBSOLETE_KEYS) {
      window.localStorage.removeItem(key);
    }
    const scoped = readMeta(window.localStorage.getItem(storageKey(userId)));
    if (scoped) return scoped;

    const legacy = readMeta(window.localStorage.getItem(LEGACY_UNSCOPED_KEY));
    if (!legacy) {
      window.localStorage.removeItem(storageKey(userId));
      return null;
    }
    saveActiveQuestMeta(userId, legacy);
    window.localStorage.removeItem(LEGACY_UNSCOPED_KEY);
    return legacy;
  } catch {
    return null;
  }
}

export function saveActiveQuestMeta(userId: string, meta: ActiveQuestMeta): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(meta));
  } catch {
    // メタデータは小さいので通常失敗しない。失敗してもアプリは継続。
  }
}

export function clearActiveQuestMeta(userId: string): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.removeItem(storageKey(userId));
  } catch {
    // 無視
  }
}

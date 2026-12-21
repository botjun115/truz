import { getVideoBlob, saveVideoBlob } from "@/lib/videoStorage";

const POSTED_CLIP_URLS_KEY = "truz.postedClipUrls.v1";

export interface PostedClipUrls {
  start: string | null;
  end: string | null;
}

function isHttpsUrl(value: unknown): value is string {
  return typeof value === "string" && value.startsWith("https://") && value.length <= 2048;
}

function postedStartClipKey(startPhotoUrl: string): string {
  return `posted-start:${startPhotoUrl}`;
}

function postedEndClipKey(startPhotoUrl: string): string {
  return `posted-end:${startPhotoUrl}`;
}

function readPostedClipUrlMap(): Record<string, PostedClipUrls> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(POSTED_CLIP_URLS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return {};
    const next: Record<string, PostedClipUrls> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!isHttpsUrl(key) || typeof value !== "object" || value === null) continue;
      const record = value as Record<string, unknown>;
      next[key] = {
        start: isHttpsUrl(record.start) ? record.start : null,
        end: isHttpsUrl(record.end) ? record.end : null,
      };
    }
    return next;
  } catch {
    return {};
  }
}

export function loadPostedClipUrls(startPhotoUrl: string): PostedClipUrls {
  if (!isHttpsUrl(startPhotoUrl)) return { start: null, end: null };
  return readPostedClipUrlMap()[startPhotoUrl] ?? { start: null, end: null };
}

export function savePostedClipUrls(startPhotoUrl: string, urls: PostedClipUrls): void {
  if (typeof window === "undefined" || !isHttpsUrl(startPhotoUrl)) return;
  try {
    const current = readPostedClipUrlMap();
    if (!urls.start && !urls.end) {
      delete current[startPhotoUrl];
    } else {
      current[startPhotoUrl] = urls;
    }
    window.localStorage.setItem(POSTED_CLIP_URLS_KEY, JSON.stringify(current));
  } catch {
    // Playback fallback only; posting should continue if this fails.
  }
}

export async function savePostedClipBlobs(
  startPhotoUrl: string,
  clips: { start: Blob | null; end: Blob | null },
): Promise<void> {
  if (!isHttpsUrl(startPhotoUrl)) return;
  if (clips.start) await saveVideoBlob(postedStartClipKey(startPhotoUrl), clips.start);
  if (clips.end) await saveVideoBlob(postedEndClipKey(startPhotoUrl), clips.end);
}

export async function loadPostedClipObjectUrls(
  startPhotoUrl: string,
): Promise<PostedClipUrls> {
  if (!isHttpsUrl(startPhotoUrl)) return { start: null, end: null };
  const [startBlob, endBlob] = await Promise.all([
    getVideoBlob(postedStartClipKey(startPhotoUrl)),
    getVideoBlob(postedEndClipKey(startPhotoUrl)),
  ]);
  return {
    start: startBlob ? URL.createObjectURL(startBlob) : null,
    end: endBlob ? URL.createObjectURL(endBlob) : null,
  };
}

/**
 * 中継写真の端末内保存。
 * 進行中クエストの blob と、投稿後にこの端末で表示する公開URLを残す。
 */

import { MAX_MOMENT_CARDS } from "@/types/capture";
import type { PhotoAsset } from "@/types/photo";
import { generateId } from "@/utils/id";

const DB_NAME = "truz-moments";
const STORE_NAME = "moments";
const DB_VERSION = 1;
const POSTED_KEY = "truz.postedMomentUrls.v1";

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB is not available in this environment."));
  }
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        dbPromise = null;
        reject(request.error ?? new Error("Failed to open IndexedDB."));
      };
    });
  }
  return dbPromise;
}

function questMomentKey(questId: string): string {
  return `quest:${questId}`;
}

function isHttpsUrl(value: unknown): value is string {
  return typeof value === "string" && value.startsWith("https://") && value.length <= 2048;
}

interface StoredMomentPhoto {
  blob: Blob;
  createdAt: number;
}

function isStoredMomentPhoto(value: unknown): value is StoredMomentPhoto {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return record.blob instanceof Blob && typeof record.createdAt === "number";
}

export async function saveQuestMomentBlobs(
  questId: string,
  photos: Array<Blob | StoredMomentPhoto>,
): Promise<void> {
  const db = await openDb();
  const clipped = photos.slice(0, MAX_MOMENT_CARDS).map((photo) =>
    photo instanceof Blob ? { blob: photo, createdAt: Date.now() } : photo,
  );
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(clipped, questMomentKey(questId));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Failed to save moment blobs."));
    tx.onabort = () => reject(tx.error ?? new Error("Moment blob save aborted."));
  });
}

export async function loadQuestMomentPhotos(questId: string): Promise<PhotoAsset[]> {
  let db: IDBDatabase;
  try {
    db = await openDb();
  } catch {
    return [];
  }

  const stored = await new Promise<StoredMomentPhoto[]>((resolve) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const request = tx.objectStore(STORE_NAME).get(questMomentKey(questId));
    request.onsuccess = () => {
      const value = request.result;
      if (!Array.isArray(value)) {
        resolve([]);
        return;
      }
      resolve(
        value.flatMap((item) => {
          if (item instanceof Blob) return [{ blob: item, createdAt: 0 }];
          if (isStoredMomentPhoto(item)) return [item];
          return [];
        }),
      );
    };
    request.onerror = () => resolve([]);
  });

  return stored.slice(0, MAX_MOMENT_CARDS).map((photo) => ({
    id: generateId("photo"),
    kind: "moment",
    uri: URL.createObjectURL(photo.blob),
    width: 0,
    height: 0,
    createdAt: photo.createdAt,
  }));
}

export async function deleteQuestMomentBlobs(questId: string): Promise<void> {
  let db: IDBDatabase;
  try {
    db = await openDb();
  } catch {
    return;
  }
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(questMomentKey(questId));
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
    tx.onabort = () => resolve();
  });
}

export async function persistMomentPhotos(questId: string, photos: PhotoAsset[]): Promise<void> {
  const stored: StoredMomentPhoto[] = [];
  for (const photo of photos.slice(0, MAX_MOMENT_CARDS)) {
    try {
      const response = await fetch(photo.uri);
      const blob = await response.blob();
      if (blob.size > 0) {
        stored.push({
          blob,
          createdAt: photo.createdAt > 0 ? photo.createdAt : Date.now(),
        });
      }
    } catch (error) {
      console.error("[TRUZ] moment photo persist failed:", error);
    }
  }
  await saveQuestMomentBlobs(questId, stored);
}

function readPostedMomentMap(): Record<string, string[]> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(POSTED_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return {};
    const next: Record<string, string[]> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!isHttpsUrl(key) || !Array.isArray(value)) continue;
      const urls = value.filter(isHttpsUrl).slice(0, MAX_MOMENT_CARDS);
      if (urls.length > 0) next[key] = urls;
    }
    return next;
  } catch {
    return {};
  }
}

export function loadPostedMomentUrls(startPhotoUrl: string): string[] {
  if (!isHttpsUrl(startPhotoUrl)) return [];
  return readPostedMomentMap()[startPhotoUrl] ?? [];
}

export function savePostedMomentUrls(startPhotoUrl: string, urls: string[]): void {
  if (typeof window === "undefined" || !isHttpsUrl(startPhotoUrl)) return;
  const clipped = urls.filter(isHttpsUrl).slice(0, MAX_MOMENT_CARDS);
  try {
    const current = readPostedMomentMap();
    if (clipped.length === 0) {
      delete current[startPhotoUrl];
    } else {
      current[startPhotoUrl] = clipped;
    }
    window.localStorage.setItem(POSTED_KEY, JSON.stringify(current));
  } catch {
    // 表示用の控えなので失敗しても投稿自体は続ける。
  }
}

export function momentPhotosFromUrls(
  urls: string[],
  postId: string,
  capturedAtMs: number[] = [],
): PhotoAsset[] {
  return urls.filter(isHttpsUrl).slice(0, MAX_MOMENT_CARDS).map((uri, index) => ({
    id: `${postId}_moment_${index + 1}`,
    kind: "moment" as const,
    uri,
    width: 0,
    height: 0,
    createdAt: capturedAtMs[index] ?? 0,
  }));
}

/**
 * Private Archive の写真を端末内の IndexedDB に保存する。
 * 動画用DBや localStorage、Firebase には書かない。
 */

import { generateId } from "@/utils/id";

const DB_NAME = "truz-private-archive";
const STORE_NAME = "photos";
const DB_VERSION = 1;

export interface PrivatePhotoRecord {
  id: string;
  blob: Blob;
  createdAt: number;
  hash: string;
}

export type SavePrivatePhotoResult =
  | { status: "saved"; record: PrivatePhotoRecord }
  | { status: "duplicate" }
  | { status: "rejected"; message: string }
  | { status: "error"; message: string; quota: boolean };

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
          const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
          store.createIndex("byHash", "hash", { unique: true });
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

function isQuotaError(error: unknown): boolean {
  return (
    error instanceof DOMException &&
    (error.name === "QuotaExceededError" || error.name === "NS_ERROR_DOM_QUOTA_REACHED" || error.code === 22)
  );
}

function isConstraintError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "ConstraintError";
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (error?: unknown) => {
      if (settled) return;
      settled = true;
      if (error) reject(error);
      else resolve();
    };
    tx.oncomplete = () => finish();
    tx.onerror = () => finish(tx.error ?? new Error("IndexedDB transaction failed."));
    tx.onabort = () => finish(tx.error ?? new Error("IndexedDB transaction aborted."));
  });
}

function isRecord(value: unknown): value is PrivatePhotoRecord {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Partial<PrivatePhotoRecord>;
  return (
    typeof record.id === "string" &&
    record.blob instanceof Blob &&
    typeof record.createdAt === "number" &&
    typeof record.hash === "string"
  );
}

async function hashBlob(blob: Blob): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    return `size:${blob.size}:type:${blob.type}`;
  }
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function listPrivatePhotos(): Promise<PrivatePhotoRecord[]> {
  const db = await openDb();
  const tx = db.transaction(STORE_NAME, "readonly");
  const request = tx.objectStore(STORE_NAME).getAll();
  const rows = await new Promise<unknown[]>((resolve, reject) => {
    request.onsuccess = () => resolve(Array.isArray(request.result) ? request.result : []);
    request.onerror = () => reject(request.error ?? new Error("Failed to list photos."));
  });
  return rows
    .filter(isRecord)
    .sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id));
}

export async function savePrivatePhoto(
  file: File,
  createdAt: number,
): Promise<SavePrivatePhotoResult> {
  if (file.size <= 0) {
    return { status: "rejected", message: "空のファイルは保存できません。" };
  }
  if (file.type && !file.type.startsWith("image/")) {
    return { status: "rejected", message: "画像ファイルだけを保存できます。" };
  }

  const hash = await hashBlob(file);
  const db = await openDb();

  const existing = await new Promise<unknown>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const request = tx.objectStore(STORE_NAME).index("byHash").get(hash);
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(request.error ?? new Error("Failed to look up photo."));
  });
  if (isRecord(existing)) {
    return { status: "duplicate" };
  }

  const record: PrivatePhotoRecord = {
    id: generateId("archive"),
    blob: file,
    createdAt,
    hash,
  };

  try {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(record);
    await transactionDone(tx);
    return { status: "saved", record };
  } catch (error) {
    if (isConstraintError(error)) {
      return { status: "duplicate" };
    }
    const quota = isQuotaError(error);
    return {
      status: "error",
      quota,
      message: quota
        ? "この端末の保存容量が不足しているため、この写真は追加できませんでした。すでに保存済みの写真はそのまま残っています。"
        : "この写真を保存できませんでした。すでに保存済みの写真はそのまま残っています。",
    };
  }
}

export async function deletePrivatePhoto(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_NAME, "readwrite");
  tx.objectStore(STORE_NAME).delete(id);
  await transactionDone(tx);
}

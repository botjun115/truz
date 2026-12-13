import { FirebaseError } from "firebase/app";
import {
  getDownloadURL,
  ref,
  uploadBytesResumable,
} from "firebase/storage";
import { storage } from "@/lib/firebase/firebase";
import type { PhotoKind } from "@/types/photo";

export interface UploadPhotoInput {
  file: Blob;
  path: string;
  contentType: string;
}

export interface UploadResult {
  downloadUrl: string;
  path: string;
}

export interface StorageErrorDetail {
  code: string;
  status: number | null;
  message: string;
}

export function readStorageError(error: unknown): StorageErrorDetail {
  if (error instanceof FirebaseError) {
    const status = (error as FirebaseError & { status?: unknown }).status;
    return {
      code: error.code,
      status: typeof status === "number" ? status : null,
      message: error.message,
    };
  }

  if (error instanceof Error) {
    return { code: "unknown", status: null, message: error.message };
  }

  return { code: "unknown", status: null, message: String(error) };
}

export function formatStorageError(detail: StorageErrorDetail): string {
  const status = detail.status === null ? "none" : String(detail.status);
  return `code=${detail.code} status=${status} message=${detail.message}`;
}

export function buildPhotoStoragePath(
  userId: string,
  questId: string,
  kind: PhotoKind,
): string {
  return `photos/${userId}/${questId}/${kind}.jpg`;
}

export async function uploadPhoto(
  input: UploadPhotoInput,
): Promise<UploadResult> {
  const storageRef = ref(storage, input.path);
  const uploadTask = uploadBytesResumable(storageRef, input.file, {
    contentType: input.contentType,
  });

  await new Promise<void>((resolve, reject) => {
    uploadTask.on("state_changed", () => undefined, reject, resolve);
  });

  const downloadUrl = await getDownloadURL(uploadTask.snapshot.ref);
  return { downloadUrl, path: input.path };
}

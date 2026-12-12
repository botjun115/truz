
import {
  getDownloadURL,
  ref,
  uploadBytes,
} from "firebase/storage";
import { storage } from "@/lib/firebase";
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
  await uploadBytes(storageRef, input.file, {
    contentType: input.contentType,
  });
  const downloadUrl = await getDownloadURL(storageRef);
  return { downloadUrl, path: input.path };
}

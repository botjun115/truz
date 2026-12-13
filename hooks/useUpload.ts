
"use client";

import { useCallback, useState } from "react";
import {
  ref,
  uploadBytesResumable,
  getDownloadURL,
} from "firebase/storage";
import { storage } from "@/lib/firebase/firebase";
import {
  formatStorageError,
  readStorageError,
  type UploadResult,
  type UploadPhotoInput,
} from "@/lib/firebase/upload";

export type UploadStatus = "idle" | "uploading" | "done" | "error";

export interface UseUploadResult {
  status: UploadStatus;
  progress: number;
  error: string | null;
  upload: (input: UploadPhotoInput) => Promise<UploadResult>;
  reset: () => void;
}

export function useUpload(): UseUploadResult {
  const [status, setStatus] = useState<UploadStatus>("idle");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const upload = useCallback(
    async (input: UploadPhotoInput): Promise<UploadResult> => {
      setStatus("uploading");
      setProgress(0);
      setError(null);

      try {
        const storageRef = ref(storage, input.path);

        const uploadTask = uploadBytesResumable(
          storageRef,
          input.file,
          { contentType: input.contentType },
        );

        await new Promise<void>((resolve, reject) => {
          uploadTask.on(
            "state_changed",
            (snapshot) => {
              const percentage =
                (snapshot.bytesTransferred / snapshot.totalBytes) * 100;

              setProgress(Math.round(percentage));
            },
            reject,
            resolve,
          );
        });

        const downloadUrl = await getDownloadURL(uploadTask.snapshot.ref);

        setStatus("done");

        return {
          downloadUrl,
          path: input.path,
        };
      } catch (e) {
        const detail = readStorageError(e);
        console.error("[TRUZ] photo upload failed:", detail);
        setError(formatStorageError(detail));
        setStatus("error");
        throw e;
      }
    },
    [],
  );

  const reset = useCallback(() => {
    setStatus("idle");
    setProgress(0);
    setError(null);
  }, []);

  return { status, progress, error, upload, reset };
}


import type { UploadResult, UploadPhotoInput } from "@/lib/firebase/upload";
import { notImplemented } from "@/utils/errors";

export const UploadService = {
  uploadPhoto(_input: UploadPhotoInput): Promise<UploadResult> {
    return notImplemented("UploadService.uploadPhoto");
  },
  cancel(_path: string): Promise<void> {
    return notImplemented("UploadService.cancel");
  },
};

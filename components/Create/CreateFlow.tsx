"use client";

import { useState } from "react";
import { QuestBottomSheet } from "@/components/Create/QuestBottomSheet";
import { CameraLauncher } from "@/components/Create/CameraLauncher";
import { ReviewScreen } from "@/components/Create/ReviewScreen";
import { ShareSuccessOverlay } from "@/components/Share/ShareSuccessOverlay";
import { useCreateQuest } from "@/context/CreateQuestContext";
import { useQuest } from "@/hooks/useQuest";
import {
  buildPhotoStoragePath,
  formatStorageError,
  readStorageError,
  uploadPhoto,
} from "@/lib/firebase/upload";
import { generateId } from "@/utils/id";
import type { PhotoAsset } from "@/types/photo";

export function CreateFlow() {
  const flow = useCreateQuest();
  const { publishStartQuest, completeEndQuest } = useQuest();

  const [shareOpen, setShareOpen] = useState(false);
  const [sharedQuestName, setSharedQuestName] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleCaptured = (photo: PhotoAsset) => {
    flow.completePhoto(photo);
  };

  const uploadAndGetPhotoAsset = async (
    photo: PhotoAsset,
    questId: string,
    kind: "start" | "end",
  ): Promise<PhotoAsset> => {
    const response = await fetch(photo.uri);
    const blob = await response.blob();
    const contentType = blob.type || "image/jpeg";
    const path = buildPhotoStoragePath("user_me", questId, kind);

    const { downloadUrl } = await uploadPhoto({
      file: blob,
      path,
      contentType,
    });

    return { ...photo, uri: downloadUrl };
  };

  const handlePost = async () => {
    if (!flow.recordedPhoto) return;

    const photo = flow.recordedPhoto;
    const postedQuestName = flow.questName.trim();

    setUploading(true);
    setUploadError(null);

    try {
      if (flow.mode === "start") {
        const questId = generateId("quest");
        const uploaded = await uploadAndGetPhotoAsset(photo, questId, "start");

        publishStartQuest({
          questId,
          questName: postedQuestName,
          startPhoto: uploaded,
        });

        flow.reset();
        setSharedQuestName(postedQuestName);
        setShareOpen(true);
      } else if (flow.mode === "end" && flow.endingQuestId) {
        const questId = flow.endingQuestId;
        const uploaded = await uploadAndGetPhotoAsset(photo, questId, "end");

        completeEndQuest({
          questId,
          endPhoto: uploaded,
        });

        flow.reset();
        setSharedQuestName(postedQuestName);
        setShareOpen(true);
      }
    } catch (error) {
      const detail = readStorageError(error);
      console.error("[TRUZ] photo upload failed:", detail);
      setUploadError(`アップロード失敗: ${formatStorageError(detail)}`);
      throw error;
    } finally {
      setUploading(false);
    }
  };

  return (
    <>
      <QuestBottomSheet
        open={flow.step === "sheet"}
        questName={flow.questName}
        onQuestNameChange={flow.setQuestName}
        onNext={flow.goToCamera}
        onClose={flow.close}
      />

      {flow.step === "camera" ? (
        <CameraLauncher
          kind={flow.mode}
          onRecordedPhoto={handleCaptured}
          onClose={flow.close}
        />
      ) : null}

      {flow.step === "review" && flow.recordedPhoto ? (
        <div className="fixed inset-0 z-50 mx-auto max-w-md">
          <ReviewScreen
            questName={flow.questName.trim()}
            photo={flow.recordedPhoto}
            onBack={flow.backToCamera}
            onPost={handlePost}
          />

          {uploading ? (
            <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60">
              <p className="font-mono text-sm tracking-wider text-white">
                Uploading…
              </p>
            </div>
          ) : null}

          {uploadError ? (
            <div className="absolute inset-x-4 bottom-24 z-50 rounded-control bg-danger/90 px-4 py-3 text-center text-xs font-semibold text-white">
              {uploadError}
            </div>
          ) : null}
        </div>
      ) : null}

      <ShareSuccessOverlay
        open={shareOpen}
        questName={sharedQuestName}
        onDone={() => setShareOpen(false)}
      />
    </>
  );
}

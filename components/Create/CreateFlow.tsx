"use client";

import { useState } from "react";
import { FirebaseError } from "firebase/app";
import { QuestBottomSheet } from "@/components/Create/QuestBottomSheet";
import { CameraLauncher } from "@/components/Create/CameraLauncher";
import { ReviewScreen } from "@/components/Create/ReviewScreen";
import { ShareSuccessOverlay } from "@/components/Share/ShareSuccessOverlay";
import { useAuth } from "@/context/AuthContext";
import { useCreateQuest } from "@/context/CreateQuestContext";
import { useQuest } from "@/hooks/useQuest";
import { useUserProfile } from "@/hooks/useUserProfile";
import { auth, db } from "@/lib/firebase/firebase";
import { uploadQuestPhoto } from "@/lib/media/uploadQuestPhoto";
import {
  AUTHOR_NAME_MAX_LENGTH,
  TEXT_POST_MAX_LENGTH,
  savePhotoFeedPost,
} from "@/lib/textPost";
import { generateId } from "@/utils/id";
import type { PhotoAsset } from "@/types/photo";

export function CreateFlow() {
  const flow = useCreateQuest();
  const { user } = useAuth();
  const { profile } = useUserProfile();
  const { publishStartQuest, completeEndQuest } = useQuest();

  const [shareOpen, setShareOpen] = useState(false);
  const [sharedQuestName, setSharedQuestName] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleCaptured = (photo: PhotoAsset) => {
    flow.completePhoto(photo);
  };

  const uploadAndGetPhotoAsset = async (photo: PhotoAsset): Promise<PhotoAsset> => {
    const currentUser = auth.currentUser;
    if (!currentUser || !user) {
      throw new Error("ログインしていないため写真を保存できません。");
    }

    const idToken = await currentUser.getIdToken();
    const response = await fetch(photo.uri);
    const blob = await response.blob();
    const contentType = blob.type || "image/jpeg";
    const uploaded = await uploadQuestPhoto({
      file: blob,
      contentType,
      idToken,
    });

    return { ...photo, uri: uploaded.publicUrl };
  };

  const savePhotoToFeed = async (photoUrl: string, questName: string) => {
    if (!user) {
      throw new Error("ログインしていないため写真を保存できません。");
    }
    const text = questName.trim().slice(0, TEXT_POST_MAX_LENGTH);
    if (!text) {
      throw new Error("クエスト名がないため投稿できません。");
    }

    const authorName = (profile.name.trim() || "You").slice(0, AUTHOR_NAME_MAX_LENGTH);
    try {
      await savePhotoFeedPost(db, {
        authorId: user.id,
        authorName,
        text,
        photoUrl,
      });
    } catch (error) {
      const code = error instanceof FirebaseError ? error.code : "unknown";
      throw new Error(
        code === "permission-denied"
          ? "写真の投稿を保存できません (permission-denied)。ログイン済みの本人による作成がルールで許可されていません。"
          : `写真の投稿を保存できません (${code})`,
      );
    }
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
        const uploaded = await uploadAndGetPhotoAsset(photo);
        await savePhotoToFeed(uploaded.uri, postedQuestName);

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
        const uploaded = await uploadAndGetPhotoAsset(photo);
        await savePhotoToFeed(uploaded.uri, postedQuestName);

        completeEndQuest({
          questId,
          endPhoto: uploaded,
        });

        flow.reset();
        setSharedQuestName(postedQuestName);
        setShareOpen(true);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "写真を保存できませんでした。";
      console.error("[TRUZ] photo upload failed:", message);
      setUploadError(message);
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

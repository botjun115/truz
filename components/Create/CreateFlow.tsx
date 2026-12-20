"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FirebaseError } from "firebase/app";
import { QuestBottomSheet } from "@/components/Create/QuestBottomSheet";
import { CameraLauncher } from "@/components/Create/CameraLauncher";
import { ReviewScreen } from "@/components/Create/ReviewScreen";
import { ShareSuccessOverlay } from "@/components/Share/ShareSuccessOverlay";
import { useAuth } from "@/context/AuthContext";
import { useCreateQuest } from "@/context/CreateQuestContext";
import { useQuestContext } from "@/context/QuestContext";
import { useQuest } from "@/hooks/useQuest";
import { useUserProfile } from "@/hooks/useUserProfile";
import { auth, db } from "@/lib/firebase/firebase";
import {
  QuestPhotoUploadError,
  uploadQuestPhoto,
} from "@/lib/media/uploadQuestPhoto";
import {
  AUTHOR_NAME_MAX_LENGTH,
  TEXT_POST_MAX_LENGTH,
  saveQuestFeedPost,
} from "@/lib/textPost";
import { generateId } from "@/utils/id";
import type { PhotoAsset } from "@/types/photo";

export function CreateFlow() {
  const router = useRouter();
  const flow = useCreateQuest();
  const { user } = useAuth();
  const { profile } = useUserProfile();
  const { activeQuest } = useQuestContext();
  const { publishStartQuest, completeEndQuest } = useQuest();

  const [shareOpen, setShareOpen] = useState(false);
  const [sharedQuestName, setSharedQuestName] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadedEndUrl, setUploadedEndUrl] = useState<string | null>(null);

  const handleCaptured = (photo: PhotoAsset) => {
    setUploadedEndUrl(null);
    setUploadError(null);
    flow.completePhoto(photo);
  };

  const uploadAndGetPhotoAsset = async (photo: PhotoAsset): Promise<PhotoAsset> => {
    const currentUser = auth.currentUser;
    if (!currentUser || !user) {
      throw new Error("ログインしていないため写真を保存できません。");
    }

    let idToken: string;
    try {
      idToken = await currentUser.getIdToken();
    } catch (error) {
      console.error("[TRUZ] photo upload auth token failed:", error);
      throw new Error("ログイン状態を確認できませんでした。もう一度お試しください。");
    }

    let blob: Blob;
    try {
      const response = await fetch(photo.uri);
      blob = await response.blob();
    } catch (error) {
      console.error("[TRUZ] captured photo read failed:", error);
      throw new Error("撮影した写真を読み込めませんでした。撮り直してからもう一度お試しください。");
    }

    const contentType = blob.type || "image/jpeg";
    const uploaded = await uploadQuestPhoto({
      file: blob,
      contentType,
      idToken,
    });

    return { ...photo, uri: uploaded.publicUrl };
  };

  const handlePost = async () => {
    if (!flow.recordedPhoto) return;

    const photo = flow.recordedPhoto;
    const postedQuestName = flow.questName.trim().slice(0, TEXT_POST_MAX_LENGTH);
    if (!postedQuestName) {
      setUploadError("クエスト名がないため投稿できません。");
      throw new Error("クエスト名がないため投稿できません。");
    }

    setUploading(true);
    setUploadError(null);

    try {
      if (flow.mode === "start") {
        const questId = generateId("quest");
        const uploaded = await uploadAndGetPhotoAsset(photo);
        publishStartQuest({
          questId,
          questName: postedQuestName,
          startPhoto: uploaded,
        });
        flow.reset();
        router.push("/");
        return;
      }

      if (flow.mode !== "end" || !flow.endingQuestId) return;

      const startPhotoUrl = activeQuest?.startPhoto?.uri ?? "";
      if (
        !activeQuest ||
        activeQuest.id !== flow.endingQuestId ||
        !startPhotoUrl.startsWith("https://")
      ) {
        throw new Error("START写真が見つからないため投稿できません。");
      }

      const endUrl =
        uploadedEndUrl ??
        (photo.uri.startsWith("https://") ? photo.uri : (await uploadAndGetPhotoAsset(photo)).uri);
      if (!uploadedEndUrl) setUploadedEndUrl(endUrl);

      const durationMs = Math.max(
        0,
        Math.round((photo.createdAt || Date.now()) - activeQuest.startTimestamp),
      );
      const authorName = (profile.name.trim() || "You").slice(0, AUTHOR_NAME_MAX_LENGTH);
      if (!user) {
        throw new Error("ログインしていないため写真を保存できません。");
      }

      try {
        await saveQuestFeedPost(db, {
          authorId: user.id,
          authorName,
          text: postedQuestName,
          startPhotoUrl,
          endPhotoUrl: endUrl,
          durationMs,
        });
      } catch (error) {
        const code = error instanceof FirebaseError ? error.code : "unknown";
        console.error("[TRUZ] quest firestore save failed:", { code, error });
        throw new Error(
          code === "permission-denied"
            ? "END投稿を保存できません (permission-denied)。ログイン済みの本人による作成がルールで許可されていません。"
            : `END投稿を保存できません (${code})`,
        );
      }

      completeEndQuest({
        questId: flow.endingQuestId,
        endPhoto: { ...photo, uri: endUrl },
      });
      setUploadedEndUrl(null);
      flow.reset();
      setSharedQuestName(postedQuestName);
      setShareOpen(true);
    } catch (error) {
      const step = flow.mode === "end" ? "END" : "START";
      const rawMessage =
        error instanceof Error ? error.message : "写真を保存できませんでした。";
      const message = rawMessage.startsWith("START") || rawMessage.startsWith("END")
        ? rawMessage
        : `${step}写真の保存に失敗しました。${rawMessage}`;
      console.error("[TRUZ] quest photo save failed:", {
        step,
        stage: error instanceof QuestPhotoUploadError ? error.stage : "flow",
        status: error instanceof QuestPhotoUploadError ? error.status : null,
        detail: error instanceof QuestPhotoUploadError ? error.detail : rawMessage,
        error,
      });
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
            photo={
              flow.mode === "end" && activeQuest?.startPhoto
                ? activeQuest.startPhoto
                : flow.recordedPhoto
            }
            endPhoto={flow.mode === "end" ? flow.recordedPhoto : null}
            durationMs={
              flow.mode === "end" && activeQuest
                ? Math.max(0, flow.recordedPhoto.createdAt - activeQuest.startTimestamp)
                : null
            }
            actionLabel={flow.mode === "end" ? "投稿する" : "開始する"}
            postingLabel={flow.mode === "end" ? "投稿中…" : "保存中…"}
            onBack={() => {
              setUploadedEndUrl(null);
              setUploadError(null);
              flow.backToCamera();
            }}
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

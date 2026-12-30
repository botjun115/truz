"use client";

import { useEffect, useState } from "react";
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
import { postShareUrl } from "@/lib/share";
import { videoUploadContentType } from "@/lib/media/uploadPolicy";
import {
  QuestPhotoUploadError,
  uploadQuestPhoto,
} from "@/lib/media/uploadQuestPhoto";
import {
  AUTHOR_NAME_MAX_LENGTH,
  TEXT_POST_MAX_LENGTH,
  saveQuestFeedPost,
} from "@/lib/textPost";

import {
  deleteQuestMomentBlobs,
  loadQuestMomentPhotos,
  momentPhotosFromUrls,
  savePostedMomentUrls,
} from "@/lib/momentStorage";
import { savePostedClipBlobs, savePostedClipUrls } from "@/lib/clipStorage";
import { deleteVideoBlob, getVideoBlob, saveVideoBlob } from "@/lib/videoStorage";
import { claimProfileName } from "@/lib/uniqueName";
import { generateId } from "@/utils/id";
import type { PhotoAsset } from "@/types/photo";

function startClipStorageKey(questId: string): string {
  return `start-clip:${questId}`;
}

async function readVideoBlob(videoUri: string | null): Promise<Blob | null> {
  if (!videoUri) return null;
  try {
    const response = await fetch(videoUri);
    const blob = await response.blob();
    return blob.size > 0 ? blob : null;
  } catch (error) {
    console.error("[TRUZ] start clip read failed:", error);
    return null;
  }
}

export function CreateFlow() {
  const router = useRouter();
  const flow = useCreateQuest();
  const { user } = useAuth();
  const { profile } = useUserProfile();
  const { activeQuest } = useQuestContext();
  const { publishStartQuest, completeEndQuest } = useQuest();

  const [shareOpen, setShareOpen] = useState(false);
  const [sharedQuestName, setSharedQuestName] = useState("");
  const [sharedPostId, setSharedPostId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadedEndUrl, setUploadedEndUrl] = useState<string | null>(null);

  useEffect(() => {
    const questId = activeQuest?.id;
    const startPhoto = activeQuest?.startPhoto;
    if (!questId || !startPhoto || flow.startClip?.videoUri) return;

    let cancelled = false;
    void getVideoBlob(startClipStorageKey(questId)).then((blob) => {
      if (cancelled || !blob) return;
      flow.restoreStartClip({
        photo: startPhoto,
        videoUri: URL.createObjectURL(blob),
      });
    });

    return () => {
      cancelled = true;
    };
  }, [activeQuest, flow.startClip?.videoUri, flow.restoreStartClip]);

  useEffect(() => {
    const questId = activeQuest?.id;
    if (!questId || flow.momentPhotos.length > 0) return;

    let cancelled = false;
    void loadQuestMomentPhotos(questId).then((photos) => {
      if (cancelled || photos.length === 0) return;
      flow.restoreMomentPhotos(photos);
    });

    return () => {
      cancelled = true;
    };
  }, [activeQuest?.id, flow.momentPhotos.length, flow.restoreMomentPhotos]);

  const handleCaptured = (photo: PhotoAsset, videoUri?: string | null) => {
    setUploadedEndUrl(null);
    setUploadError(null);
    flow.completePhoto(photo, videoUri ?? null);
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

  const uploadClipBlob = async (blob: Blob): Promise<string | null> => {
    const currentUser = auth.currentUser;
    if (!currentUser || !user) return null;
    try {
      const idToken = await currentUser.getIdToken();
      const contentType = videoUploadContentType(blob.type);
      if (!contentType) return null;
      const uploaded = await uploadQuestPhoto({
        file: blob,
        contentType,
        idToken,
        kind: "video",
      });
      return uploaded.publicUrl;
    } catch (error) {
      console.error("[TRUZ] clip upload failed:", error);
      return null;
    }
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
        const startClipBlob = await readVideoBlob(flow.recordedVideoUri);
        if (startClipBlob) {
          try {
            await saveVideoBlob(startClipStorageKey(questId), startClipBlob);
          } catch (error) {
            console.error("[TRUZ] start clip save failed:", error);
          }
        }
        publishStartQuest({
          questId,
          questName: postedQuestName,
          startPhoto: uploaded,
        });
        flow.finishStart();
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
        throw new Error("開始写真が見つからないため投稿できません。");
      }

      const endUrl =
        uploadedEndUrl ??
        (photo.uri.startsWith("https://") ? photo.uri : (await uploadAndGetPhotoAsset(photo)).uri);
      if (!uploadedEndUrl) setUploadedEndUrl(endUrl);

      const durationMs = Math.max(
        0,
        Math.round((photo.createdAt || Date.now()) - activeQuest.startTimestamp),
      );
      const authorName = (profile.name.trim() || "あなた").slice(0, AUTHOR_NAME_MAX_LENGTH);
      if (!user) {
        throw new Error("ログインしていないため写真を保存できません。");
      }
      await claimProfileName(db, authorName, user.id);

      const momentPhotoUrls: string[] = [];
      const momentCapturedAtMs: number[] = [];
      for (const moment of flow.momentPhotos) {
        const uploadedMoment = moment.uri.startsWith("https://")
          ? moment
          : await uploadAndGetPhotoAsset(moment);
        momentPhotoUrls.push(uploadedMoment.uri);
        momentCapturedAtMs.push(
          moment.createdAt > 0 ? Math.round(moment.createdAt) : Math.round(activeQuest.startTimestamp),
        );
      }
      if (momentPhotoUrls.length > 0) {
        savePostedMomentUrls(startPhotoUrl, momentPhotoUrls);
      }

      const startClipBlob =
        (await getVideoBlob(startClipStorageKey(flow.endingQuestId))) ??
        (await readVideoBlob(flow.startClip?.videoUri ?? null));
      const endClipBlob = await readVideoBlob(flow.recordedVideoUri);
      const startVideoUrl = startClipBlob ? await uploadClipBlob(startClipBlob) : null;
      const endVideoUrl = endClipBlob ? await uploadClipBlob(endClipBlob) : null;
      try {
        await savePostedClipBlobs(startPhotoUrl, {
          start: startClipBlob,
          end: endClipBlob,
        });
      } catch (error) {
        console.error("[TRUZ] posted clip save failed:", error);
      }
      savePostedClipUrls(startPhotoUrl, {
        start: startVideoUrl,
        end: endVideoUrl,
      });

      let postedId: string | null = null;
      try {
        postedId = await saveQuestFeedPost(db, {
          authorId: user.id,
          authorName,
          text: postedQuestName,
          startPhotoUrl,
          endPhotoUrl: endUrl,
          durationMs,
          momentPhotoUrls,
          momentCapturedAtMs,
          startVideoUrl,
          endVideoUrl,
        });
      } catch (error) {
        const code = error instanceof FirebaseError ? error.code : "unknown";
        if (code === "permission-denied" && (momentPhotoUrls.length > 0 || startVideoUrl || endVideoUrl)) {
          try {
            postedId = await saveQuestFeedPost(db, {
              authorId: user.id,
              authorName,
              text: postedQuestName,
              startPhotoUrl,
              endPhotoUrl: endUrl,
              durationMs,
              momentPhotoUrls,
              momentCapturedAtMs,
            });
          } catch (datedError) {
            const datedCode = datedError instanceof FirebaseError ? datedError.code : "unknown";
            if (datedCode !== "permission-denied") {
              console.error("[TRUZ] quest firestore save failed:", { code: datedCode, error: datedError });
              throw new Error("終了投稿を保存できませんでした。");
            }
            try {
              postedId = await saveQuestFeedPost(db, {
                authorId: user.id,
                authorName,
                text: postedQuestName,
                startPhotoUrl,
                endPhotoUrl: endUrl,
                durationMs,
                momentPhotoUrls,
              });
            } catch (momentError) {
              const momentCode = momentError instanceof FirebaseError ? momentError.code : "unknown";
              if (momentCode !== "permission-denied") {
                console.error("[TRUZ] quest firestore save failed:", { code: momentCode, error: momentError });
                throw new Error("終了投稿を保存できませんでした。");
              }
              try {
                postedId = await saveQuestFeedPost(db, {
                  authorId: user.id,
                  authorName,
                  text: postedQuestName,
                  startPhotoUrl,
                  endPhotoUrl: endUrl,
                  durationMs,
                });
              } catch (retryError) {
                const retryCode = retryError instanceof FirebaseError ? retryError.code : "unknown";
                console.error("[TRUZ] quest firestore save failed:", { code: retryCode, error: retryError });
                throw new Error(
                  retryCode === "permission-denied"
                    ? "終了投稿を保存できません。ログイン済みの本人による作成が許可されていません。"
                    : "終了投稿を保存できませんでした。",
                );
              }
            }
          }
        } else {
          console.error("[TRUZ] quest firestore save failed:", { code, error });
          throw new Error(
            code === "permission-denied"
              ? "終了投稿を保存できません。ログイン済みの本人による作成が許可されていません。"
              : "終了投稿を保存できませんでした。",
          );
        }
      }

      completeEndQuest({
        questId: flow.endingQuestId,
        endPhoto: { ...photo, uri: endUrl },
      });
      void deleteVideoBlob(startClipStorageKey(flow.endingQuestId));
      void deleteQuestMomentBlobs(flow.endingQuestId);
      setUploadedEndUrl(null);
      flow.reset();
      setSharedQuestName(postedQuestName);
      setSharedPostId(postedId);
      setShareOpen(true);
    } catch (error) {
      const step = flow.mode === "end" ? "終了" : "開始";
      const rawMessage =
        error instanceof Error ? error.message : "写真を保存できませんでした。";
      const message = rawMessage.startsWith("開始") || rawMessage.startsWith("終了")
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
          onClose={flow.closeCapture}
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
            videoUri={flow.mode === "start" ? flow.recordedVideoUri : flow.startClip?.videoUri ?? null}
            endPhoto={flow.mode === "end" ? flow.recordedPhoto : null}
            endVideoUri={flow.mode === "end" ? flow.recordedVideoUri : null}
            momentPhotos={flow.mode === "end" ? flow.momentPhotos : []}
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
                アップロード中…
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
        shareUrl={sharedPostId ? postShareUrl(sharedPostId) : undefined}
        onDone={() => setShareOpen(false)}
      />
    </>
  );
}

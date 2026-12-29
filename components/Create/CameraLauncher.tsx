"use client";

import { useEffect, useMemo, useState } from "react";
import { CameraControls } from "@/components/Camera/CameraControls";
import { CameraView } from "@/components/Camera/CameraView";
import { CaptureCardStack } from "@/components/Camera/CaptureCardStack";
import { useCreateQuest } from "@/context/CreateQuestContext";
import { useQuestContext } from "@/context/QuestContext";
import { useCamera } from "@/hooks/useCamera";
import { recordShortClip } from "@/lib/captureLiveClip";
import { captureJpegFromVideo } from "@/lib/capturePhoto";
import { persistMomentPhotos } from "@/lib/momentStorage";
import {
  buildCaptureSlots,
  isLiveCaptureSlot,
  isMomentSlot,
  momentIndex,
  momentSlot,
} from "@/types/capture";
import type { CreateMode } from "@/types/create";
import type { PhotoAsset } from "@/types/photo";
import { generateId } from "@/utils/id";
import { formatPhotoDate } from "@/utils/time";

export interface CameraLauncherProps {
  kind: CreateMode;
  onRecordedPhoto: (photo: PhotoAsset, videoUri?: string | null) => void;
  onClose: () => void;
}

export function CameraLauncher({
  kind,
  onRecordedPhoto,
  onClose,
}: CameraLauncherProps) {
  const camera = useCamera();
  const flow = useCreateQuest();
  const { activeQuest } = useQuestContext();
  const [isCapturing, setIsCapturing] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [pendingMoment, setPendingMoment] = useState(kind === "moment");
  const momentCount =
    kind === "start" ? 0 : flow.momentPhotos.length + (pendingMoment ? 1 : 0);
  const slots = useMemo(() => buildCaptureSlots(momentCount), [momentCount]);
  const [currentIndex, setCurrentIndex] = useState(() => {
    if (kind === "moment") return flow.momentPhotos.length + 1;
    if (kind === "end") return buildCaptureSlots(flow.momentPhotos.length).length - 1;
    return 0;
  });
  const [captures, setCaptures] = useState<
    Record<string, { photoUri: string | null; videoUri: string | null; createdAt: number }>
  >({});

  useEffect(() => {
    camera.start("user");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setCaptures((current) => {
      const next = { ...current };
      if (kind !== "start" && flow.startClip?.photo.uri) {
        next.start = {
          photoUri: flow.startClip.photo.uri,
          videoUri: flow.startClip.videoUri,
          createdAt: flow.startClip.photo.createdAt,
        };
      } else if (kind !== "start" && activeQuest?.startPhoto?.uri) {
        next.start = {
          photoUri: activeQuest.startPhoto.uri,
          videoUri: null,
          createdAt: activeQuest.startPhoto.createdAt || activeQuest.startTimestamp,
        };
      }
      flow.momentPhotos.forEach((photo, index) => {
        next[momentSlot(index + 1)] = {
          photoUri: photo.uri,
          videoUri: null,
          createdAt: photo.createdAt,
        };
      });
      return next;
    });
  }, [
    activeQuest?.startPhoto?.createdAt,
    activeQuest?.startPhoto?.uri,
    activeQuest?.startTimestamp,
    flow.momentPhotos,
    flow.startClip,
    kind,
  ]);

  const currentSlot = slots[currentIndex] ?? "start";
  const previews = useMemo(() => {
    const next: Record<string, { photoUri: string | null; date?: string }> = {};
    for (const slot of slots) {
      const createdAt = captures[slot]?.createdAt ?? 0;
      next[slot] = {
        photoUri: captures[slot]?.photoUri ?? null,
        date: formatPhotoDate(createdAt),
      };
    }
    return next;
  }, [captures, slots]);

  const takePhoto = async () => {
    const video = camera.videoRef.current;
    if (!video) {
      setCaptureError("カメラの準備ができていません。");
      return;
    }
    if (isCapturing) return;
    if (kind === "start" && currentSlot === "end") {
      setCaptureError("終了写真はクエスト開始後に撮影します。");
      return;
    }
    if ((kind === "end" || kind === "moment") && currentSlot === "start") {
      setCaptureError("開始写真は撮影済みです。");
      return;
    }
    if (kind === "moment" && currentSlot === "end") {
      setCaptureError("終了写真は終了ボタンから撮影します。");
      return;
    }

    setIsCapturing(true);
    setCaptureError(null);

    try {
      const still = await captureJpegFromVideo(video);
      const photoUri = URL.createObjectURL(still.blob);
      let videoUri: string | null = null;

      const liveStream =
        camera.stream ??
        (video.srcObject instanceof MediaStream ? video.srcObject : null);
      if (isLiveCaptureSlot(currentSlot) && liveStream) {
        const clip = await recordShortClip(liveStream);
        videoUri = URL.createObjectURL(clip);
      }

      const createdAt = Date.now();
      setCaptures((current) => ({
        ...current,
        [currentSlot]: { photoUri, videoUri, createdAt },
      }));

      const photo: PhotoAsset = {
        id: generateId("photo"),
        kind: currentSlot === "end" ? "end" : currentSlot === "start" ? "start" : "moment",
        uri: photoUri,
        width: still.width,
        height: still.height,
        createdAt,
      };

      if (isMomentSlot(currentSlot)) {
        const index = momentIndex(currentSlot);
        if (index) {
          const nextMoments = [...flow.momentPhotos];
          nextMoments[index - 1] = photo;
          const savedMoments = nextMoments.filter(Boolean);
          flow.setMomentPhotos(savedMoments);
          setPendingMoment(false);
          const questId = flow.endingQuestId ?? activeQuest?.id;
          if (questId) {
            void persistMomentPhotos(questId, savedMoments);
          }
        }
      }

      if (kind === "start" && currentSlot === "start") {
        camera.stop();
        onRecordedPhoto(photo, videoUri);
        return;
      }

      if (kind === "end" && currentSlot === "end") {
        camera.stop();
        onRecordedPhoto(photo, videoUri);
        return;
      }

      setIsCapturing(false);
    } catch (error) {
      console.error("[TRUZ] photo capture failed:", error);
      setCaptureError(
        error instanceof Error ? error.message : "写真の撮影に失敗しました。",
      );
      setIsCapturing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 mx-auto h-[100dvh] max-w-md bg-black text-white">
      <CameraView
        videoRef={camera.videoRef}
        status={camera.status}
        error={camera.error}
      >
        {captureError || (camera.status === "live" && camera.error) ? (
          <div className="absolute left-4 right-4 top-20 rounded-lg border border-white/20 bg-black/80 p-3 text-center text-sm text-white">
            {captureError ?? camera.error}
          </div>
        ) : null}
        <CaptureCardStack
          slots={slots}
          currentIndex={Math.min(currentIndex, slots.length - 1)}
          previews={previews}
          onSwipeLeft={() => {
            setCurrentIndex((index) => Math.min(index + 1, slots.length - 1));
          }}
        />
      </CameraView>

      <CameraControls
        canRecord={camera.status === "live"}
        isRecording={isCapturing}
        facingMode={camera.facingMode}
        canFlip={camera.status === "live"}
        onRecord={takePhoto}
        onFlip={() => {
          void camera.flip();
        }}
        onClose={onClose}
      />
    </div>
  );
}

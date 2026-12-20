
"use client";

import { useEffect, useState } from "react";
import { CameraControls } from "@/components/Camera/CameraControls";
import { CameraView } from "@/components/Camera/CameraView";
import { useCamera } from "@/hooks/useCamera";
import type { CreateMode } from "@/types/create";
import type { PhotoAsset } from "@/types/photo";
import { generateId } from "@/utils/id";

export interface CameraLauncherProps {
  kind: CreateMode;
  onRecordedPhoto: (photo: PhotoAsset) => void;
  onClose: () => void;
}

export function CameraLauncher({
  kind,
  onRecordedPhoto,
  onClose,
}: CameraLauncherProps) {
  const camera = useCamera();
  const [isCapturing, setIsCapturing] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);

  useEffect(() => {
    camera.start("user");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const takePhoto = async () => {
    const video = camera.videoRef.current;

    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setCaptureError("カメラの準備ができていません。");
      return;
    }

    if (isCapturing) return;

    setIsCapturing(true);
    setCaptureError(null);

    try {
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;

      const context = canvas.getContext("2d");

      if (!context) {
        throw new Error("写真を撮影できませんでした。");
      }

      context.drawImage(video, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (result) => {
            if (result) {
              resolve(result);
            } else {
              reject(new Error("写真の生成に失敗しました。"));
            }
          },
          "image/jpeg",
          0.9,
        );
      });

      const photo: PhotoAsset = {
        id: generateId("photo"),
        kind,
        uri: URL.createObjectURL(blob),
        width: canvas.width,
        height: canvas.height,
        createdAt: Date.now(),
      };

      camera.stop();
      onRecordedPhoto(photo);
    } catch (error) {
      console.error("[TRUZ] photo capture failed:", error);

      setCaptureError(
        error instanceof Error
          ? error.message
          : "写真の撮影に失敗しました。",
      );
      setIsCapturing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 mx-auto flex max-w-md items-center justify-center bg-black">
      <CameraView
        videoRef={camera.videoRef}
        status={camera.status}
        error={camera.error}
        facingMode={camera.facingMode}
      >
        {captureError ? (
          <div className="absolute left-4 right-4 top-20 rounded-lg bg-black/70 p-3 text-center text-sm text-white">
            {captureError}
          </div>
        ) : null}

        <CameraControls
          canRecord={camera.status === "live"}
          isRecording={isCapturing}
          onRecord={takePhoto}
          onFlip={camera.flip}
          onClose={onClose}
        />
      </CameraView>
    </div>
  );
}

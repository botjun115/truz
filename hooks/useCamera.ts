"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type CameraStatus = "idle" | "starting" | "live" | "error";
export type FacingMode = "user" | "environment";
type VideoTrackCapabilitiesWithZoom = MediaTrackCapabilities & {
  zoom?: {
    min: number;
    max: number;
    step: number;
  };
};

type VideoTrackConstraintsWithZoom = MediaTrackConstraintSet & {
  zoom?: number;
};
export interface UseCameraResult {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  stream: MediaStream | null;
  status: CameraStatus;
  error: string | null;
  facingMode: FacingMode;
  start: (facing?: FacingMode) => Promise<void>;
  flip: () => Promise<void>;
  stop: () => void;
}

function oneXZoom(zoom: { min: number; max: number }) {
  if (1 >= zoom.min && 1 <= zoom.max) return 1;
  if (zoom.min > 1) return zoom.min;
  return zoom.max;
}

function slightlyWiderZoom(zoom: { min: number; max: number }) {
  const target = 0.9;
  if (target >= zoom.min && target <= zoom.max) return target;
  return oneXZoom(zoom);
}

function isPortraitUi() {
  if (typeof window === "undefined") return true;
  return window.innerHeight >= window.innerWidth;
}

function portraitVideoConstraints(facing: FacingMode): MediaTrackConstraints[] {
  if (!isPortraitUi()) {
    return [
      {
        facingMode: { ideal: facing },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      { facingMode: { ideal: facing } },
    ];
  }

  if (facing === "user") {
    return [{ facingMode: { ideal: facing } }];
  }

  return [
    {
      facingMode: { ideal: facing },
      width: { ideal: 720 },
      height: { ideal: 1280 },
    },
    { facingMode: { ideal: facing } },
  ];
}

function streamIsPortrait(media: MediaStream) {
  const settings = media.getVideoTracks()[0]?.getSettings();
  return Boolean(settings?.width && settings?.height && settings.height >= settings.width);
}

async function openPortraitStream(facing: FacingMode) {
  const attempts = portraitVideoConstraints(facing);
  let lastError: unknown;

  for (const video of attempts) {
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        video,
        audio: true,
      });

      if (!isPortraitUi() || streamIsPortrait(media)) {
        return media;
      }

      media.getTracks().forEach((track) => track.stop());
    } catch (error) {
      lastError = error;
    }
  }

  if (lastError) throw lastError;

  return navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: facing } },
    audio: true,
  });
}

/**
 * カメラのライブプレビューを管理する。
 * facingMode("user"/"environment")を切替可能。切替時は現在のストリームを停止して再取得する。
 * 録画自体は useRecording が担当。
 */
export function useCamera(): UseCameraResult {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [status, setStatus] = useState<CameraStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<FacingMode>("user");

  const stopTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    stopTracks();
    setStream(null);
    setStatus("idle");
  }, [stopTracks]);

  const start = useCallback(
    async (facing: FacingMode = facingMode) => {
      setStatus("starting");
      setError(null);
      stopTracks();
      try {
        const media = await openPortraitStream(facing);
        const [videoTrack] = media.getVideoTracks();

        if (videoTrack?.getCapabilities) {
          const capabilities =
            videoTrack.getCapabilities() as VideoTrackCapabilitiesWithZoom;

          if (capabilities.zoom) {
            const zoom =
              facing === "user"
                ? slightlyWiderZoom(capabilities.zoom)
                : oneXZoom(capabilities.zoom);

            try {
              await videoTrack.applyConstraints({
                advanced: [
                  {
                    zoom,
                  } as VideoTrackConstraintsWithZoom,
                ],
              });

              console.log("[TRUZ] Camera zoom:", zoom, capabilities.zoom);
            } catch (zoomError) {
              console.warn("[TRUZ] 1x zoom could not be applied:", zoomError);
            }
          }
        }

        const settings = videoTrack?.getSettings();
        console.log("[TRUZ] Camera stream:", {
          facingMode: settings?.facingMode ?? facing,
          width: settings?.width,
          height: settings?.height,
          aspectRatio: settings?.aspectRatio,
          zoom: settings?.zoom,
        });

        streamRef.current = media;

        setStream(media);
        setFacingMode(facing);
        if (videoRef.current) {
          videoRef.current.srcObject = media;
          await videoRef.current.play().catch(() => undefined);
        }
        setStatus("live");
      } catch {
        setStatus("error");
        setError("カメラを起動できませんでした。権限を確認してください。");
      }
    },
    [facingMode, stopTracks],
  );

  const flip = useCallback(async () => {
    await start(facingMode === "user" ? "environment" : "user");
  }, [facingMode, start]);

  useEffect(() => () => stopTracks(), [stopTracks]);

  return { videoRef, stream, status, error, facingMode, start, flip, stop };
}

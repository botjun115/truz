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
        facingMode: { exact: facing },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      {
        facingMode: { ideal: facing },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      { facingMode: { exact: facing } },
      { facingMode: { ideal: facing } },
    ];
  }

  return [{ facingMode: { exact: facing } }, { facingMode: { ideal: facing } }];
}

function cameraLabelMatches(label: string, facing: FacingMode): boolean {
  const normalized = label.toLowerCase();
  if (facing === "environment") {
    return /back|rear|environment|outer|外/.test(normalized);
  }
  return /front|user|face|inner|内|selfie/.test(normalized);
}

async function openCameraStream(
  facing: FacingMode,
  options?: { excludeDeviceId?: string },
): Promise<MediaStream> {
  try {
    return await openPortraitStream(facing);
  } catch (primaryError) {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const cameras = devices.filter((device) => device.kind === "videoinput");
    const labeled = cameras.find(
      (device) =>
        device.deviceId !== options?.excludeDeviceId &&
        cameraLabelMatches(device.label, facing),
    );
    const fallback = cameras.find((device) => device.deviceId !== options?.excludeDeviceId);
    const deviceId = labeled?.deviceId ?? fallback?.deviceId;
    if (!deviceId) throw primaryError;

    return navigator.mediaDevices.getUserMedia({
      video: { deviceId: { exact: deviceId } },
      audio: true,
    });
  }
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

async function streamMatchesFacing(media: MediaStream, facing: FacingMode): Promise<boolean> {
  const settings = media.getVideoTracks()[0]?.getSettings();
  if (settings?.facingMode) return settings.facingMode === facing;

  const devices = await navigator.mediaDevices.enumerateDevices();
  const current = devices.find(
    (device) => device.kind === "videoinput" && device.deviceId === settings?.deviceId,
  );
  if (!current?.label) return true;
  return cameraLabelMatches(current.label, facing);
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
      const previousFacing = facingMode;
      const previousDeviceId = streamRef.current?.getVideoTracks()[0]?.getSettings().deviceId;
      const switching = Boolean(streamRef.current) && facing !== previousFacing;
      setStatus("starting");
      setError(null);
      stopTracks();
      try {
        let media = await openCameraStream(facing, {
          excludeDeviceId: switching ? previousDeviceId : undefined,
        });

        if (switching && !(await streamMatchesFacing(media, facing))) {
          const currentDeviceId = media.getVideoTracks()[0]?.getSettings().deviceId;
          media.getTracks().forEach((track) => track.stop());
          media = await openCameraStream(facing, {
            excludeDeviceId: currentDeviceId ?? previousDeviceId,
          });
        }

        const [videoTrack] = media.getVideoTracks();

        if (videoTrack?.getCapabilities) {
          const capabilities =
            videoTrack.getCapabilities() as VideoTrackCapabilitiesWithZoom;

          if (capabilities.zoom) {
            const zoom = slightlyWiderZoom(capabilities.zoom);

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
        if (switching) {
          try {
            const restored = await openCameraStream(previousFacing);
            streamRef.current = restored;
            setStream(restored);
            setFacingMode(previousFacing);
            if (videoRef.current) {
              videoRef.current.srcObject = restored;
              await videoRef.current.play().catch(() => undefined);
            }
            setStatus("live");
            setError("外カメラと内カメラを切り替えられませんでした。");
            return;
          } catch {
            // Fall through to the generic camera error.
          }
        }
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

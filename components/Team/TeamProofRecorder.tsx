"use client";

import { useEffect, useRef, useState } from "react";
import { SwitchCamera } from "lucide-react";
import { CameraView } from "@/components/Camera/CameraView";
import { useCamera } from "@/hooks/useCamera";
import { recordShortClip } from "@/lib/captureLiveClip";
import { auth } from "@/lib/firebase/firebase";
import { videoUploadContentType } from "@/lib/media/uploadPolicy";
import { uploadQuestPhoto } from "@/lib/media/uploadQuestPhoto";
import { submitTeamCompletion } from "@/lib/teamCompletions";

export const TEAM_PROOF_DURATION_MS = 10000;

export function TeamProofRecorder({
  teamId,
  canRecord,
}: {
  teamId: string;
  canRecord: boolean;
}) {
  const camera = useCamera();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploadedVideoUrl, setUploadedVideoUrl] = useState<string | null>(null);
  const recordingRef = useRef(false);
  const stopRecordingRef = useRef<AbortController | null>(null);
  const [recording, setRecording] = useState(false);

  useEffect(() => {
    if (!open) {
      camera.stop();
      return;
    }
    void camera.start("user");
    return () => camera.stop();
    // Start and stop only when the overlay opens or closes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!canRecord) return null;

  const rememberUploadedVideo = (videoUrl: string | null) => {
    setUploadedVideoUrl(videoUrl);
  };

  const close = () => {
    if (busy) return;
    setOpen(false);
    setError(null);
    setStatus(null);
  };

  const saveCompletion = async (videoUrl: string) => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      throw new Error("ログインしていないため達成できません。");
    }
    const idToken = await currentUser.getIdToken();
    await submitTeamCompletion({
      teamId,
      videoUrl,
      idToken,
    });
    rememberUploadedVideo(null);
  };

  const retryCompletion = async () => {
    if (busy || recordingRef.current || !uploadedVideoUrl) return;
    recordingRef.current = true;
    setBusy(true);
    setError(null);
    setStatus("達成を保存しています…");
    try {
      await saveCompletion(uploadedVideoUrl);
      setOpen(false);
      setStatus(null);
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? `動画はアップロード済みですが、達成を保存できませんでした。${saveError.message}`
          : "動画はアップロード済みですが、達成を保存できませんでした。もう一度保存してください。",
      );
      setStatus(null);
    } finally {
      recordingRef.current = false;
      setBusy(false);
    }
  };

  const recordProof = async () => {
    if (recordingRef.current) {
      stopRecordingRef.current?.abort();
      return;
    }
    if (busy) return;
    if (uploadedVideoUrl) {
      await retryCompletion();
      return;
    }
    const liveStream = camera.stream;
    if (!liveStream || camera.status !== "live") {
      setError("カメラを起動できませんでした。権限を確認してください。");
      return;
    }

    const currentUser = auth.currentUser;
    if (!currentUser) {
      setError("ログインしていないため達成できません。");
      return;
    }

    const stopController = new AbortController();
    stopRecordingRef.current = stopController;
    recordingRef.current = true;
    setRecording(true);
    setBusy(true);
    setError(null);
    setStatus("録画中です。もう一度押すと止まります。");
    try {
      const clip = await recordShortClip(liveStream, TEAM_PROOF_DURATION_MS, stopController.signal);
      const contentType = videoUploadContentType(clip.type);
      if (!contentType) {
        throw new Error("この動画形式は保存できません。");
      }
      setStatus("動画を保存しています…");
      const idToken = await currentUser.getIdToken();
      const uploaded = await uploadQuestPhoto({
        file: clip,
        contentType,
        idToken,
        kind: "video",
      });
      rememberUploadedVideo(uploaded.publicUrl);
      setStatus("達成を保存しています…");
      try {
        await saveCompletion(uploaded.publicUrl);
      } catch (saveError) {
        throw new Error(
          saveError instanceof Error
            ? `動画はアップロード済みですが、達成を保存できませんでした。${saveError.message}`
            : "動画はアップロード済みですが、達成を保存できませんでした。もう一度保存してください。",
        );
      }
      setOpen(false);
      setStatus(null);
    } catch (recordError) {
      setError(recordError instanceof Error ? recordError.message : "達成動画を保存できませんでした。");
      setStatus(null);
    } finally {
      stopRecordingRef.current = null;
      recordingRef.current = false;
      setRecording(false);
      setBusy(false);
    }
  };

  const waitingToSave = Boolean(uploadedVideoUrl);

  return (
    <section>
      {waitingToSave ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm leading-6 text-soft">
            動画はアップロード済みです。達成の保存だけやり直せます。
          </p>
          {error && !open ? <p className="text-sm leading-6 text-soft">{error}</p> : null}
          <button
            type="button"
            onClick={() => void retryCompletion()}
            disabled={busy}
            className="btn-primary w-full disabled:opacity-60"
          >
            {busy ? "保存中…" : "達成を保存する"}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            setError(null);
            setStatus(null);
            setOpen(true);
          }}
          className="btn-primary w-full"
        >
          達成を録画
        </button>
      )}
      {open ? (
        <div className="fixed inset-0 z-50 bg-black">
          <CameraView videoRef={camera.videoRef} status={camera.status} error={camera.error}>
            <button
              type="button"
              onClick={() => {
                void camera.flip();
              }}
              disabled={busy || camera.status !== "live"}
              aria-label={camera.facingMode === "user" ? "外カメラに切り替え" : "内カメラに切り替え"}
              className="absolute right-4 top-[calc(env(safe-area-inset-top)+16px)] z-30 flex h-12 w-12 items-center justify-center rounded-full border border-white/25 bg-black text-white disabled:opacity-50"
            >
              <SwitchCamera size={22} />
            </button>
            <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 bg-gradient-to-t from-black/80 to-transparent px-5 pb-10 pt-16">
              {status ? <p className="text-center text-sm text-white">{status}</p> : null}
              {error ? <p className="text-center text-sm text-white">{error}</p> : null}
              {waitingToSave ? (
                <p className="text-center text-sm text-white">
                  動画はアップロード済みです。もう一度録画せずに達成を保存できます。
                </p>
              ) : null}
              <button
                type="button"
                onClick={() => void recordProof()}
                disabled={(busy && !recording) || (!waitingToSave && camera.status !== "live")}
                className="btn-primary w-full disabled:opacity-60"
              >
                {recording
                  ? "録画を止める"
                  : busy
                    ? "保存中…"
                    : waitingToSave
                      ? "達成を保存する"
                      : "10秒録画する"}
              </button>
              <button
                type="button"
                onClick={close}
                disabled={busy}
                className="btn-secondary w-full disabled:opacity-60"
              >
                閉じる
              </button>
            </div>
          </CameraView>
        </div>
      ) : null}
    </section>
  );
}

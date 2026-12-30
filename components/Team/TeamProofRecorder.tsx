"use client";

import { useEffect, useRef, useState } from "react";
import { CameraView } from "@/components/Camera/CameraView";
import { useCamera } from "@/hooks/useCamera";
import { recordShortClip } from "@/lib/captureLiveClip";
import { auth } from "@/lib/firebase/firebase";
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
  const recordingRef = useRef(false);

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

  const close = () => {
    if (busy) return;
    setOpen(false);
    setError(null);
    setStatus(null);
  };

  const recordProof = async () => {
    if (busy || recordingRef.current) return;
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

    recordingRef.current = true;
    setBusy(true);
    setError(null);
    setStatus("10秒録画しています…");
    try {
      const clip = await recordShortClip(liveStream, TEAM_PROOF_DURATION_MS);
      setStatus("動画を保存しています…");
      const idToken = await currentUser.getIdToken();
      const contentType = (clip.type || "video/webm").split(";", 1)[0] || "video/webm";
      const uploaded = await uploadQuestPhoto({
        file: clip,
        contentType,
        idToken,
        kind: "video",
      });
      await submitTeamCompletion({
        teamId,
        videoUrl: uploaded.publicUrl,
        idToken,
      });
      setOpen(false);
      setStatus(null);
    } catch (recordError) {
      setError(recordError instanceof Error ? recordError.message : "達成動画を保存できませんでした。");
      setStatus(null);
    } finally {
      recordingRef.current = false;
      setBusy(false);
    }
  };

  return (
    <section>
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
      {open ? (
        <div className="fixed inset-0 z-50 bg-black">
          <CameraView videoRef={camera.videoRef} status={camera.status} error={camera.error}>
            <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 bg-gradient-to-t from-black/80 to-transparent px-5 pb-10 pt-16">
              {status ? <p className="text-center text-sm text-white">{status}</p> : null}
              {error ? <p className="text-center text-sm text-white">{error}</p> : null}
              <button
                type="button"
                onClick={() => void recordProof()}
                disabled={busy || camera.status !== "live"}
                className="btn-primary w-full disabled:opacity-60"
              >
                {busy ? "録画中…" : "10秒録画する"}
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

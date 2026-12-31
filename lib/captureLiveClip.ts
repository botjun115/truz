import { RECORD_DURATION_MS } from "@/constants/config";
import { videoUploadContentType, type VideoContentType } from "@/lib/media/uploadPolicy";

const RECORDER_MIME_CANDIDATES = [
  "video/mp4",
  "video/webm;codecs=vp8,opus",
  "video/webm",
  "video/quicktime",
];

function pickRecorderMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return undefined;
  }

  return RECORDER_MIME_CANDIDATES.find((type) => {
    const uploadType = videoUploadContentType(type);
    return Boolean(uploadType) && MediaRecorder.isTypeSupported(type);
  });
}

export function recordedVideoUploadType(recordedType: string): VideoContentType {
  const uploadType = videoUploadContentType(recordedType);
  if (!uploadType) {
    throw new Error("この動画形式は保存できません。");
  }
  return uploadType;
}

export async function recordShortClip(
  stream: MediaStream,
  durationMs = RECORD_DURATION_MS,
  signal?: AbortSignal,
): Promise<Blob> {
  if (typeof MediaRecorder === "undefined") {
    throw new Error("このブラウザーは動画録画に対応していません。");
  }

  const mimeType = pickRecorderMimeType();
  if (!mimeType && typeof MediaRecorder.isTypeSupported === "function") {
    throw new Error("この動画形式は保存できません。");
  }
  const recorder = mimeType
    ? new MediaRecorder(stream, { mimeType })
    : new MediaRecorder(stream);
  const chunks: Blob[] = [];

  const blob = await new Promise<Blob>((resolve, reject) => {
    recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.onerror = () => {
      reject(new Error("録画中にエラーが発生しました。"));
    };
    recorder.onstop = () => {
      const recordedType = recorder.mimeType || mimeType || chunks.find((chunk) => chunk.type)?.type || "";
      let uploadType: VideoContentType;
      try {
        uploadType = recordedVideoUploadType(recordedType);
      } catch (error) {
        reject(error instanceof Error ? error : new Error("この動画形式は保存できません。"));
        return;
      }
      const next = new Blob(chunks, { type: uploadType });
      if (next.size === 0) {
        reject(new Error("録画データが空でした。"));
        return;
      }
      resolve(next);
    };

    const stopRecording = () => {
      if (recorder.state !== "recording") return;
      try {
        recorder.requestData();
      } catch {
        // Safari may not support requestData.
      }
      recorder.stop();
    };

    recorder.start(250);
    const timer = window.setTimeout(stopRecording, durationMs);
    const onAbort = () => {
      window.clearTimeout(timer);
      stopRecording();
    };
    if (signal?.aborted) {
      onAbort();
    } else {
      signal?.addEventListener("abort", onAbort, { once: true });
    }
    recorder.addEventListener(
      "stop",
      () => {
        window.clearTimeout(timer);
        signal?.removeEventListener("abort", onAbort);
      },
      { once: true },
    );
  });

  return blob;
}

import { RECORD_DURATION_MS } from "@/constants/config";

function pickRecorderMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return undefined;
  }

  const candidates = [
    "video/mp4",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
}

export async function recordShortClip(
  stream: MediaStream,
  durationMs = RECORD_DURATION_MS,
): Promise<Blob> {
  if (typeof MediaRecorder === "undefined") {
    throw new Error("このブラウザーは動画録画に対応していません。");
  }

  const mimeType = pickRecorderMimeType();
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
      const type = recorder.mimeType || chunks.find((chunk) => chunk.type)?.type || "video/mp4";
      const next = new Blob(chunks, { type });
      if (next.size === 0) {
        reject(new Error("録画データが空でした。"));
        return;
      }
      resolve(next);
    };

    recorder.start(250);
    window.setTimeout(() => {
      if (recorder.state === "recording") {
        try {
          recorder.requestData();
        } catch {
          // Safari may not support requestData.
        }
        recorder.stop();
      }
    }, durationMs);
  });

  return blob;
}

export async function captureJpegFromVideo(video: HTMLVideoElement): Promise<{
  blob: Blob;
  width: number;
  height: number;
}> {
  if (video.videoWidth === 0 || video.videoHeight === 0) {
    throw new Error("カメラの準備ができていません。");
  }

  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("写真を撮影できませんでした。");
  }

  const sourceWidth = video.videoWidth;
  const sourceHeight = video.videoHeight;
  const portraitUi = window.innerHeight >= window.innerWidth;
  const previewAspect = 9 / 15;
  const sourceAspect = sourceWidth / sourceHeight;

  if (portraitUi && sourceAspect > previewAspect) {
    const cropWidth = Math.round(sourceHeight * previewAspect);
    const cropX = Math.round((sourceWidth - cropWidth) / 2);
    canvas.width = cropWidth;
    canvas.height = sourceHeight;
    context.drawImage(
      video,
      cropX,
      0,
      cropWidth,
      sourceHeight,
      0,
      0,
      cropWidth,
      sourceHeight,
    );
  } else if (portraitUi && sourceAspect < previewAspect) {
    const cropHeight = Math.round(sourceWidth / previewAspect);
    const cropY = Math.round((sourceHeight - cropHeight) / 2);
    canvas.width = sourceWidth;
    canvas.height = cropHeight;
    context.drawImage(
      video,
      0,
      cropY,
      sourceWidth,
      cropHeight,
      0,
      0,
      sourceWidth,
      cropHeight,
    );
  } else {
    canvas.width = sourceWidth;
    canvas.height = sourceHeight;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result);
        else reject(new Error("写真の生成に失敗しました。"));
      },
      "image/jpeg",
      0.9,
    );
  });

  return { blob, width: canvas.width, height: canvas.height };
}

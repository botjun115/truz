const FRAME_ASPECT = 9 / 16;
const MAX_COVER_ZOOM = 1.45;

export function filledObjectFit(width: number, height: number) {
  if (width <= 0 || height <= 0) return "cover" as const;

  const mediaAspect = width / height;
  const zoom =
    Math.max(mediaAspect, FRAME_ASPECT) / Math.min(mediaAspect, FRAME_ASPECT);

  return zoom > MAX_COVER_ZOOM ? ("contain" as const) : ("cover" as const);
}

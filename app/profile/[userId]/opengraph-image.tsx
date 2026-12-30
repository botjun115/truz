import { loadProfileSharePreview } from "@/lib/server/sharePreview";
import { renderShareOgImage, shareOgContentType, shareOgSize } from "@/lib/server/shareOgImage";

export const alt = "Litrasのプロフィール";
export const size = shareOgSize;
export const contentType = shareOgContentType;

export default async function ProfileOpenGraphImage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { userId } = await params;
  const preview = await loadProfileSharePreview(decodeURIComponent(userId));
  return renderShareOgImage({
    title: preview.title,
    description: preview.description,
    imageUrl: preview.imageUrl,
    imageUrls: preview.imageUrls,
  });
}

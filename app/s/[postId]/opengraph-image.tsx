import { loadPostSharePreview } from "@/lib/server/sharePreview";
import { renderShareOgImage, shareOgContentType, shareOgSize } from "@/lib/server/shareOgImage";

export const alt = "Litrasの投稿";
export const size = shareOgSize;
export const contentType = shareOgContentType;

export default async function SharedPostOpenGraphImage({
  params,
}: {
  params: Promise<{ postId: string }>;
}) {
  const { postId } = await params;
  const preview = await loadPostSharePreview(decodeURIComponent(postId));
  return renderShareOgImage({
    title: preview.title,
    description: preview.description,
    imageUrl: preview.imageUrl,
    imageUrls: preview.imageUrls,
  });
}

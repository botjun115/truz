import type { Metadata } from "next";
import { PostScreen } from "@/components/Feed/PostScreen";
import { loadPostSharePreview, sharePreviewMetadata } from "@/lib/server/sharePreview";

function sharePath(postId: string): string {
  return `/s/${encodeURIComponent(postId)}`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ postId: string }>;
}): Promise<Metadata> {
  const { postId } = await params;
  const decoded = decodeURIComponent(postId);
  return sharePreviewMetadata(await loadPostSharePreview(decoded, sharePath(decoded)));
}

export default async function SharedPostPage({
  params,
}: {
  params: Promise<{ postId: string }>;
}) {
  const { postId } = await params;
  return <PostScreen postId={decodeURIComponent(postId)} />;
}

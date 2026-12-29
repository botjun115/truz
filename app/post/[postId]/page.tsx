import type { Metadata } from "next";
import { PostScreen } from "@/components/Feed/PostScreen";
import { loadPostSharePreview, sharePreviewMetadata } from "@/lib/server/sharePreview";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ postId: string }>;
}): Promise<Metadata> {
  const { postId } = await params;
  return sharePreviewMetadata(await loadPostSharePreview(decodeURIComponent(postId)));
}

export default async function PostPage({
  params,
}: {
  params: Promise<{ postId: string }>;
}) {
  const { postId } = await params;
  return <PostScreen postId={decodeURIComponent(postId)} />;
}

import { PostScreen } from "@/components/Feed/PostScreen";

export default async function PostPage({
  params,
}: {
  params: Promise<{ postId: string }>;
}) {
  const { postId } = await params;
  return <PostScreen postId={decodeURIComponent(postId)} />;
}

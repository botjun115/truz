import type { Metadata } from "next";
import { ProfileScreen } from "../ProfileScreen";
import { loadProfileSharePreview, sharePreviewMetadata } from "@/lib/server/sharePreview";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ userId: string }>;
}): Promise<Metadata> {
  const { userId } = await params;
  return sharePreviewMetadata(await loadProfileSharePreview(decodeURIComponent(userId)));
}

export default async function UserProfilePage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { userId } = await params;
  return <ProfileScreen userId={decodeURIComponent(userId)} />;
}

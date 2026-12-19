import { ProfileScreen } from "../ProfileScreen";

export default async function UserProfilePage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { userId } = await params;
  return <ProfileScreen userId={decodeURIComponent(userId)} />;
}

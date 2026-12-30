import { TeamScreen } from "@/components/Team/TeamScreen";

export default async function TeamDetailPage({
  params,
}: {
  params: Promise<{ teamId: string }>;
}) {
  const { teamId } = await params;
  return <TeamScreen teamId={decodeURIComponent(teamId)} />;
}

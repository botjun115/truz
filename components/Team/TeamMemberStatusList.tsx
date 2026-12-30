"use client";

import { ProfileAvatar } from "@/components/Profile/ProfileAvatar";
import { VideoPlayer } from "@/components/Video/VideoPlayer";
import type { Team, TeamCompletion } from "@/types/team";

export function TeamMemberStatusList({
  team,
  setterId,
  memberLabel,
  avatars,
  completions,
}: {
  team: Team;
  setterId: string | null;
  memberLabel: (memberId: string) => string;
  avatars: Record<string, string | null>;
  completions: Record<string, TeamCompletion>;
}) {
  return (
    <section>
      <h2 className="mb-3 font-mono text-xs font-semibold uppercase tracking-widest text-soft">
        メンバー
      </h2>
      <ul className="flex flex-col">
        {team.memberOrder.map((memberId) => {
          const completion = completions[memberId];
          return (
            <li key={memberId} className="flex flex-col gap-3 py-3">
              <div className="flex items-center gap-3">
                <ProfileAvatar
                  name={memberLabel(memberId) || "ユーザー"}
                  avatarDataUrl={avatars[memberId] ?? null}
                  size={44}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-bold text-ink">
                    {memberLabel(memberId)}
                  </span>
                  <span className="block text-[13px] text-soft">
                    {memberId === team.ownerId ? "作成者" : "メンバー"}
                    {memberId === setterId ? " · 今日の担当" : ""}
                    {completion ? " · 達成" : " · 未達成"}
                  </span>
                </span>
              </div>
              {completion ? (
                <div className="relative ml-[56px] aspect-[9/16] w-[140px] overflow-hidden rounded-2xl border border-line bg-black">
                  <VideoPlayer src={completion.videoUrl} />
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

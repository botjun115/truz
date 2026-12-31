"use client";

import { useCallback, useState } from "react";
import { VideoLightbox } from "@/components/Media/PhotoLightbox";
import { ProfileAvatar } from "@/components/Profile/ProfileAvatar";
import { VideoPlayer } from "@/components/Video/VideoPlayer";
import type { Team, TeamCompletion } from "@/types/team";

function TeamCompletionVideo({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const handleError = useCallback(() => setFailed(true), []);

  if (!src || failed) {
    return (
      <p className="ml-[56px] max-w-[220px] text-sm leading-6 text-soft">
        達成動画を再生できませんでした。通信状態を確認して、ページを再読み込みしてください。
      </p>
    );
  }

  return (
    <>
      <div className="relative ml-[56px] aspect-[9/16] w-[140px] overflow-hidden rounded-media border border-line bg-black">
        <VideoPlayer src={src} onError={handleError} />
        <button
          type="button"
          aria-label="達成動画を拡大"
          onClick={() => setOpen(true)}
          className="absolute inset-0"
        />
      </div>
      {open ? (
        <VideoLightbox src={src} alt="達成動画" onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}

export function TeamMemberStatusList({
  team,
  setterId,
  memberLabel,
  avatars,
  completions,
  visibleCompletions,
}: {
  team: Team;
  setterId: string | null;
  memberLabel: (memberId: string) => string;
  avatars: Record<string, string | null>;
  completions: Record<string, TeamCompletion>;
  visibleCompletions: Record<string, TeamCompletion>;
}) {
  return (
    <section>
      <h2 className="px-5 pb-2 pt-5 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-soft">
        メンバー
      </h2>
      <ul className="border-y border-line">
        {team.memberOrder.map((memberId) => {
          const completion = completions[memberId];
          const visibleCompletion = visibleCompletions[memberId];
          return (
            <li key={memberId} className="flex flex-col gap-3 border-b border-line px-5 py-4 last:border-b-0">
              <div className="flex items-center gap-3">
                <ProfileAvatar
                  name={memberLabel(memberId) || "ユーザー"}
                  avatarDataUrl={avatars[memberId] ?? null}
                  size={44}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-semibold tracking-[-0.01em] text-ink">
                    {memberLabel(memberId)}
                  </span>
                  <span className="mt-0.5 block text-[13px] text-soft">
                    {memberId === team.ownerId ? "作成者" : "メンバー"}
                    {memberId === setterId ? " · 今日の担当" : ""}
                    {completion ? " · 達成" : " · 未達成"}
                  </span>
                </span>
              </div>
              {visibleCompletion ? (
                <TeamCompletionVideo key={visibleCompletion.videoUrl} src={visibleCompletion.videoUrl} />
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

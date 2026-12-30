"use client";

import { useEffect, useState } from "react";
import { Header } from "@/components/Header/Header";
import { NavigationBar } from "@/components/Navigation/NavigationBar";
import { ProfileAvatar } from "@/components/Profile/ProfileAvatar";
import { TeamInviteSheet } from "@/components/Team/TeamInviteSheet";
import { ROUTES } from "@/constants/routes";
import { useAuth } from "@/context/AuthContext";
import { useAuthorAvatars } from "@/hooks/useAuthorAvatars";
import { useUserProfile } from "@/hooks/useUserProfile";
import { db } from "@/lib/firebase/firebase";
import { inviteFollowedUser, loadInvitableFollows, loadTeamDisplayNames, subscribeTeam } from "@/lib/teams";
import type { Team } from "@/types/team";

export function TeamScreen({ teamId }: { teamId: string }) {
  const { user } = useAuth();
  const { profile } = useUserProfile();
  const uid = user?.id ?? null;
  const [team, setTeam] = useState<Team | null>(null);
  const [memberNames, setMemberNames] = useState<Record<string, string>>({});
  const [invitees, setInvitees] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteBusyId, setInviteBusyId] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const avatars = useAuthorAvatars(team?.memberIds ?? []);

  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    const stop = subscribeTeam(
      db,
      teamId,
      (loaded) => {
        if (cancelled) return;
        if (!loaded || !loaded.memberIds.includes(uid)) {
          setTeam(null);
          setError("このチームは表示できません。");
          setLoading(false);
          return;
        }
        setTeam(loaded);
        setError(null);
        setLoading(false);
        void loadTeamDisplayNames(db, loaded.memberIds)
          .then((names) => {
            if (!cancelled) setMemberNames(names);
          })
          .catch(() => undefined);
      },
      () => {
        if (cancelled) return;
        setError("チームを読み込めませんでした。");
        setLoading(false);
      },
    );
    return () => {
      cancelled = true;
      stop();
    };
  }, [teamId, uid]);

  const screenLoading = Boolean(uid) && loading;

  const openInviteSheet = () => {
    setInviteError(null);
    setInviteOpen(true);
    if (!uid || !team) return;
    setInviteLoading(true);
    void loadInvitableFollows(db, uid, team.memberIds)
      .then((people) => setInvitees(people))
      .catch(() => setInviteError("招待できるユーザーを読み込めませんでした。"))
      .finally(() => setInviteLoading(false));
  };

  const handleInvite = async (toId: string) => {
    if (!uid || !team || inviteBusyId) return;
    setInviteBusyId(toId);
    setInviteError(null);
    try {
      await inviteFollowedUser({
        db,
        teamId: team.id,
        fromId: uid,
        fromName: profile.name || memberNames[uid] || "",
        toId,
      });
      setInvitees((current) => current.filter((person) => person.id !== toId));
    } catch (inviteErr) {
      setInviteError(inviteErr instanceof Error ? inviteErr.message : "招待できませんでした。");
    } finally {
      setInviteBusyId(null);
    }
  };

  return (
    <div className="page-shell">
      <Header
        title={team?.name ?? "チーム"}
        backHref={ROUTES.team}
        right={
          team ? (
            <button
              type="button"
              onClick={openInviteSheet}
              className="text-sm font-semibold text-ink"
            >
              招待
            </button>
          ) : null
        }
      />
      <main className="page-content flex flex-1 flex-col gap-5 pb-24 pt-4">
        {screenLoading ? <p className="text-sm text-soft">読み込み中…</p> : null}
        {error ? <p className="text-sm leading-6 text-soft">{error}</p> : null}
        {team ? (
          <section>
            <h2 className="mb-3 font-mono text-xs font-semibold uppercase tracking-widest text-soft">
              メンバー
            </h2>
            <ul className="flex flex-col">
              {team.memberOrder.map((memberId) => (
                <li key={memberId} className="flex items-center gap-3 py-3">
                  <ProfileAvatar
                    name={memberNames[memberId] ?? "ユーザー"}
                    avatarDataUrl={avatars[memberId] ?? null}
                    size={44}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px] font-bold text-ink">
                      {memberNames[memberId] ?? "ユーザー"}
                    </span>
                    <span className="block text-[13px] text-soft">
                      {memberId === team.ownerId ? "作成者" : "メンバー"}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </main>
      <NavigationBar />
      <TeamInviteSheet
        open={inviteOpen}
        people={invitees}
        loading={inviteLoading}
        busyId={inviteBusyId}
        error={inviteError}
        onClose={() => setInviteOpen(false)}
        onInvite={handleInvite}
      />
    </div>
  );
}

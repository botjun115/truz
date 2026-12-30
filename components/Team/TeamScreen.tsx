"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Header } from "@/components/Header/Header";
import { NavigationBar } from "@/components/Navigation/NavigationBar";
import { ProfileAvatar } from "@/components/Profile/ProfileAvatar";
import { TeamGoalEditor } from "@/components/Team/TeamGoalEditor";
import { TeamInviteSheet } from "@/components/Team/TeamInviteSheet";
import { ROUTES } from "@/constants/routes";
import { useAuth } from "@/context/AuthContext";
import { useAuthorAvatars } from "@/hooks/useAuthorAvatars";
import { useUserProfile } from "@/hooks/useUserProfile";
import { db } from "@/lib/firebase/firebase";
import { loadUserDisplayNames } from "@/lib/follows";
import { tokyoDateParts } from "@/lib/questCheckin";
import { setTeamDailyGoal, subscribeTeamDay, teamSetterId, tokyoDayNumber } from "@/lib/teamDays";
import { inviteFollowedUser, leaveTeam, loadInvitableFollows, subscribeTeam } from "@/lib/teams";
import type { Team, TeamDay } from "@/types/team";

export function TeamScreen({ teamId }: { teamId: string }) {
  const router = useRouter();
  const { user } = useAuth();
  const { profile } = useUserProfile();
  const uid = user?.id ?? null;
  const [team, setTeam] = useState<Team | null>(null);
  const [day, setDay] = useState<TeamDay | null>(null);
  const [memberNames, setMemberNames] = useState<Record<string, string>>({});
  const [namesReady, setNamesReady] = useState(false);
  const [invitees, setInvitees] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteBusyId, setInviteBusyId] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [goalBusy, setGoalBusy] = useState(false);
  const [goalError, setGoalError] = useState<string | null>(null);
  const [leaveBusy, setLeaveBusy] = useState(false);
  const namesRef = useRef<Record<string, string>>({});
  const avatars = useAuthorAvatars(team?.memberIds ?? []);
  const [today] = useState(() => tokyoDateParts(Date.now()).yyyymmdd);
  const [dayNumber] = useState(() => tokyoDayNumber());
  const setterId = team ? teamSetterId(team.memberOrder, dayNumber) : null;
  const isSetter = Boolean(uid && setterId === uid);

  useEffect(() => {
    namesRef.current = memberNames;
  }, [memberNames]);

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
        const knownNames = {
          ...namesRef.current,
          ...(profile.name.trim() ? { [uid]: profile.name.trim() } : {}),
        };
        void loadUserDisplayNames(db, loaded.memberIds, knownNames)
          .then((names) => {
            if (cancelled) return;
            setMemberNames(names);
            setNamesReady(true);
          })
          .catch(() => {
            if (!cancelled) setNamesReady(true);
          });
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
  }, [profile.name, teamId, uid]);

  useEffect(() => {
    if (!uid || !teamId) return;
    return subscribeTeamDay(
      db,
      teamId,
      today,
      (next) => setDay(next),
      () => setError("今日の目標を読み込めませんでした。"),
    );
  }, [teamId, today, uid]);

  const screenLoading = Boolean(uid) && (loading || (Boolean(team) && !namesReady));

  const memberLabel = (memberId: string): string => {
    if (memberNames[memberId]) return memberNames[memberId];
    if (memberId === uid && profile.name.trim()) return profile.name.trim();
    return namesReady ? "ユーザー" : "";
  };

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

  const handleSaveGoal = async (goal: string) => {
    if (!uid || !team || goalBusy) return;
    setGoalBusy(true);
    setGoalError(null);
    try {
      await setTeamDailyGoal({
        db,
        teamId: team.id,
        uid,
        setterName: profile.name || memberNames[uid] || "",
        goal,
      });
    } catch (saveError) {
      setGoalError(saveError instanceof Error ? saveError.message : "目標を保存できませんでした。");
    } finally {
      setGoalBusy(false);
    }
  };

  const handleLeave = async () => {
    if (!uid || !team || leaveBusy) return;
    setLeaveBusy(true);
    setError(null);
    try {
      await leaveTeam(db, team.id, uid);
      router.push(ROUTES.team);
    } catch (leaveError) {
      setError(leaveError instanceof Error ? leaveError.message : "チームを抜けられませんでした。");
    } finally {
      setLeaveBusy(false);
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
        {team && !screenLoading ? (
          <>
            <section>
              <p className="font-mono text-xs font-semibold uppercase tracking-widest text-soft">
                レベル {team.level}
              </p>
              <p className="mt-3 text-sm text-soft">今日の担当</p>
              <p className="mt-1 text-[16px] font-bold text-ink">
                {setterId ? memberLabel(setterId) || "ユーザー" : "未定"}
              </p>
              <p className="mt-4 text-sm text-soft">今日の目標</p>
              <p className="mt-1 text-[16px] font-bold text-ink">{day?.goal ?? "未設定"}</p>
            </section>

            {isSetter ? (
              <TeamGoalEditor
                key={day?.goal ?? "empty"}
                busy={goalBusy}
                error={goalError}
                initialGoal={day?.goal ?? ""}
                onSave={handleSaveGoal}
              />
            ) : (
              <p className="text-sm leading-6 text-soft">今日の担当者が目標を決めます。</p>
            )}

            <section>
              <h2 className="mb-3 font-mono text-xs font-semibold uppercase tracking-widest text-soft">
                メンバー
              </h2>
              <ul className="flex flex-col">
                {team.memberOrder.map((memberId) => (
                  <li key={memberId} className="flex items-center gap-3 py-3">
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
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            {uid && team.ownerId !== uid ? (
              <button
                type="button"
                onClick={() => void handleLeave()}
                disabled={leaveBusy}
                className="btn-secondary w-full disabled:opacity-60"
              >
                {leaveBusy ? "退出中…" : "チームを抜ける"}
              </button>
            ) : null}
          </>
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

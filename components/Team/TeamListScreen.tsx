"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Users } from "lucide-react";
import { EmptyState } from "@/components/Feedback/EmptyState";
import { Header } from "@/components/Header/Header";
import { NavigationBar } from "@/components/Navigation/NavigationBar";
import { TeamCreateSheet } from "@/components/Team/TeamCreateSheet";
import { ROUTES } from "@/constants/routes";
import { useAuth } from "@/context/AuthContext";
import { useRegisterGate } from "@/context/RegisterGateContext";
import { useConfirmOpenedNotification } from "@/hooks/useConfirmOpenedNotification";
import { db } from "@/lib/firebase/firebase";
import {
  acceptTeamInvite,
  createTeam,
  declineTeamInvite,
  loadTeam,
  loadTeamDisplayNames,
  subscribeIncomingTeamInvites,
  subscribeMyTeams,
} from "@/lib/teams";
import type { Team, TeamInvite } from "@/types/team";

export function TeamListScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { requireRegister } = useRegisterGate();
  const uid = user?.id ?? null;
  useConfirmOpenedNotification(true, { kind: "team", targetId: "list" });
  const [teams, setTeams] = useState<Team[]>([]);
  const [invites, setInvites] = useState<TeamInvite[]>([]);
  const [teamNames, setTeamNames] = useState<Record<string, string>>({});
  const [fromNames, setFromNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [inviteBusyId, setInviteBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!uid) return;
    const stopTeams = subscribeMyTeams(
      db,
      uid,
      (next) => {
        setTeams(next);
        setLoading(false);
      },
      () => {
        setError("チームを読み込めませんでした。");
        setLoading(false);
      },
    );
    const stopInvites = subscribeIncomingTeamInvites(
      db,
      uid,
      (next) => setInvites(next),
      () => setError("招待を読み込めませんでした。"),
    );
    return () => {
      stopTeams();
      stopInvites();
    };
  }, [uid]);

  useEffect(() => {
    if (invites.length === 0) return;
    let cancelled = false;
    void Promise.all(invites.map((invite) => loadTeam(db, invite.teamId))).then(async (loaded) => {
      if (cancelled) return;
      const names: Record<string, string> = {};
      loaded.forEach((team, index) => {
        if (team) names[invites[index].teamId] = team.name;
      });
      setTeamNames(names);
      const displayNames = await loadTeamDisplayNames(
        db,
        invites.map((invite) => invite.fromId),
        Object.fromEntries(invites.map((invite) => [invite.fromId, invite.fromName])),
      );
      if (!cancelled) setFromNames(displayNames);
    });
    return () => {
      cancelled = true;
    };
  }, [invites]);

  const visibleTeams = uid ? teams : [];
  const visibleInvites = uid ? invites : [];
  const visibleTeamNames = visibleInvites.length === 0 ? {} : teamNames;
  const visibleFromNames = visibleInvites.length === 0 ? {} : fromNames;
  const listLoading = Boolean(uid) && loading;

  const handleCreate = async (name: string) => {
    if (!uid || createBusy) return;
    setCreateBusy(true);
    setCreateError(null);
    try {
      const teamId = await createTeam(db, uid, name);
      setCreateOpen(false);
      router.push(ROUTES.teamDetail(teamId));
    } catch (createErr) {
      setCreateError(createErr instanceof Error ? createErr.message : "チームを作れませんでした。");
    } finally {
      setCreateBusy(false);
    }
  };

  const handleAccept = async (invite: TeamInvite) => {
    if (!uid || inviteBusyId) return;
    setInviteBusyId(invite.id);
    setError(null);
    try {
      await acceptTeamInvite(db, uid, invite);
      router.push(ROUTES.teamDetail(invite.teamId));
    } catch (acceptError) {
      setError(acceptError instanceof Error ? acceptError.message : "参加できませんでした。");
    } finally {
      setInviteBusyId(null);
    }
  };

  const handleDecline = async (invite: TeamInvite) => {
    if (!uid || inviteBusyId) return;
    setInviteBusyId(invite.id);
    setError(null);
    try {
      await declineTeamInvite(db, uid, invite);
    } catch (declineError) {
      setError(declineError instanceof Error ? declineError.message : "招待を閉じられませんでした。");
    } finally {
      setInviteBusyId(null);
    }
  };

  return (
    <div className="page-shell">
      <Header
        title="チーム"
        backHref={ROUTES.home}
        right={
          <button
            type="button"
            onClick={() => {
              if (!requireRegister()) return;
              setCreateError(null);
              setCreateOpen(true);
            }}
            className="px-1 text-sm font-semibold text-ink"
          >
            作成
          </button>
        }
      />
      <main className="flex flex-1 flex-col pb-24">
        {error ? <p className="px-5 pt-4 text-sm leading-6 text-soft">{error}</p> : null}
        {listLoading ? <p className="px-5 pt-4 text-sm text-soft">読み込み中…</p> : null}

        {visibleInvites.length > 0 ? (
          <section>
            <h2 className="px-5 pb-2 pt-5 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-soft">
              招待
            </h2>
            <ul className="border-y border-line">
              {visibleInvites.map((invite) => (
                <li key={invite.id} className="border-b border-line bg-surface px-5 py-4 last:border-b-0">
                  <p className="text-[16px] font-semibold tracking-[-0.01em] text-ink">
                    {visibleTeamNames[invite.teamId] ?? "チーム"}
                  </p>
                  <p className="mt-1 text-[13px] text-soft">
                    {visibleFromNames[invite.fromId] ?? invite.fromName}さんからの招待
                  </p>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleAccept(invite)}
                      disabled={inviteBusyId !== null}
                      className="btn-primary h-10 flex-1 disabled:opacity-60"
                    >
                      {inviteBusyId === invite.id ? "参加中…" : "参加する"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDecline(invite)}
                      disabled={inviteBusyId !== null}
                      className="btn-secondary h-10 flex-1 disabled:opacity-60"
                    >
                      閉じる
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {!listLoading && visibleTeams.length === 0 && visibleInvites.length === 0 ? (
          <div className="px-5 pt-8">
            <EmptyState
              icon={<Users size={32} strokeWidth={1.6} />}
              title="まだチームがありません"
              description="チームを作るか、フォロー中の人からの招待を待ってください。"
              action={
                <button
                  type="button"
                  onClick={() => {
                    if (!requireRegister()) return;
                    setCreateOpen(true);
                  }}
                  className="btn-primary"
                >
                  チームを作る
                </button>
              }
            />
          </div>
        ) : null}

        {visibleTeams.length > 0 ? (
          <section>
            <h2 className="px-5 pb-2 pt-5 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-soft">
              参加中
            </h2>
            <ul className="border-y border-line">
              {visibleTeams.map((team) => (
                <li key={team.id} className="border-b border-line last:border-b-0">
                  <button
                    type="button"
                    onClick={() => router.push(ROUTES.teamDetail(team.id))}
                    className="flex w-full appearance-none items-center justify-between bg-surface px-5 py-4 text-left"
                  >
                    <span>
                      <span className="block text-[16px] font-semibold tracking-[-0.01em] text-ink">{team.name}</span>
                      <span className="mt-0.5 block text-[13px] text-soft">{team.memberIds.length}人</span>
                    </span>
                    <ChevronRight size={18} className="shrink-0 text-faint" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </main>
      <NavigationBar />
      <TeamCreateSheet
        open={createOpen}
        busy={createBusy}
        error={createError}
        onClose={() => setCreateOpen(false)}
        onCreate={handleCreate}
      />
    </div>
  );
}

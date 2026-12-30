export const TEAM_INITIAL_LEVEL = 1;

export type TeamMemberRole = "owner" | "member";

export type TeamInviteStatus = "pending";

export interface Team {
  id: string;
  name: string;
  ownerId: string;
  memberIds: string[];
  memberOrder: string[];
  createdAt: Date | null;
  level: number;
  levelUpdatedOn: string;
}

export interface TeamMember {
  id: string;
  teamId: string;
  uid: string;
  role: TeamMemberRole;
  joinedAt: Date | null;
}

export interface TeamInvite {
  id: string;
  teamId: string;
  fromId: string;
  toId: string;
  fromName: string;
  status: TeamInviteStatus;
  createdAt: Date | null;
}

export interface TeamDay {
  id: string;
  teamId: string;
  date: string;
  goal: string;
  setterId: string;
  setterName: string;
  setAt: Date | null;
}

export interface TeamCompletion {
  id: string;
  teamId: string;
  date: string;
  uid: string;
  videoUrl: string;
  createdAt: Date | null;
}

import { In, type DataSource } from 'typeorm';
import { Staff } from '../../staff/staff.entity';
import { CommitteeCase, CommitteeResolution, CommitteeVote } from './committee.entities';
import { isApproval, type CommitteeOutcome, type CommitteeVoteType } from './committee-policy';

export interface CommitteeMemberView {
  id: string;
  name: string;
  /** Null until the member has voted. */
  vote: CommitteeVoteType | null;
  conditions: string | null;
  note: string | null;
  votedAt: Date | null;
}

export interface CommitteeView {
  routedBy: { id: string; name: string };
  routedAt: Date;
  reason: string;
  note: string;
  quorum: number;
  memberCount: number;
  members: CommitteeMemberView[];
  approvals: number;
  resolution: { outcome: CommitteeOutcome; conditions: string | null; minutes: string; decidedAt: Date } | null;
}

/** Committee details of a case (design 8): who routed it and why, each member's vote, the resolution. Null if never routed. */
export async function loadCommittee(ds: DataSource, applicationId: string): Promise<CommitteeView | null> {
  const routed = await ds.getRepository(CommitteeCase).findOneBy({ applicationId });
  if (!routed) return null;
  const votes = await ds.getRepository(CommitteeVote).find({ where: { applicationId }, order: { id: 'ASC' } });
  const resolution = await ds.getRepository(CommitteeResolution).findOneBy({ applicationId });
  const members = await ds.getRepository(Staff).find({ where: { committeeMember: true }, order: { name: 'ASC' } });
  const ids = new Set<string>([routed.routedBy, ...members.map((m) => m.id), ...votes.map((v) => v.memberId)]);
  const staff = await ds.getRepository(Staff).findBy({ id: In([...ids]) });
  const names = new Map(staff.map((s) => [s.id, s.name]));
  const byMember = new Map(votes.map((v) => [v.memberId, v]));

  const listed = new Map<string, CommitteeMemberView>();
  for (const m of members) listed.set(m.id, { id: m.id, name: m.name, vote: null, conditions: null, note: null, votedAt: null });
  for (const v of votes) {
    listed.set(v.memberId, {
      id: v.memberId,
      name: names.get(v.memberId) ?? v.memberId,
      vote: v.vote,
      conditions: v.conditions,
      note: v.note,
      votedAt: v.createdAt,
    });
  }
  // Voters first in vote order, then members yet to vote.
  const ordered = [
    ...votes.map((v) => listed.get(v.memberId)!),
    ...[...listed.values()].filter((m) => !byMember.has(m.id)),
  ];
  return {
    routedBy: { id: routed.routedBy, name: names.get(routed.routedBy) ?? routed.routedBy },
    routedAt: routed.createdAt,
    reason: routed.reason,
    note: routed.note,
    quorum: routed.quorum,
    memberCount: routed.memberCount,
    members: ordered,
    approvals: votes.filter((v) => isApproval(v.vote)).length,
    resolution: resolution
      ? { outcome: resolution.outcome, conditions: resolution.conditions, minutes: resolution.minutes, decidedAt: resolution.createdAt }
      : null,
  };
}

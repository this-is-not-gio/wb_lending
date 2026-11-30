/** Approvals (with or without conditions) needed to approve a case at credit committee. */
export const QUORUM = 2;

export type CommitteeVoteType = 'APPROVE' | 'APPROVE_WITH_CONDITIONS' | 'DECLINE';
export type CommitteeOutcome = 'APPROVED' | 'DECLINED';

export interface CommitteeTally {
  /** Members expected to vote, fixed when the case was routed. */
  memberCount: number;
  quorum: number;
  votes: ReadonlyArray<{ vote: CommitteeVoteType }>;
}

export function isApproval(vote: CommitteeVoteType): boolean {
  return vote === 'APPROVE' || vote === 'APPROVE_WITH_CONDITIONS';
}

/**
 * Committee resolution (design 3): approved once approvals reach the quorum; declined once the quorum is out of
 * reach (approvals plus members yet to vote fall below it); otherwise still open (null).
 */
export function resolve({ memberCount, quorum, votes }: CommitteeTally): CommitteeOutcome | null {
  const approvals = votes.filter((v) => isApproval(v.vote)).length;
  if (approvals >= quorum) return 'APPROVED';
  const notYetVoted = Math.max(memberCount - votes.length, 0);
  if (approvals + notYetVoted < quorum) return 'DECLINED';
  return null;
}

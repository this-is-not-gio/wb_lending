/** Approvals (with or without conditions) needed to approve a case at credit committee. */
export const QUORUM = 2;

/**
 * Committee threshold (committee-threshold design 1, 2): any amount strictly above ₱1,000,000.00 is a committee
 * decision, never a single approver's. A code constant for now, not tenant config.
 */
export const COMMITTEE_THRESHOLD_CENTAVOS = 1_000_000 * 100;

/** True when the amount (centavos) is above the committee threshold; exactly the threshold stays with an approver. */
export function needsCommittee(amountCentavos: number): boolean {
  return amountCentavos > COMMITTEE_THRESHOLD_CENTAVOS;
}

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

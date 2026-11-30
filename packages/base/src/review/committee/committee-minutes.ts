import { isApproval, type CommitteeOutcome, type CommitteeVoteType } from './committee-policy';

export interface MinutesInput {
  reference: string;
  applicantName: string;
  /** When the committee resolved; formatted in Asia/Manila. */
  decidedAt: Date;
  amountCentavos: number;
  tenorMonths: number;
  /** Decision grade; null when the case has none (bureau outage). */
  decisionGrade: string | null;
  /** Grade the loan is priced at. */
  pricingGrade: string;
  routingReason: string;
  routingNote: string;
  routedBy: string;
  quorum: number;
  memberCount: number;
  votes: ReadonlyArray<{
    memberName: string;
    vote: CommitteeVoteType;
    conditions: string | null;
    note: string | null;
  }>;
  outcome: CommitteeOutcome;
}

const VOTE_LABEL: Record<CommitteeVoteType, string> = {
  APPROVE: 'Approve',
  APPROVE_WITH_CONDITIONS: 'Approve with conditions',
  DECLINE: 'Decline',
};

/** Pesos from integer centavos, without floats. */
export function minutesPesos(centavos: number): string {
  const whole = Math.floor(centavos / 100);
  const frac = String(centavos % 100).padStart(2, '0');
  return `PHP ${whole.toLocaleString('en-US')}.${frac}`;
}

function manilaDate(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

/** Joined conditions of every approve-with-conditions vote ("Name: text"), or null when there are none. */
export function joinConditions(votes: MinutesInput['votes']): string | null {
  const parts = votes.filter((v) => v.conditions?.trim()).map((v) => `${v.memberName}: ${v.conditions!.trim()}`);
  return parts.length ? parts.join('; ') : null;
}

/** Deterministic minutes text from stored data (design 7). */
export function committeeMinutes(i: MinutesInput): string {
  const approvals = i.votes.filter((v) => isApproval(v.vote)).length;
  const lines: string[] = [
    `Credit committee minutes - ${i.reference} - ${manilaDate(i.decidedAt)}`,
    `Applicant: ${i.applicantName}`,
    `Request: ${minutesPesos(i.amountCentavos)} over ${i.tenorMonths} months (recommended terms)`,
    `Routed by ${i.routedBy}: ${i.routingReason}. Note: ${i.routingNote}`,
    `Quorum: ${i.quorum} approvals of ${i.memberCount} members.`,
    'Votes:',
  ];
  for (const v of i.votes) {
    const text = v.conditions?.trim() || v.note?.trim();
    lines.push(`- ${v.memberName}: ${VOTE_LABEL[v.vote]}${text ? ` - ${text}` : ''}`);
  }
  if (i.outcome === 'APPROVED') {
    lines.push(`Resolution: Approved with ${approvals} approvals (quorum ${i.quorum} reached).`);
    lines.push(i.decisionGrade ? `Pricing grade: ${i.pricingGrade}.` : `No bureau score: priced at grade ${i.pricingGrade}.`);
    const conditions = joinConditions(i.votes);
    lines.push(conditions ? `Conditions: ${conditions}` : 'Conditions: none.');
  } else {
    const declines = i.votes.length - approvals;
    lines.push(`Resolution: Declined with ${declines} declines (quorum ${i.quorum} out of reach).`);
  }
  return lines.join('\n');
}

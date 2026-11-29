'use server';
import { ApiError, apiFetch } from '@/lib/api';
import type { CommitteeVoteType, ProblemDetails } from '@/lib/types';

export type CommitteeResult = { ok: true } | { ok: false; problem: ProblemDetails };

async function call(path: string, body: object): Promise<CommitteeResult> {
  try {
    await apiFetch(path, { method: 'POST', body: JSON.stringify(body) });
    return { ok: true };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, problem: e.problem };
    throw e; // redirect() signals must propagate
  }
}

/** Approver routes a blocked approval to credit committee. The API checks the role, the breach and the note. */
export async function routeToCommittee(id: string, note: string): Promise<CommitteeResult> {
  return call(`/applications/${encodeURIComponent(id)}/committee`, { note });
}

/** A member's vote. The API checks membership, maker-checker, one vote per member and the quorum. */
export async function castVote(
  id: string,
  body: { vote: CommitteeVoteType; conditions?: string; note?: string },
): Promise<CommitteeResult> {
  return call(`/applications/${encodeURIComponent(id)}/committee/votes`, body);
}

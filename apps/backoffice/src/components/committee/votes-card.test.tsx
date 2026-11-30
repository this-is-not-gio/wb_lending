// @vitest-environment jsdom
import * as React from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CommitteeDetail, CommitteeMember } from '@/lib/types';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));
const castVote = vi.fn();
vi.mock('@/app/committee/actions', () => ({ castVote: (...a: unknown[]) => castVote(...a), routeToCommittee: vi.fn() }));

import { VotesCard } from './votes-card';

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

const member = (id: string, name: string, over: Partial<CommitteeMember> = {}): CommitteeMember => ({
  id, name, vote: null, conditions: null, note: null, votedAt: null, ...over,
});
const committee = (members: CommitteeMember[], over: Partial<CommitteeDetail> = {}): CommitteeDetail => ({
  routedBy: { id: 'rina', name: 'Rina Aquino' }, routedAt: '2026-11-29T01:00:00.000Z', reason: 'NO_GRADE', note: 'n',
  quorum: 2, memberCount: 3, members, approvals: 0, resolution: null, ...over,
});
const fresh = () => [member('rina', 'Rina Aquino'), member('jose', 'Jose Santos'), member('maria', 'Maria Villareal')];

beforeEach(() => {
  castVote.mockReset().mockResolvedValue({ ok: true });
  refresh.mockReset();
});
afterEach(cleanup);

describe('VotesCard', () => {
  it('Approve votes straight away', async () => {
    render(<VotesCard applicationId="app1" committee={committee(fresh())} meId="jose" status="PENDING_COMMITTEE" />);
    expect(screen.getByTestId('vote-summary').textContent).toContain('0 of 3 voted');
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(castVote).toHaveBeenCalledWith('app1', { vote: 'APPROVE' }));
    expect(refresh).toHaveBeenCalled();
  });

  it('Approve with conditions asks for the conditions, then shows the vote once refreshed', async () => {
    const { rerender } = render(<VotesCard applicationId="app1" committee={committee(fresh())} meId="jose" status="PENDING_COMMITTEE" />);
    await userEvent.click(screen.getByRole('button', { name: 'Approve with conditions' }));
    const submit = await screen.findByRole('button', { name: 'Submit vote' });
    expect((submit as HTMLButtonElement).disabled).toBe(true); // conditions are required
    await userEvent.type(screen.getByLabelText('Conditions'), 'Re-pull bureau report before release');
    await userEvent.click(submit);
    await waitFor(() =>
      expect(castVote).toHaveBeenCalledWith('app1', { vote: 'APPROVE_WITH_CONDITIONS', conditions: 'Re-pull bureau report before release' }),
    );
    // The page refreshes with the stored vote: his vote shows and the actions are gone.
    rerender(
      <VotesCard
        applicationId="app1"
        committee={committee(
          [
            member('rina', 'Rina Aquino'),
            member('jose', 'Jose Santos', { vote: 'APPROVE_WITH_CONDITIONS', conditions: 'Re-pull bureau report before release', votedAt: '2026-11-29T02:00:00.000Z' }),
            member('maria', 'Maria Villareal'),
          ],
          { approvals: 1 },
        )}
        meId="jose"
        status="PENDING_COMMITTEE"
      />,
    );
    expect(screen.getByText('Re-pull bureau report before release', { exact: false })).toBeTruthy();
    expect(screen.getByTestId('vote-summary').textContent).toContain('1 of 3 voted · 1 approval');
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Decline' })).toBeNull();
  });

  it('Decline needs a reason', async () => {
    render(<VotesCard applicationId="app1" committee={committee(fresh())} meId="maria" status="PENDING_COMMITTEE" />);
    await userEvent.click(screen.getByRole('button', { name: 'Decline' }));
    await userEvent.type(await screen.findByLabelText('Reason for declining'), 'Too risky without a score');
    await userEvent.click(screen.getByRole('button', { name: 'Submit vote' }));
    await waitFor(() => expect(castVote).toHaveBeenCalledWith('app1', { vote: 'DECLINE', note: 'Too risky without a score' }));
  });

  it('shows the API refusal, for example maker-checker', async () => {
    castVote.mockResolvedValue({ ok: false, problem: { status: 403, type: '/problems/maker-checker', title: 'Maker-checker violation' } });
    render(<VotesCard applicationId="app1" committee={committee(fresh())} meId="jose" status="PENDING_COMMITTEE" />);
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    expect((await screen.findByRole('alert')).textContent).toContain('cannot approve or decline');
    expect(refresh).not.toHaveBeenCalled();
  });

  it('shows no actions once the case is resolved', () => {
    render(
      <VotesCard
        applicationId="app1"
        committee={committee(fresh(), { resolution: { outcome: 'APPROVED', conditions: null, minutes: 'm', decidedAt: '2026-11-29T03:00:00.000Z' } })}
        meId="jose"
        status="APPROVED"
      />,
    );
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
  });
});

import { COMMITTEE_THRESHOLD_CENTAVOS, needsCommittee, QUORUM, resolve, type CommitteeVoteType } from './committee-policy';

const votes = (...v: CommitteeVoteType[]) => v.map((vote) => ({ vote }));
const tally = (...v: CommitteeVoteType[]) => resolve({ memberCount: 3, quorum: QUORUM, votes: votes(...v) });

describe('committee-policy', () => {
  it('quorum is 2', () => expect(QUORUM).toBe(2));

  it('approves at two approvals', () => {
    expect(tally('APPROVE', 'APPROVE')).toBe('APPROVED');
  });

  it('counts approve-with-conditions as an approval', () => {
    expect(tally('APPROVE_WITH_CONDITIONS', 'APPROVE')).toBe('APPROVED');
    expect(tally('APPROVE_WITH_CONDITIONS', 'APPROVE_WITH_CONDITIONS')).toBe('APPROVED');
  });

  it('declines once the quorum is out of reach', () => {
    expect(tally('DECLINE', 'DECLINE')).toBe('DECLINED');
    expect(tally('DECLINE', 'APPROVE', 'DECLINE')).toBe('DECLINED');
  });

  it('stays open while the quorum can still be reached', () => {
    expect(tally()).toBeNull();
    expect(tally('APPROVE')).toBeNull();
    expect(tally('DECLINE')).toBeNull();
    expect(tally('DECLINE', 'APPROVE')).toBeNull();
  });

  it('approves on the third vote even after a decline', () => {
    expect(tally('DECLINE', 'APPROVE', 'APPROVE')).toBe('APPROVED');
  });

  describe('committee threshold', () => {
    it('is ₱1,000,000.00 in centavos', () => expect(COMMITTEE_THRESHOLD_CENTAVOS).toBe(100_000_000));
    it('exactly the threshold stays with an approver', () => expect(needsCommittee(100_000_000)).toBe(false));
    it('one centavo above goes to committee', () => expect(needsCommittee(100_000_001)).toBe(true));
    it('below the threshold stays with an approver', () => expect(needsCommittee(90_000_000)).toBe(false));
  });
});

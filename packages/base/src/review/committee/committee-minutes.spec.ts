import { committeeMinutes, minutesPesos, type MinutesInput } from './committee-minutes';

const base: MinutesInput = {
  reference: 'APP-00001',
  applicantName: 'Ramon Cruz',
  decidedAt: new Date('2026-11-29T17:00:00Z'), // 01:00 on the 30th in Manila
  amountCentavos: 12_000_000,
  tenorMonths: 36,
  decisionGrade: null,
  pricingGrade: 'E',
  routingReason: 'NO_GRADE',
  routingNote: 'No bureau score; needs committee',
  routedBy: 'Rina Aquino',
  quorum: 2,
  memberCount: 3,
  votes: [
    { memberName: 'Jose Santos', vote: 'APPROVE_WITH_CONDITIONS', conditions: 'Re-pull bureau report before release', note: null },
    { memberName: 'Maria Villareal', vote: 'APPROVE', conditions: null, note: null },
  ],
  outcome: 'APPROVED',
};

describe('committee-minutes', () => {
  it('formats centavos as pesos without floats', () => {
    expect(minutesPesos(12_000_000)).toBe('PHP 120,000.00');
    expect(minutesPesos(5)).toBe('PHP 0.05');
  });

  it('lists every vote, the condition and the quorum', () => {
    const text = committeeMinutes(base);
    expect(text).toContain('Jose Santos: Approve with conditions - Re-pull bureau report before release');
    expect(text).toContain('Maria Villareal: Approve');
    expect(text).toContain('Quorum: 2 approvals of 3 members');
    expect(text).toContain('Conditions: Jose Santos: Re-pull bureau report before release');
    expect(text).toContain('Resolution: Approved with 2 approvals');
    expect(text).toContain('2026-11-30'); // Asia/Manila date
  });

  it('states grade E pricing for a no-grade case', () => {
    expect(committeeMinutes(base)).toContain('No bureau score: priced at grade E.');
  });

  it('does not claim a missing score when the case has a grade', () => {
    const text = committeeMinutes({ ...base, decisionGrade: 'D', pricingGrade: 'D', routingNote: 'Above authority' });
    expect(text).toContain('Pricing grade: D.');
    expect(text).not.toContain('No bureau score');
  });

  it('records declines', () => {
    const text = committeeMinutes({
      ...base,
      outcome: 'DECLINED',
      votes: [
        { memberName: 'Jose Santos', vote: 'DECLINE', conditions: null, note: 'Thin file' },
        { memberName: 'Maria Villareal', vote: 'DECLINE', conditions: null, note: 'Too risky' },
      ],
    });
    expect(text).toContain('Jose Santos: Decline - Thin file');
    expect(text).toContain('Maria Villareal: Decline - Too risky');
    expect(text).toContain('Resolution: Declined with 2 declines');
  });
});

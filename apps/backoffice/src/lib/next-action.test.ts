import { describe, expect, it } from 'vitest';
import { canAct, nextActorText } from './next-action';
import { statusMeta } from './status';

describe('next-action for information requests', () => {
  it('INFO_REQUESTED: only a loan officer acts, and the text names a loan officer', () => {
    expect(canAct('LOAN_OFFICER', 'INFO_REQUESTED')).toBe(true);
    for (const role of ['APPROVER', 'LOAN_OPS', 'LOAN_OPS_SUPERVISOR'] as const) expect(canAct(role, 'INFO_REQUESTED')).toBe(false);
    expect(nextActorText('INFO_REQUESTED')).toBe('A loan officer acts next.');
  });

  it('WITHDRAWN is closed: nobody acts', () => {
    for (const role of ['LOAN_OFFICER', 'APPROVER', 'LOAN_OPS', 'LOAN_OPS_SUPERVISOR'] as const) expect(canAct(role, 'WITHDRAWN')).toBe(false);
    expect(nextActorText('WITHDRAWN')).toBe('This case is closed.');
  });

  it('labels the new statuses', () => {
    expect(statusMeta('INFO_REQUESTED').label).toBe('Info requested');
    expect(statusMeta('WITHDRAWN').label).toBe('Withdrawn');
  });
});

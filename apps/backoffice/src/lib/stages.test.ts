import { describe, expect, it } from 'vitest';
import { stageTrack } from './stages';

const h = (...to: string[]) => to.map((toStatus) => ({ toStatus }));
const states = (status: string, history: ReturnType<typeof h>) => stageTrack(status, history).stages.map((s) => `${s.label}:${s.state}`);

describe('stageTrack', () => {
  it('SUBMITTED: Submitted is current', () => {
    expect(states('SUBMITTED', h('SUBMITTED'))).toEqual([
      'Submitted:current', 'Decision:todo', 'Review:todo', 'Approval:todo', 'Offer:todo', 'Booking:todo', 'Pending checker:todo', 'Disbursed:todo',
    ]);
  });
  it('REFERRED: Submitted and Decision done, Review current', () => {
    const s = states('REFERRED', h('SUBMITTED', 'REFERRED'));
    expect(s.slice(0, 4)).toEqual(['Submitted:done', 'Decision:done', 'Review:current', 'Approval:todo']);
  });
  it('PENDING_APPROVAL: Review done, Approval current', () => {
    const s = states('PENDING_APPROVAL', h('SUBMITTED', 'REFERRED', 'PENDING_APPROVAL'));
    expect(s.slice(2, 5)).toEqual(['Review:done', 'Approval:current', 'Offer:todo']);
  });
  it('APPROVED auto-approved: Review and Approval skipped, Offer current', () => {
    const s = states('APPROVED', h('SUBMITTED', 'APPROVED'));
    expect(s.slice(1, 5)).toEqual(['Decision:done', 'Review:skipped', 'Approval:skipped', 'Offer:current']);
  });
  it('APPROVED after referral: Review and Approval done', () => {
    const s = states('APPROVED', h('SUBMITTED', 'REFERRED', 'PENDING_APPROVAL', 'APPROVED'));
    expect(s.slice(2, 5)).toEqual(['Review:done', 'Approval:done', 'Offer:current']);
  });
  it('PENDING_COMMITTEE: Approval is current', () => {
    const s = states('PENDING_COMMITTEE', h('SUBMITTED', 'REFERRED', 'PENDING_APPROVAL', 'PENDING_COMMITTEE'));
    expect(s.slice(2, 5)).toEqual(['Review:done', 'Approval:current', 'Offer:todo']);
  });
  it('PENDING_CHECKER: Booking done, Pending checker current', () => {
    const s = states('PENDING_CHECKER', h('SUBMITTED', 'APPROVED', 'PENDING_CHECKER'));
    expect(s.slice(4)).toEqual(['Offer:done', 'Booking:done', 'Pending checker:current', 'Disbursed:todo']);
  });
  it('DISBURSED: all done, skips kept for an auto-approved case', () => {
    const auto = states('DISBURSED', h('SUBMITTED', 'APPROVED', 'PENDING_CHECKER', 'DISBURSED'));
    expect(auto).toEqual([
      'Submitted:done', 'Decision:done', 'Review:skipped', 'Approval:skipped', 'Offer:done', 'Booking:done', 'Pending checker:done', 'Disbursed:done',
    ]);
    const referred = states('DISBURSED', h('SUBMITTED', 'REFERRED', 'PENDING_APPROVAL', 'APPROVED', 'PENDING_CHECKER', 'DISBURSED'));
    expect(referred.every((x) => x.endsWith(':done'))).toBe(true);
  });
  it('DECLINED by knockout stops after Decision', () => {
    const t = stageTrack('DECLINED', h('SUBMITTED', 'DECLINED'));
    expect(t.stages.map((s) => s.label)).toEqual(['Submitted', 'Decision']);
    expect(t.stop).toBe('Declined');
  });
  it('DECLINED by approver stops after Approval', () => {
    const t = stageTrack('DECLINED', h('SUBMITTED', 'REFERRED', 'PENDING_APPROVAL', 'DECLINED'));
    expect(t.stages.map((s) => s.label)).toEqual(['Submitted', 'Decision', 'Review', 'Approval']);
    expect(t.stop).toBe('Declined');
  });
  it('INFO_REQUESTED: still the Review stage, current', () => {
    const t = stageTrack('INFO_REQUESTED', h('SUBMITTED', 'REFERRED', 'INFO_REQUESTED'));
    expect(t.stages.slice(0, 4).map((s) => `${s.label}:${s.state}`)).toEqual(['Submitted:done', 'Decision:done', 'Review:current', 'Approval:todo']);
    expect(t.stop).toBeNull();
  });
  it('WITHDRAWN stops after Review with a Withdrawn marker', () => {
    const t = stageTrack('WITHDRAWN', h('SUBMITTED', 'REFERRED', 'INFO_REQUESTED', 'WITHDRAWN'));
    expect(t.stages.map((s) => s.label)).toEqual(['Submitted', 'Decision', 'Review']);
    expect(t.stages.every((s) => s.state === 'done')).toBe(true);
    expect(t.stop).toBe('Withdrawn');
  });
  it('APPROVED, OFFER_SENT and OFFER_ACCEPTED are the Offer stage, current; Booking not reached', () => {
    for (const status of ['APPROVED', 'OFFER_SENT', 'OFFER_ACCEPTED']) {
      const t = stageTrack(status, h('SUBMITTED', 'APPROVED'));
      expect(t.stages.find((s) => s.state === 'current')?.label).toBe('Offer');
      expect(t.stages.find((s) => s.label === 'Booking')?.state).toBe('todo');
      expect(t.stop).toBeNull();
    }
  });
  it('SIGNED: Offer done, Booking current', () => {
    const t = stageTrack('SIGNED', h('SUBMITTED', 'APPROVED', 'OFFER_SENT', 'OFFER_ACCEPTED', 'SIGNED'));
    expect(t.stages.find((s) => s.label === 'Offer')?.state).toBe('done');
    expect(t.stages.find((s) => s.state === 'current')?.label).toBe('Booking');
  });
  it('OFFER_DECLINED stops after Offer with an Offer declined marker', () => {
    const t = stageTrack('OFFER_DECLINED', h('SUBMITTED', 'APPROVED', 'OFFER_SENT', 'OFFER_DECLINED'));
    expect(t.stages.map((s) => s.label)).toEqual(['Submitted', 'Decision', 'Review', 'Approval', 'Offer']);
    expect(t.stop).toBe('Offer declined');
  });
  it('non-declined cases have no stop marker', () => {
    expect(stageTrack('REFERRED', h('REFERRED')).stop).toBeNull();
  });
});

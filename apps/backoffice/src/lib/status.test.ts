import { describe, expect, it } from 'vitest';
import { STATUSES } from './config';
import { statusMeta } from './status';

describe('statusMeta', () => {
  it('has a human label and a tone for every known status', () => {
    for (const s of STATUSES) {
      const m = statusMeta(s);
      expect(m.label, s).not.toBe(s); // not the raw enum
      expect(m.label, s).not.toMatch(/_/);
      expect(['neutral', 'info', 'warning', 'success', 'danger', 'dark']).toContain(m.tone);
    }
  });

  it('maps PENDING_CHECKER to an info badge reading "Pending checker"', () => {
    expect(statusMeta('PENDING_CHECKER')).toEqual({ label: 'Pending checker', tone: 'info' });
  });

  it('maps PENDING_COMMITTEE to a warning badge reading "Credit committee"', () => {
    expect(statusMeta('PENDING_COMMITTEE')).toEqual({ label: 'Credit committee', tone: 'warning' });
  });

  it('maps DECLINED to a danger badge reading "Declined"', () => {
    expect(statusMeta('DECLINED')).toEqual({ label: 'Declined', tone: 'danger' });
  });

  it('badges the borrower-portal statuses', () => {
    expect(statusMeta('OFFER_ACCEPTED')).toEqual({ label: 'Offer accepted', tone: 'info' });
    expect(statusMeta('OFFER_DECLINED')).toEqual({ label: 'Offer declined', tone: 'neutral' });
    expect(statusMeta('SIGNED')).toEqual({ label: 'Signed', tone: 'success' });
  });

  it('falls back to neutral with the raw value for an unknown status', () => {
    expect(statusMeta('SOMETHING_NEW')).toEqual({ label: 'SOMETHING_NEW', tone: 'neutral' });
  });
});

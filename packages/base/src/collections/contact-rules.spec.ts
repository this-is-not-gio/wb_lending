import { CONTACT_OUTCOMES, contactRules, contactSummary, DAILY_CONTACT_LIMIT, manilaTime } from './contact-rules';

// Manila is UTC+8 with no DST. 2026-11-29T00:00Z is 08:00 Manila.
const manila = (hhmm: string, date = '2026-11-29') => {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(Date.parse(`${date}T00:00:00Z`) + (h * 60 + m - 8 * 60) * 60_000);
};

describe('manilaTime', () => {
  it('converts across the Manila date rollover', () => {
    expect(manilaTime(new Date('2026-11-28T16:00:00Z'))).toEqual({ hour: 0, minute: 0 });
    expect(manilaTime(new Date('2026-11-28T23:59:00Z'))).toEqual({ hour: 7, minute: 59 });
  });
});

describe('contactRules', () => {
  const base = { contactsToday: 0, dpd: 10 };

  it.each(['08:00', '19:59'])('allows %s Manila', (t) => {
    expect(contactRules({ ...base, now: manila(t) })).toMatchObject({ allowedNow: true, blockedReason: null });
  });
  it.each(['07:59', '20:00'])('blocks %s Manila with CONTACT_HOURS', (t) => {
    expect(contactRules({ ...base, now: manila(t) })).toMatchObject({ allowedNow: false, blockedReason: 'CONTACT_HOURS' });
  });
  it('uses the Manila time even when the UTC date differs', () => {
    // 2026-11-28T23:30Z is 07:30 Manila on the 29th.
    expect(contactRules({ ...base, now: new Date('2026-11-28T23:30:00Z') }).blockedReason).toBe('CONTACT_HOURS');
    // 2026-11-29T11:59Z is 19:59 Manila.
    expect(contactRules({ ...base, now: new Date('2026-11-29T11:59:00Z') }).allowedNow).toBe(true);
  });
  it('blocks at the daily limit and not below it', () => {
    expect(contactRules({ ...base, now: manila('10:00'), contactsToday: DAILY_CONTACT_LIMIT - 1 }).allowedNow).toBe(true);
    expect(contactRules({ ...base, now: manila('10:00'), contactsToday: DAILY_CONTACT_LIMIT })).toMatchObject({
      allowedNow: false, blockedReason: 'CONTACT_LIMIT', contactsToday: 3, dailyLimit: 3,
    });
  });
  it('reports NOT_DELINQUENT ahead of hours and limit', () => {
    expect(contactRules({ now: manila('21:15'), contactsToday: 5, dpd: 0 }).blockedReason).toBe('NOT_DELINQUENT');
  });
  it('reports hours ahead of the limit', () => {
    expect(contactRules({ now: manila('21:15'), contactsToday: 3, dpd: 4 }).blockedReason).toBe('CONTACT_HOURS');
  });
  it('carries the window', () => {
    expect(contactRules({ ...base, now: manila('10:00') }).window).toEqual({ start: '08:00', end: '20:00', timeZone: 'Asia/Manila' });
  });
});

describe('outcomes and summary', () => {
  it('allows the CALL and SMS outcome table', () => {
    expect(CONTACT_OUTCOMES.CALL).toEqual(['SPOKE', 'NO_ANSWER', 'WRONG_NUMBER', 'REFUSED']);
    expect(CONTACT_OUTCOMES.SMS).toEqual(['SMS_SENT']);
  });
  it('builds the summary', () => {
    expect(contactSummary('CALL', 'SPOKE', 'Will pay Friday')).toBe('Call · Spoke: Will pay Friday');
    expect(contactSummary('CALL', 'NO_ANSWER')).toBe('Call · No answer');
    expect(contactSummary('SMS', 'SMS_SENT')).toBe('SMS sent');
    expect(contactSummary('SMS', 'SMS_SENT', '  ')).toBe('SMS sent');
  });
});

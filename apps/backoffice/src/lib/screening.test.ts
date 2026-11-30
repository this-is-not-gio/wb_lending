import { describe, expect, it } from 'vitest';
import { screeningText } from './screening';

describe('screeningText', () => {
  it('names a match, a clear result and an outage', () => {
    expect(screeningText({ status: 'OK', match: true })).toBe('Sanctions match');
    expect(screeningText({ status: 'OK', match: false })).toBe('No match');
    expect(screeningText({ status: 'UNAVAILABLE', kind: 'TIMEOUT' })).toBe('Screening unavailable (timeout)');
  });
});

import { reasonText } from './screening';
describe('reasonText', () => {
  it('translates known codes and passes unknown ones through', () => {
    expect(reasonText('KO_SANCTIONS')).toBe('Sanctions match');
    expect(reasonText('KO_OTHER')).toBe('KO_OTHER');
  });
});

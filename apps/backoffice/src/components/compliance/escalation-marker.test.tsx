import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EscalationMarker } from './escalation-marker';

const escalation = {
  id: 'e1', decisionRecordId: 'DR-APP-00001-01', screening: { status: 'OK', match: true } as const,
  reasonCodes: ['KO_SANCTIONS'], escalatedAt: '2026-11-30T01:00:00.000Z',
};

describe('EscalationMarker', () => {
  it('shows the marker with the screening result and no action', () => {
    const html = renderToStaticMarkup(<EscalationMarker escalation={escalation} />);
    expect(html).toContain('Escalated to Compliance');
    expect(html).toContain('Sanctions match');
    expect(html).not.toContain('KO_SANCTIONS');
    expect(html).not.toMatch(/<button|<a |<form/);
  });

  it('renders nothing for a case that was not escalated', () => {
    expect(renderToStaticMarkup(<EscalationMarker escalation={null} />)).toBe('');
    expect(renderToStaticMarkup(<EscalationMarker escalation={undefined} />)).toBe('');
  });
});

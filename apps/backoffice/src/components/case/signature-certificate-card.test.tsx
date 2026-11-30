// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { SignatureCertificateCard } from '@/components/case/signature-certificate-card';

afterEach(cleanup);

describe('SignatureCertificateCard', () => {
  it('shows signer, time, envelope, agreement hash and terms version', () => {
    render(
      <SignatureCertificateCard
        certificate={{
          envelopeId: 'SIM-ENV-00001', signerName: 'Maria Santos', signedAt: '2026-11-30T04:00:00.000Z',
          documentHash: 'a'.repeat(64), termsVersion: '2026-11', channel: 'PORTAL',
        }}
      />,
    );
    const card = screen.getByTestId('signature-certificate');
    expect(card.textContent).toContain('Maria Santos');
    expect(card.textContent).toContain('SIM-ENV-00001');
    expect(card.textContent).toContain('a'.repeat(64));
    expect(card.textContent).toContain('2026-11');
    expect(card.textContent).toContain('Nov 30, 2026');
  });
});

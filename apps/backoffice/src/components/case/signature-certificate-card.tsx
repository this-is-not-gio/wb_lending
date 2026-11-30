import { CaseCard } from '@/components/case/case-card';
import type { SignatureCertificate } from '@/lib/types';

const FORMAT: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' };

/** The borrower's e-signature on the loan agreement. Read only: certificates are append-only. */
export function SignatureCertificateCard({ certificate }: { certificate: SignatureCertificate }) {
  const rows: [string, string][] = [
    ['Signed by', certificate.signerName],
    ['Signed', new Date(certificate.signedAt).toLocaleString('en-PH', FORMAT)],
    ['Envelope', certificate.envelopeId],
    ['Agreement hash', certificate.documentHash],
    ['Terms version', certificate.termsVersion],
  ];
  return (
    <CaseCard title="Signature certificate" tag="E-signed">
      <dl className="divide-y divide-border rounded-md border text-sm" data-testid="signature-certificate">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 px-3 py-2">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className={k === 'Agreement hash' ? 'break-all font-mono text-xs' : 'font-medium'}>{v}</dd>
          </div>
        ))}
      </dl>
    </CaseCard>
  );
}

import Link from 'next/link';
import { getAgreement, getApplication } from '@/lib/api';
import { formatCentavos } from '@/lib/money';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusPill } from '@/components/status-pill';
import { AgreementCard } from './agreement-card';
import { OfferCard } from './offer-actions';
import { RequestResponseForm } from './respond-form';

const FORMAT: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' };

export default async function ApplicationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = await getApplication(id);
  const label = a.borrowerStatus.label;
  const openOffer = label === 'Offer ready' && a.offer;
  const signing = label === 'Sign your agreement';
  const agreement = signing ? await getAgreement(id) : null;

  return (
    <>
      <div>
        <Link href="/applications" className="text-sm text-muted-foreground hover:underline">← My applications</Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold tracking-[-0.02em] tabular-nums">{formatCentavos(a.amount)}</h1>
          <StatusPill label={label} />
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{a.product} · {a.tenorMonths} months · {a.reference} · {a.purpose}</p>
        <p className="mt-3 text-sm font-medium" data-testid="next-action">{a.borrowerStatus.nextAction}</p>
      </div>

      {a.openRequest && label === 'Action needed' && (
        <Card>
          <CardHeader><CardTitle>Information request</CardTitle></CardHeader>
          <CardContent><RequestResponseForm applicationId={a.id} request={a.openRequest} /></CardContent>
        </Card>
      )}

      {a.offer && (
        <Card>
          <CardHeader><CardTitle>Your offer</CardTitle></CardHeader>
          <CardContent><OfferCard applicationId={a.id} offer={a.offer} canRespond={Boolean(openOffer)} /></CardContent>
        </Card>
      )}

      {agreement && (
        <Card>
          <CardHeader><CardTitle>Loan agreement</CardTitle></CardHeader>
          <CardContent><AgreementCard applicationId={a.id} agreement={agreement} /></CardContent>
        </Card>
      )}

      {a.certificate && (
        <Card>
          <CardHeader><CardTitle>Signature certificate</CardTitle></CardHeader>
          <CardContent>
            <dl className="divide-y divide-border rounded-md border text-sm" data-testid="certificate">
              <div className="flex justify-between gap-4 px-3 py-2"><dt className="text-muted-foreground">Envelope</dt><dd className="font-medium">{a.certificate.envelopeId}</dd></div>
              <div className="flex justify-between gap-4 px-3 py-2"><dt className="text-muted-foreground">Signed</dt><dd className="font-medium">{new Date(a.certificate.signedAt).toLocaleString('en-PH', FORMAT)}</dd></div>
              <div className="flex justify-between gap-4 px-3 py-2"><dt className="text-muted-foreground">Agreement hash</dt><dd className="break-all font-mono text-xs">{a.certificate.documentHash}</dd></div>
            </dl>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle>Documents</CardTitle></CardHeader>
        <CardContent>
          {a.documents.length === 0 ? (
            <p className="text-sm text-muted-foreground">No documents attached.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {a.documents.map((d) => (
                <li key={d.id}>{d.fileName} <span className="text-muted-foreground">· {Math.max(1, Math.round(d.sizeBytes / 1024))} KB</span></li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}

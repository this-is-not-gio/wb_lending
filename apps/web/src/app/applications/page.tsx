import Link from 'next/link';
import { listApplications } from '@/lib/api';
import { formatCentavos } from '@/lib/money';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { StatusPill } from '@/components/status-pill';

const DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Manila' };

export default async function ApplicationsPage() {
  const apps = await listApplications();
  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-extrabold tracking-[-0.02em]">My applications</h1>
        <Button asChild>
          <Link href="/applications/new">New application</Link>
        </Button>
      </div>
      {apps.length === 0 ? (
        <Card>
          <CardContent className="text-sm text-muted-foreground">You have no applications yet. Start one with “New application”.</CardContent>
        </Card>
      ) : (
        <ul className="space-y-3" aria-label="My applications">
          {apps.map((a) => (
            <li key={a.id}>
              <Link href={`/applications/${a.id}`} className="block rounded-xl border bg-card p-4 transition-colors hover:bg-accent" data-testid="application-row">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold tabular-nums">{formatCentavos(a.amount)} <span className="font-normal text-muted-foreground">over {a.tenorMonths} months</span></p>
                    <p className="text-xs text-muted-foreground">{a.product} · {a.reference} · {new Date(a.submittedAt).toLocaleDateString('en-PH', DATE)}</p>
                  </div>
                  <StatusPill label={a.borrowerStatus.label} />
                </div>
                <p className="mt-2 text-sm text-muted-foreground">{a.borrowerStatus.nextAction}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

import { ShieldAlert } from 'lucide-react';
import { EscalationsTable } from '@/components/compliance/escalations-table';
import { PageHeader } from '@/components/typography';
import { ApiError, getAmlEscalations } from '@/lib/api';

const SUBTITLE = 'Sanctions declines handed to Compliance (PRD F6). View only: the decline stands.';

export default async function AmlEscalationsPage() {
  let rows;
  try {
    rows = await getAmlEscalations();
  } catch (e) {
    // The API refuses everyone but Compliance; the sidebar already hides this screen from them.
    if (e instanceof ApiError && e.problem.status === 403) {
      return (
        <div className="space-y-6">
          <PageHeader icon={<ShieldAlert />} title="AML escalations" description={SUBTITLE} />
          <div className="rounded-lg border bg-card px-4 py-12 text-center shadow-sm">
            <p className="font-semibold">Not available for your role</p>
            <p className="mt-1 text-sm text-muted-foreground">Only Compliance can open AML escalations.</p>
          </div>
        </div>
      );
    }
    throw e;
  }
  return (
    <div className="space-y-6">
      <PageHeader
        icon={<ShieldAlert />}
        title="AML escalations"
        description={`${rows.length} ${rows.length === 1 ? 'escalation' : 'escalations'}. ${SUBTITLE}`}
      />
      <EscalationsTable rows={rows} />
    </div>
  );
}

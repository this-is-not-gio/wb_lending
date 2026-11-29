import Link from 'next/link';
import { getMe, listApplications, listDrafts } from '@/lib/api';
import { STATUSES } from '@/lib/config';
import { formatCentavos } from '@/lib/money';
import { Select } from '@/components/legacy';
import { DraftsList } from './drafts-list';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Mono, PageHeader } from '@/components/typography';
import { statusMeta } from '@/lib/status';

export default async function CasesPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const [me, apps] = await Promise.all([getMe(), listApplications(status || undefined)]);
  // Drafts are private to the officer who saved them; only a loan officer has any.
  const drafts = me.role === 'LOAN_OFFICER' ? await listDrafts() : [];
  const sorted = [...apps].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageHeader
        className="mb-0"
        title="Cases"
        description="Loan applications, newest first."
        actions={
          <>
            <form className="flex items-end gap-2">
              <Select name="status" defaultValue={status ?? ''} aria-label="Status filter" className="w-44">
                <option value="">All statuses</option>
                {STATUSES.map((s) => <option key={s} value={s}>{statusMeta(s).label}</option>)}
              </Select>
              <Button variant="outline" type="submit">Filter</Button>
            </form>
            {me.role === 'LOAN_OFFICER' && (
              <Button asChild>
                <Link href="/cases/new">New application</Link>
              </Button>
            )}
          </>
        }
      />

      <DraftsList drafts={drafts} />

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              {['Reference', 'Applicant', 'Product', 'Amount', 'Tenor', 'Status', 'Created'].map((h) => (
                <th key={h} className={`px-4 py-3 font-medium ${h === 'Amount' ? 'text-right' : ''}`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sorted.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">No applications found.</td></tr>
            )}
            {sorted.map((a) => (
              <tr key={a.id} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-medium"><Link href={`/cases/${a.id}`} className="text-primary hover:underline"><Mono>{a.reference}</Mono></Link></td>
                <td className="px-4 py-3">{a.applicant.fullName}</td>
                <td className="px-4 py-3">{a.product.name}</td>
                <td className="px-4 py-3 text-right tabular-nums">{formatCentavos(a.amount)}</td>
                <td className="px-4 py-3">{a.tenorMonths} mo</td>
                <td className="px-4 py-3"><StatusBadge status={a.status} /></td>
                <td className="px-4 py-3 text-slate-500">{new Date(a.createdAt).toLocaleString('en-PH')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

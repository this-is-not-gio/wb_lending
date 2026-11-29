import Link from 'next/link';
import { getMe, listApplications } from '@/lib/api';
import { STATUSES } from '@/lib/config';
import { formatCentavos } from '@/lib/money';
import { Badge, Button, Select, buttonClass } from '@/components/legacy';

export default async function CasesPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const [me, apps] = await Promise.all([getMe(), listApplications(status || undefined)]);
  const sorted = [...apps].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold">Cases</h1>
          <p className="text-sm text-slate-500">Loan applications, newest first.</p>
        </div>
        <div className="flex items-end gap-3">
          <form className="flex items-end gap-2">
            <Select name="status" defaultValue={status ?? ''} aria-label="Status filter" className="w-44">
              <option value="">All statuses</option>
              {STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
            </Select>
            <Button variant="outline" type="submit">Filter</Button>
          </form>
          {me.role === 'LOAN_OFFICER' && <Link href="/cases/new" className={buttonClass}>New application</Link>}
        </div>
      </div>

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
                <td className="px-4 py-3 font-medium"><Link href={`/cases/${a.id}`} className="text-accent-600 hover:underline">{a.reference}</Link></td>
                <td className="px-4 py-3">{a.applicant.fullName}</td>
                <td className="px-4 py-3">{a.product.name}</td>
                <td className="px-4 py-3 text-right tabular-nums">{formatCentavos(a.amount)}</td>
                <td className="px-4 py-3">{a.tenorMonths} mo</td>
                <td className="px-4 py-3"><Badge status={a.status} /></td>
                <td className="px-4 py-3 text-slate-500">{new Date(a.createdAt).toLocaleString('en-PH')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

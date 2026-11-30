import { UserCog } from 'lucide-react';
import { ProblemAlert } from '@/components/legacy';
import { CaseCard } from '@/components/case/case-card';
import { PageHeader } from '@/components/typography';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ApiError, getAdminUsers } from '@/lib/api';
import { ROLE_LABELS } from '@/lib/config';
import { initials } from '@/lib/initials';
import { scopeText } from '@/lib/scope';

export const dynamic = 'force-dynamic';

/** Read-only staff list. Sign-in is simulated (no real SSO). */
export default async function UsersPage() {
  try {
    const users = await getAdminUsers();
    return (
      <div className="space-y-6">
        <PageHeader icon={<UserCog />} title="Users and roles" description="Seeded staff and what each role may do. Read-only." />
        <CaseCard title="Staff" flush className="gap-0 pb-0">
          <Table className="[&_td:first-child]:pl-6 [&_td:last-child]:pr-6 [&_th:first-child]:pl-6 [&_th:last-child]:pr-6">
            <TableHeader>
              <TableRow>
                <TableHead>Person</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Scope</TableHead>
                <TableHead>Sign-in</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((u) => (
                <TableRow key={u.id} data-testid="user-row">
                  <TableCell>
                    <div className="flex items-center gap-2.5">
                      <Avatar className="size-8">
                        <AvatarFallback className="text-xs font-bold">{initials(u.name)}</AvatarFallback>
                      </Avatar>
                      <span className="font-semibold">{u.name}</span>
                    </div>
                  </TableCell>
                  <TableCell>{ROLE_LABELS[u.role] ?? u.role}</TableCell>
                  <TableCell>{scopeText(u.approvalLimitCentavos, u.allowedGrades)}</TableCell>
                  <TableCell>Simulated SSO</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CaseCard>
      </div>
    );
  } catch (e) {
    if (e instanceof ApiError && e.problem.status === 403) {
      return <ProblemAlert title="Access denied" detail="Access denied. Only the tenant administrator can open Configuration." />;
    }
    throw e;
  }
}

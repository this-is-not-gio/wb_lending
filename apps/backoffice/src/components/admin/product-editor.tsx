'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { createProductDraft, productVersionAction, saveProductVersion, type ConfigResult } from '@/app/admin/config-actions';
import { CaseCard } from '@/components/case/case-card';
import { ConfigStatusBadge } from '@/components/admin/config-status-badge';
import { ProductFieldInputs, type ProductSection } from '@/components/admin/product-fields';
import { Input, Label, ProblemAlert } from '@/components/legacy';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { actionStates, CAN_CONFIGURE, formFromVersion, parseProductForm, serverFieldErrors, type Actor, type ProductForm } from '@/lib/config-form';
import { formatCentavos } from '@/lib/money';
import type { ConfigProductDetail, ProblemDetails, RuleSetVersionView } from '@/lib/types';

const WHEN: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' };
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-PH', WHEN) : '—');

const SECTION_TITLE: Record<ProductSection, { title: string; description: string }> = {
  overview: { title: 'Overview', description: 'How the product is named and referenced in core banking.' },
  amounts: { title: 'Amounts and limits', description: 'Loan size, tenor and the amount an officer may approve without referral.' },
  policy: { title: 'Decision policy', description: 'Score bands and the rule set used to decide applications.' },
  documents: { title: 'Documents', description: 'What an application for this product must include.' },
};

const TABS: { value: ProductSection | 'versions'; label: string }[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'amounts', label: 'Amounts and limits' },
  { value: 'policy', label: 'Decision policy' },
  { value: 'documents', label: 'Documents' },
  { value: 'versions', label: 'Versions' },
];

/**
 * A product's configuration: the open draft when there is one (editable by its author), otherwise the published
 * version (read-only). Disabled buttons show the reason; the API enforces author-only edits and maker-checker anyway.
 */
export function ProductEditor({ detail, me, ruleSets }: { detail: ConfigProductDetail; me: Actor; ruleSets: RuleSetVersionView[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const draft = detail.draft;
  const shown = draft ?? detail.published ?? detail.versions[0];
  const [form, setForm] = useState<ProductForm>(() => formFromVersion(shown));
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [note, setNote] = useState('');
  const [tab, setTab] = useState<string>('overview');

  const canConfigure = CAN_CONFIGURE.includes(me.role);
  const states = actionStates(draft, me);
  const editable = draft?.status === 'DRAFT' && states.save.visible && states.save.disabledReason === null;
  const change = (patch: Partial<ProductForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    setDirty(true);
  };

  const fail = (p: ProblemDetails) => {
    const fieldErrors = serverFieldErrors(p);
    setErrors(fieldErrors);
    // Show the banner only for what no field can show.
    setProblem(Object.keys(fieldErrors).some((k) => k !== '_') && p.status === 422 ? (fieldErrors._ ? p : null) : p);
    const first = Object.keys(fieldErrors).find((k) => k !== '_');
    if (first) setTab(first === 'name' || first === 'coreProductRef' ? 'overview' : first === 'documents' ? 'documents' : first === 'bands' || first === 'declineBelow' || first === 'approveFrom' || first === 'ruleSetVersion' ? 'policy' : 'amounts');
  };

  /** Runs a call, then refreshes; a refusal leaves the form as typed. */
  const run = (call: () => Promise<ConfigResult<unknown>>, after?: () => void) =>
    start(async () => {
      setProblem(null);
      setErrors({});
      const res = await call();
      if (!res.ok) return fail(res.problem);
      setDirty(false);
      after?.();
      router.refresh();
    });

  const parsed = () => {
    const p = parseProductForm(form);
    if (!p.ok) {
      setErrors(p.errors);
      return null;
    }
    return p.body;
  };

  const save = () => {
    const body = parsed();
    if (body && draft) run(() => saveProductVersion(draft.id, body));
  };

  /** Submit stores what is on screen first, so the reviewer sees exactly this. */
  const submit = () => {
    if (!draft) return;
    const body = dirty ? parsed() : undefined;
    if (dirty && !body) return;
    run(async () => {
      if (body) {
        const saved = await saveProductVersion(draft.id, body);
        if (!saved.ok) return saved;
      }
      return productVersionAction(draft.id, 'submit');
    });
  };

  const sectionInputs = (section: ProductSection) => (
    <ProductFieldInputs section={section} form={form} onChange={change} errors={errors} disabled={!editable || pending} ruleSets={ruleSets} />
  );

  return (
    <div className="space-y-6" data-testid="product-editor">
      <div className="flex flex-wrap items-center gap-2">
        {detail.published && <ConfigStatusBadge status="PUBLISHED" version={detail.published.version} />}
        {draft && <ConfigStatusBadge status={draft.status} version={draft.version} />}
        {draft && <span className="text-sm text-muted-foreground">by {draft.author.name}</span>}
        {draft?.status === 'DRAFT' && draft.reviewNote && (
          <span className="text-sm text-muted-foreground" data-testid="return-note">Returned: {draft.reviewNote}</span>
        )}
      </div>

      {problem && <ProblemAlert title={problem.title ?? 'Change refused'} detail={problem.detail} errors={Object.keys(errors).some((k) => k !== '_') ? undefined : problem.errors} />}

      {canConfigure && (
        <Card>
          <CardContent className="flex flex-wrap items-start gap-3 pt-6" data-testid="action-bar">
            {!draft && (
              <Button type="button" disabled={pending} onClick={() => run(() => createProductDraft(detail.code))}>Create draft</Button>
            )}
            {states.save.visible && (
              <>
                <Button type="button" variant="outline" disabled={pending || states.save.disabledReason !== null || !dirty} onClick={save}>Save</Button>
                <Button type="button" variant="outline" disabled={pending || states.discard.disabledReason !== null} onClick={() => draft && run(() => productVersionAction(draft.id, 'discard'))}>Discard</Button>
                <Button type="button" disabled={pending || states.submit.disabledReason !== null} onClick={submit}>Submit for review</Button>
                {states.save.disabledReason && <p className="basis-full text-sm text-muted-foreground" data-testid="action-reason">{states.save.disabledReason}</p>}
              </>
            )}
            {states.approve.visible && (
              <>
                <Button type="button" disabled={pending || states.approve.disabledReason !== null} onClick={() => draft && run(() => productVersionAction(draft.id, 'approve'))}>Approve and publish</Button>
                <div>
                  <Label htmlFor="return-note-input">Return note</Label>
                  <Input id="return-note-input" value={note} maxLength={500} disabled={pending || states.return.disabledReason !== null} onChange={(e) => setNote(e.target.value)} />
                </div>
                <Button type="button" variant="outline" disabled={pending || states.return.disabledReason !== null} onClick={() => draft && run(() => productVersionAction(draft.id, 'return', note.trim() || undefined), () => setNote(''))}>Return</Button>
                {states.approve.disabledReason && <p className="basis-full text-sm text-muted-foreground" data-testid="action-reason">{states.approve.disabledReason}</p>}
              </>
            )}
          </CardContent>
        </Card>
      )}

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          {TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>{t.label}</TabsTrigger>
          ))}
        </TabsList>
        {(['overview', 'amounts', 'policy', 'documents'] as const).map((s) => (
          <TabsContent key={s} value={s}>
            <Card>
              <CardHeader>
                <CardTitle>{SECTION_TITLE[s].title}</CardTitle>
                <p className="text-sm text-muted-foreground">{SECTION_TITLE[s].description}</p>
              </CardHeader>
              <CardContent>{sectionInputs(s)}</CardContent>
            </Card>
          </TabsContent>
        ))}
        <TabsContent value="versions">
          <CaseCard title="Version history" flush className="gap-0 pb-0">
              <Table className="[&_td:first-child]:pl-6 [&_td:last-child]:pr-6 [&_th:first-child]:pl-6 [&_th:last-child]:pr-6">
                <TableHeader>
                  <TableRow>
                    <TableHead>Version</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Amounts</TableHead>
                    <TableHead>Rule set</TableHead>
                    <TableHead>Author</TableHead>
                    <TableHead>Reviewer</TableHead>
                    <TableHead>Published</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {detail.versions.map((v) => (
                    <TableRow key={v.id} data-testid="version-row">
                      <TableCell className="font-semibold">v{v.version}</TableCell>
                      <TableCell><ConfigStatusBadge status={v.status} /></TableCell>
                      <TableCell>{formatCentavos(v.minAmountCentavos)} – {formatCentavos(v.maxAmountCentavos)}</TableCell>
                      <TableCell>v{v.ruleSetVersion}</TableCell>
                      <TableCell>{v.author.name}</TableCell>
                      <TableCell>{v.reviewer?.name ?? '—'}</TableCell>
                      <TableCell>{when(v.publishedAt)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
          </CaseCard>
        </TabsContent>
      </Tabs>
    </div>
  );
}

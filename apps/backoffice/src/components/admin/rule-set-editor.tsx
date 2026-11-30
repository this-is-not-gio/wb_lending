'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ruleSetVersionAction, saveRuleSetVersion, type ConfigResult } from '@/app/admin/config-actions';
import { CaseCard } from '@/components/case/case-card';
import { ConfigStatusBadge } from '@/components/admin/config-status-badge';
import { Field } from '@/components/admin/product-fields';
import { Input, Label, ProblemAlert, Select } from '@/components/legacy';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { actionStates, CAN_CONFIGURE, formFromRuleSet, parseRuleSetForm, RULE_SET_FIELD_OF, serverFieldErrors, type Actor, type RuleSetForm } from '@/lib/config-form';
import type { ProblemDetails, ReferralKey, RuleSetVersionView } from '@/lib/types';

interface RuleRow {
  id: string;
  label: string;
  type: 'Knockout' | 'Referral';
  /** Referral rules can be switched off; knockouts are always on. */
  toggle?: ReferralKey;
}

const RULES: RuleRow[] = [
  { id: 'age', label: 'Age', type: 'Knockout' },
  { id: 'sanctions', label: 'Sanctions screening', type: 'Knockout' },
  { id: 'default', label: 'Existing default', type: 'Knockout' },
  { id: 'dti', label: 'Debt-to-income', type: 'Referral', toggle: 'dti' },
  { id: 'mismatch', label: 'Income mismatch', type: 'Referral', toggle: 'mismatch' },
  { id: 'thin', label: 'Thin bureau file', type: 'Referral', toggle: 'thin' },
  { id: 'limit', label: 'Above auto-approval limit', type: 'Referral', toggle: 'limit' },
];

/**
 * One rule-set version: each rule with its type, condition and active state. Knockout toggles are shown locked (the API
 * refuses to switch them off). The author edits a DRAFT; a different configuration user approves or returns it.
 */
export function RuleSetEditor({ rule, me }: { rule: RuleSetVersionView; me: Actor }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [form, setForm] = useState<RuleSetForm>(() => formFromRuleSet(rule));
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [note, setNote] = useState('');

  const states = actionStates(rule, me);
  const editable = rule.status === 'DRAFT' && states.save.visible && states.save.disabledReason === null;
  const canConfigure = CAN_CONFIGURE.includes(me.role);
  const change = (patch: Partial<RuleSetForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    setDirty(true);
  };

  const run = (call: () => Promise<ConfigResult<unknown>>, after?: () => void) =>
    start(async () => {
      setProblem(null);
      setErrors({});
      const res = await call();
      if (!res.ok) {
        const fieldErrors = serverFieldErrors(res.problem, RULE_SET_FIELD_OF);
        setErrors(fieldErrors);
        setProblem(Object.keys(fieldErrors).some((k) => k !== '_') && !fieldErrors._ ? null : res.problem);
        return;
      }
      setDirty(false);
      after?.();
      router.refresh();
    });

  const parsed = () => {
    const p = parseRuleSetForm(form);
    if (!p.ok) {
      setErrors(p.errors);
      return null;
    }
    return p.body;
  };
  const save = () => {
    const body = parsed();
    if (body) run(() => saveRuleSetVersion(rule.id, body));
  };
  const submit = () => {
    const body = dirty ? parsed() : undefined;
    if (dirty && !body) return;
    run(async () => {
      if (body) {
        const saved = await saveRuleSetVersion(rule.id, body);
        if (!saved.ok) return saved;
      }
      return ruleSetVersionAction(rule.id, 'submit');
    });
  };

  const condition = (r: RuleRow) => {
    const disabled = !editable || pending;
    switch (r.id) {
      case 'age':
        return (
          <div className="flex flex-wrap items-center gap-2">
            <span>Between</span>
            <Input aria-label="Minimum age" className="w-20" inputMode="numeric" value={form.minAge} disabled={disabled} onChange={(e) => change({ minAge: e.target.value })} />
            <span>and</span>
            <Input aria-label="Maximum age" className="w-20" inputMode="numeric" value={form.maxAge} disabled={disabled} onChange={(e) => change({ maxAge: e.target.value })} />
            <span>years old</span>
          </div>
        );
      case 'sanctions':
        return 'No sanctions match';
      case 'default':
        return 'No existing default';
      case 'dti':
        return (
          <div className="flex flex-wrap items-center gap-2">
            <span>At most</span>
            <Input aria-label="DTI cap (basis points)" className="w-24" inputMode="numeric" value={form.dtiCapBasisPoints} disabled={disabled} onChange={(e) => change({ dtiCapBasisPoints: e.target.value })} />
            <span>basis points of verified income</span>
          </div>
        );
      case 'mismatch':
        return (
          <div className="flex flex-wrap items-center gap-2">
            <span>Verified income within</span>
            <Input aria-label="Income mismatch (percent)" className="w-20" inputMode="numeric" value={form.incomeMismatchPct} disabled={disabled} onChange={(e) => change({ incomeMismatchPct: e.target.value })} />
            <span>% of declared</span>
          </div>
        );
      case 'thin':
        return 'Bureau file is full (not thin)';
      default:
        return "Amount within the product's auto-approval limit";
    }
  };

  return (
    <div className="space-y-6" data-testid="rule-set-editor">
      <div className="flex flex-wrap items-center gap-2">
        <ConfigStatusBadge status={rule.status} version={rule.version} />
        <span className="text-sm text-muted-foreground">by {rule.author.name}</span>
        {rule.usedBy.length > 0 && <span className="text-sm text-muted-foreground">Used by {rule.usedBy.join(', ')}</span>}
        {rule.status === 'DRAFT' && rule.reviewNote && <span className="text-sm text-muted-foreground">Returned: {rule.reviewNote}</span>}
      </div>

      {problem && <ProblemAlert title={problem.title ?? 'Change refused'} detail={problem.detail} errors={problem.errors} />}

      {canConfigure && (states.save.visible || states.approve.visible) && (
        <Card>
          <CardContent className="flex flex-wrap items-start gap-3 pt-6" data-testid="action-bar">
            {states.save.visible && (
              <>
                <Button type="button" variant="outline" disabled={pending || states.save.disabledReason !== null || !dirty} onClick={save}>Save</Button>
                <Button type="button" variant="outline" disabled={pending || states.discard.disabledReason !== null} onClick={() => run(() => ruleSetVersionAction(rule.id, 'discard'))}>Discard</Button>
                <Button type="button" disabled={pending || states.submit.disabledReason !== null} onClick={submit}>Submit for review</Button>
                {states.save.disabledReason && <p className="basis-full text-sm text-muted-foreground" data-testid="action-reason">{states.save.disabledReason}</p>}
              </>
            )}
            {states.approve.visible && (
              <>
                <Button type="button" disabled={pending || states.approve.disabledReason !== null} onClick={() => run(() => ruleSetVersionAction(rule.id, 'approve'))}>Approve and publish</Button>
                <div>
                  <Label htmlFor="rs-return-note">Return note</Label>
                  <Input id="rs-return-note" value={note} maxLength={500} disabled={pending || states.return.disabledReason !== null} onChange={(e) => setNote(e.target.value)} />
                </div>
                <Button type="button" variant="outline" disabled={pending || states.return.disabledReason !== null} onClick={() => run(() => ruleSetVersionAction(rule.id, 'return', note.trim() || undefined), () => setNote(''))}>Return</Button>
                {states.approve.disabledReason && <p className="basis-full text-sm text-muted-foreground" data-testid="action-reason">{states.approve.disabledReason}</p>}
              </>
            )}
          </CardContent>
        </Card>
      )}

      <CaseCard title="Rules" flush className="gap-0 pb-0">
          <Table className="[&_td:first-child]:pl-6 [&_td:last-child]:pr-6 [&_th:first-child]:pl-6 [&_th:last-child]:pr-6">
            <TableHeader>
              <TableRow>
                <TableHead>Rule</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Condition</TableHead>
                <TableHead>Active</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {RULES.map((r) => (
                <TableRow key={r.id} data-testid="rule-row" data-rule={r.id}>
                  <TableCell className="font-semibold">{r.label}</TableCell>
                  <TableCell><Badge variant="outline">{r.type}</Badge></TableCell>
                  <TableCell>{condition(r)}</TableCell>
                  <TableCell>
                    {r.toggle ? (
                      <Switch
                        aria-label={`${r.label} rule active`}
                        checked={form.referrals[r.toggle]}
                        disabled={!editable || pending}
                        onCheckedChange={(on) => change({ referrals: { ...form.referrals, [r.toggle!]: on } })}
                      />
                    ) : (
                      <div className="flex items-center gap-2">
                        <Switch aria-label={`${r.label} rule is always on`} checked disabled />
                        <span className="text-xs text-muted-foreground">Locked</span>
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <div className="mt-4 space-y-1 px-6">
            {(['age', 'dtiCapBasisPoints', 'incomeMismatchPct'] as const).map((k) => errors[k] && (
              <p key={k} role="alert" className="text-xs font-medium text-danger" data-testid={`error-${k}`}>{errors[k]}</p>
            ))}
            {errors.referrals && <p role="alert" className="text-xs font-medium text-danger">{errors.referrals}</p>}
          </div>
          <div className="mt-4 max-w-xs px-6">
            <Field id="rs-proxy-grade" label="DTI proxy grade" hint="Grade used to estimate the installment before the real grade is known." error={errors.dtiProxyGrade}>
              <Select
                id="rs-proxy-grade"
                value={form.dtiProxyGrade}
                disabled={!editable || pending}
                onChange={(e) => change({ dtiProxyGrade: e.target.value })}
              >
                {['A', 'B', 'C', 'D', 'E'].map((g) => <option key={g} value={g}>{g}</option>)}
              </Select>
            </Field>
          </div>
          <p className="mt-4 px-6 pb-5 text-xs text-muted-foreground">The grey-zone score band and the AML screening referral are fixed. Knockout rules are always on and run first.</p>
      </CaseCard>
    </div>
  );
}

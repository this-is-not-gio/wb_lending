'use client';
import { useState, useTransition } from 'react';
import { logContact } from '@/app/actions';
import { Label, ProblemAlert, Select, Textarea } from '@/components/legacy';
import { Button } from '@/components/ui/button';
import { CONTACT_OUTCOMES, NOTE_MAX_LENGTH } from '@/lib/collections';
import type { ContactChannel, ContactRules, ProblemDetails } from '@/lib/types';

/**
 * "Log contact" form. Disabled when the rules say a contact is not allowed now; that is cosmetic only, the API
 * enforces hours, daily limit and delinquency, and its refusal is shown inline.
 */
export function LogContactForm({ loanId, rules, fixedChannel }: { loanId: string; rules: ContactRules; fixedChannel?: ContactChannel }) {
  const [pending, start] = useTransition();
  const [channel, setChannel] = useState<ContactChannel>(fixedChannel ?? 'CALL');
  const [outcome, setOutcome] = useState(CONTACT_OUTCOMES[fixedChannel ?? 'CALL'][0].value);
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [saved, setSaved] = useState(false);

  const changeChannel = (next: ContactChannel) => {
    setChannel(next);
    setOutcome(CONTACT_OUTCOMES[next][0].value);
  };

  const submit = () =>
    start(async () => {
      setProblem(null);
      setSaved(false);
      const res = await logContact(loanId, { channel, outcome, note: note.trim() || undefined });
      if (res.ok) {
        setNote('');
        setSaved(true);
      } else setProblem(res.problem);
    });

  const disabled = pending || !rules.allowedNow;
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {!fixedChannel && <div>
          <Label htmlFor="contact-channel">Channel</Label>
          <Select id="contact-channel" value={channel} disabled={!rules.allowedNow} onChange={(e) => changeChannel(e.target.value as ContactChannel)}>
            <option value="CALL">Call</option>
            <option value="SMS">SMS</option>
          </Select>
        </div>}
        <div>
          <Label htmlFor="contact-outcome">Outcome</Label>
          <Select id="contact-outcome" value={outcome} disabled={!rules.allowedNow} onChange={(e) => setOutcome(e.target.value)}>
            {CONTACT_OUTCOMES[channel].map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
        </div>
      </div>
      <div>
        <Label htmlFor="contact-note">Note (optional)</Label>
        <Textarea
          id="contact-note"
          rows={3}
          maxLength={NOTE_MAX_LENGTH}
          value={note}
          disabled={!rules.allowedNow}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
      {problem && <ProblemAlert title={problem.title} detail={problem.detail} errors={problem.errors} />}
      {saved && <p role="status" className="text-sm text-muted-foreground">Contact logged.</p>}
      <Button type="submit" disabled={disabled}>{pending ? 'Logging…' : fixedChannel === 'SMS' ? 'Log SMS reminder' : fixedChannel === 'CALL' ? 'Log call' : 'Log contact'}</Button>
    </form>
  );
}

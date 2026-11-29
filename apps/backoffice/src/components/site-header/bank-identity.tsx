import { BANK_NAME, bankInitials } from '@/lib/config';

export function BankIdentity({ name = BANK_NAME }: { name?: string }) {
  return (
    <div className="hidden items-center gap-2 bank:flex" data-testid="bank-identity">
      <span
        aria-hidden="true"
        className="grid size-[26px] place-items-center rounded-lg bg-gold-500 text-[11px] font-extrabold text-ink-900"
      >
        {bankInitials(name)}
      </span>
      <span className="text-[13px] font-bold text-ink-900">{name}</span>
    </div>
  );
}

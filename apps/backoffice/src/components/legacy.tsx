import * as React from 'react';

const cx = (...c: (string | false | undefined | null)[]) => c.filter(Boolean).join(' ');

export function Button({ variant = 'primary', className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'outline' | 'ghost' }) {
  return (
    <button
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-md px-3.5 py-2 text-sm font-medium transition disabled:opacity-50 disabled:cursor-not-allowed',
        variant === 'primary' && 'bg-accent-600 text-white hover:bg-accent-700',
        variant === 'outline' && 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50',
        variant === 'ghost' && 'text-slate-600 hover:bg-slate-100',
        className,
      )}
      {...p}
    />
  );
}

export const buttonClass = 'inline-flex items-center rounded-md bg-accent-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-accent-700';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...p }, ref) {
  return <input ref={ref} className={cx('w-full rounded-md border border-input bg-white px-3 py-2 text-sm focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50', className)} {...p} />;
});

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, ...p }, ref) {
  return <select ref={ref} className={cx('w-full rounded-md border border-input bg-white px-3 py-2 text-sm focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50', className)} {...p} />;
});

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...p }, ref) {
  return <textarea ref={ref} className={cx('w-full rounded-md border border-input bg-white px-3 py-2 text-sm focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50', className)} {...p} />;
});

export function Label(p: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className="mb-1 block text-sm font-medium text-slate-700" {...p} />;
}

export function Card({ title, children, className }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cx('rounded-lg border border-slate-200 bg-white shadow-sm', className)}>
      {title && <h2 className="border-b border-slate-200 px-5 py-3 text-sm font-semibold text-slate-800">{title}</h2>}
      <div className="p-5">{children}</div>
    </section>
  );
}

const STATUS_STYLE: Record<string, string> = {
  SUBMITTED: 'bg-accent-50 text-accent-700 ring-accent-100',
  APPROVED: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  BOOKED: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  DISBURSED: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  DECLINED: 'bg-red-50 text-red-700 ring-red-200',
  REFERRED: 'bg-amber-50 text-amber-800 ring-amber-200',
  PENDING_APPROVAL: 'bg-violet-50 text-violet-700 ring-violet-200',
  PENDING_CHECKER: 'bg-sky-50 text-sky-700 ring-sky-200',
};

export function Badge({ status }: { status: string }) {
  return (
    <span className={cx('inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset', STATUS_STYLE[status] ?? 'bg-slate-100 text-slate-700 ring-slate-200')}>
      {status.replace(/_/g, ' ')}
    </span>
  );
}

export function Facts({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
      {items.map(([k, v]) => (
        <div key={k}>
          <dt className="text-xs uppercase tracking-wide text-slate-500">{k}</dt>
          <dd className="mt-0.5 text-sm text-slate-900">{v ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ProblemAlert({ title, detail, errors }: { title?: string; detail?: string; errors?: string[] }) {
  return (
    <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
      <p className="font-semibold">{title ?? 'Request failed'}</p>
      {detail && <p className="mt-1">{detail}</p>}
      {errors && errors.length > 0 && (
        <ul className="mt-2 list-disc pl-5">
          {errors.map((e) => <li key={e}>{e}</li>)}
        </ul>
      )}
    </div>
  );
}

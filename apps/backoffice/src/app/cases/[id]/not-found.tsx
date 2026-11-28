import Link from 'next/link';

export default function CaseNotFound() {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-10 text-center">
      <h1 className="text-lg font-semibold">Case not found</h1>
      <p className="mt-2 text-sm text-slate-500">No application exists with that id.</p>
      <Link href="/cases" className="mt-4 inline-block text-sm text-accent-600 hover:underline">Back to cases</Link>
    </div>
  );
}

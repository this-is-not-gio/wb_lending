import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md px-4 py-24 text-center">
      <h1 className="text-xl font-semibold">Page not found</h1>
      <Link href="/cases" className="mt-4 inline-block text-sm text-accent-600 hover:underline">Back to cases</Link>
    </main>
  );
}

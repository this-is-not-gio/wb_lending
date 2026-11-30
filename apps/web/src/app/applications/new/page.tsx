import Link from 'next/link';
import { NewApplicationForm } from './new-application-form';

export default function NewApplicationPage() {
  return (
    <>
      <div>
        <Link href="/applications" className="text-sm text-muted-foreground hover:underline">← My applications</Link>
        <h1 className="mt-2 text-2xl font-extrabold tracking-[-0.02em]">New application</h1>
        <p className="mt-1 text-sm text-muted-foreground">Personal loan. Enter the amount in pesos; we will tell you the result straight away.</p>
      </div>
      <NewApplicationForm />
    </>
  );
}

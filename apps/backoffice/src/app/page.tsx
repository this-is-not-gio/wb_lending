import { redirect } from 'next/navigation';
import { getMe } from '@/lib/api';
import { homePath } from '@/lib/home';

export default async function Home() {
  const me = await getMe();
  redirect(homePath(me.role));
}

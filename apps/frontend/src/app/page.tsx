import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/auth/session';
import { landingRoute } from '@/lib/auth/permissions';

export default async function Index() {
  const session = await requireSession();
  redirect(landingRoute(session.role));
}

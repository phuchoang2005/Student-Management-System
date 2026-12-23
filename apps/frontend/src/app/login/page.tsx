import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth/session';
import { auth } from '@/lib/api/endpoints';
import { landingRoute } from '@/lib/auth/permissions';
import LoginForm from './LoginForm';

export default async function LoginPage() {
  const session = await getSession();
  if (session)
    redirect(session.mustChangePassword ? '/change-password' : landingRoute(session.role));
  const demoAccounts = await auth.demoAccounts().catch(() => []);
  return <LoginForm demoAccounts={demoAccounts} />;
}

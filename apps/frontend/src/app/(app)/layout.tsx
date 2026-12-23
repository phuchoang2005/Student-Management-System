import AppShell from '@/components/AppShell';
import { requireSession } from '@/lib/auth/session';
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  return (
    <AppShell session={session} key={session.username}>
      {children}
    </AppShell>
  );
}

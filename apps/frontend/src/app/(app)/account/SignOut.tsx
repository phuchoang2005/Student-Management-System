'use client';
import { LogOut } from 'lucide-react';
import Button from '@/components/ui/Button';
import { logout } from '@/lib/actions/auth';
import { clearRecent } from '@/lib/recent';

export default function SignOut({ username }: { username: string }) {
  return (
    <form action={logout} onSubmit={() => clearRecent(username)}>
      <Button type="submit" tone="neutral" variant="outline">
        <LogOut strokeWidth={1.5} />
        Sign out
      </Button>
    </form>
  );
}

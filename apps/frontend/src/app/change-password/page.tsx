import { requireSession } from '@/lib/auth/session';
import ChangePasswordForm from './ChangePasswordForm';

export default async function ChangePasswordPage() {
  return <ChangePasswordForm session={await requireSession(true)} />;
}

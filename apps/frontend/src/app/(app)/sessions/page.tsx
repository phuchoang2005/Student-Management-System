import { requireSession, load } from '@/lib/auth/session';
import { can } from '@/lib/auth/permissions';
import Forbidden from '@/components/Forbidden';

import { sessions } from '@/lib/api/endpoints';
import View from './View';

export default async function Page() {
  const session = await requireSession();
  if (!can(session.role, 'sessions:manage')) return <Forbidden />;
  return <View result={await load(sessions.list())} />;
}

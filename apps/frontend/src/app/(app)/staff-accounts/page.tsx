import { requireSession, load } from '@/lib/auth/session';
import { can } from '@/lib/auth/permissions';
import Forbidden from '@/components/Forbidden';
import { param, type Search } from '@/lib/api/query';
import { staffAccounts } from '@/lib/api/endpoints';
import View from './View';

export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const session = await requireSession();
  if (!can(session.role, 'staff:manage')) return <Forbidden />;
  const value = Number(param(await searchParams, 'page'));
  const page = Number.isSafeInteger(value) && value > 0 ? value : 0;
  return <View result={await load(staffAccounts.list(page))} page={page} />;
}

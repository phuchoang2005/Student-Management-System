import { requireSession, load } from '@/lib/auth/session';
import { can } from '@/lib/auth/permissions';
import Forbidden from '@/components/Forbidden';
import { param, type Search } from '@/lib/api/query';
import { students, me } from '@/lib/api/endpoints';
import View, { MyRecord } from './View';

export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const session = await requireSession();
  if (!can(session.role, 'students:read')) return <Forbidden />;
  const query = await searchParams;
  const cursor = param(query, 'cursor');
  if (session.role === 'STUDENT') return <MyRecord result={await load(me.profile())} />;
  return (
    <View session={session} result={await load(students.search(param(query, 'query'), cursor))} />
  );
}

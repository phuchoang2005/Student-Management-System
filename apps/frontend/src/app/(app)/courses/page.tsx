import { requireSession, load } from '@/lib/auth/session';
import { can } from '@/lib/auth/permissions';
import Forbidden from '@/components/Forbidden';
import { param, type Search } from '@/lib/api/query';
import { courses, me } from '@/lib/api/endpoints';
import View from './View';

export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const session = await requireSession();
  if (!can(session.role, 'courses:read')) return <Forbidden />;
  const query = await searchParams;
  const cursor = param(query, 'cursor');
  if (session.role === 'STUDENT')
    return <View session={session} result={await load(me.courses(cursor))} />;
  return (
    <View session={session} result={await load(courses.search(param(query, 'query'), cursor))} />
  );
}

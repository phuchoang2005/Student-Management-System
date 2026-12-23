import { requireSession, load } from '@/lib/auth/session';
import { can } from '@/lib/auth/permissions';
import Forbidden from '@/components/Forbidden';
import { param, type Search } from '@/lib/api/query';
import { books, me } from '@/lib/api/endpoints';
import View from './View';

export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const session = await requireSession();
  if (!can(session.role, 'books:read')) return <Forbidden />;
  const query = await searchParams;
  const cursor = param(query, 'cursor');
  if (session.role === 'STUDENT') {
    const result = await load(
      me.books(cursor).then((page) => ({
        ...page,
        content: page.content.map((book) => ({ ...book, ownerStudentCode: null })),
      })),
    );
    return <View session={session} result={result} />;
  }
  return (
    <View session={session} result={await load(books.search(param(query, 'query'), cursor))} />
  );
}

import { requireSession, load } from '@/lib/auth/session';
import { can } from '@/lib/auth/permissions';
import Forbidden from '@/components/Forbidden';

import { books } from '@/lib/api/endpoints';
import View from './View';

export default async function Page({ params }: { params: Promise<{ isbn: string }> }) {
  const session = await requireSession();
  if (!can(session.role, 'books:read')) return <Forbidden />;
  const { isbn } = await params;
  const record = load(books.get(isbn));
  return <View key={isbn} session={session} recordKey={isbn} result={await record} />;
}

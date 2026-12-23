import { requireSession, load } from '@/lib/auth/session';
import { can } from '@/lib/auth/permissions';
import Forbidden from '@/components/Forbidden';
import { param, type Search } from '@/lib/api/query';
import { students, books, enrollments } from '@/lib/api/endpoints';
import { Suspense } from 'react';
import RecordSkeleton from '@/components/ui/RecordSkeleton';
import View, { BorrowedBooks, EnrolledCourses } from './View';

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<Search>;
}) {
  const session = await requireSession();
  if (!can(session.role, 'students:read')) return <Forbidden />;
  const { code } = await params;
  const record = load(students.get(code));
  const cursor = param(await searchParams, 'cursor');
  return (
    <View key={code} session={session} recordKey={code} result={await record}>
      {session.role === 'LIBRARIAN' ? (
        <Suspense fallback={<RecordSkeleton fields={3} />}>
          <BorrowedBooksSection code={code} cursor={cursor} />
        </Suspense>
      ) : null}
      {can(session.role, 'enrollments:read') ? (
        <Suspense fallback={<RecordSkeleton fields={3} />}>
          <EnrolledCoursesSection code={code} cursor={cursor} />
        </Suspense>
      ) : null}
    </View>
  );
}

async function BorrowedBooksSection({ code, cursor }: { code: string; cursor?: string }) {
  return <BorrowedBooks result={await load(books.search(undefined, cursor, 20, code))} />;
}

async function EnrolledCoursesSection({ code, cursor }: { code: string; cursor?: string }) {
  return <EnrolledCourses result={await load(enrollments.byStudent(code, cursor))} />;
}

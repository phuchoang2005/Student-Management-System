import { requireSession, load } from '@/lib/auth/session';
import { can } from '@/lib/auth/permissions';
import Forbidden from '@/components/Forbidden';
import { param, type Search } from '@/lib/api/query';
import { courses, enrollments } from '@/lib/api/endpoints';
import { Suspense } from 'react';
import RecordSkeleton from '@/components/ui/RecordSkeleton';
import View, { Roster } from './View';

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<Search>;
}) {
  const session = await requireSession();
  if (!can(session.role, 'courses:read')) return <Forbidden />;
  const { code } = await params;
  const record = load(courses.get(code));
  const cursor = param(await searchParams, 'cursor');
  return (
    <View key={code} session={session} recordKey={code} result={await record}>
      {can(session.role, 'enrollments:read') ? (
        <Suspense fallback={<RecordSkeleton fields={3} />}>
          <RosterSection code={code} cursor={cursor} />
        </Suspense>
      ) : null}
    </View>
  );
}

async function RosterSection({ code, cursor }: { code: string; cursor?: string }) {
  return <Roster result={await load(enrollments.byCourse(code, cursor))} />;
}

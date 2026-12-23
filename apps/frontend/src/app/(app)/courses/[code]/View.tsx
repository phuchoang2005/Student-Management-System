'use client';
import LocalDate from '@/components/LocalDate';
import { useRouteCursor } from '@/lib/hooks/useRoutePage';
import { restore, type Result } from '@/lib/api/errors';

import { Box, Heading } from '@chakra-ui/react';
import { Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

import CursorPagination from '@/components/CursorPagination';
import DataTable from '@/components/DataTable';
import ErrorBanner from '@/components/ErrorBanner';
import PageHeader from '@/components/PageHeader';
import RecordCard from '@/components/RecordCard';
import EmptyState from '@/components/ui/EmptyState';
import Key from '@/components/ui/Key';
import type { Session, CourseDetail as Detail, CursorPage } from '@/lib/api/types';
import DetailLayout from '@/components/DetailLayout';
import Breadcrumb from '@/components/Breadcrumb';
import type { Enrollment } from '@/lib/api/types';

import { remember } from '@/lib/recent';

/**
 * One course, plus its roster for the roles responsible for enrollments.
 *
 * The roster is not a field on `GET /courses/{code}`: a Student browsing a course they are taking
 * would otherwise receive the names and email addresses of everyone else taking it. It is its own
 * read (`GET /enrollments?courseCode=`), open to the Registrar and Course Administrator only.
 */

export default function View({
  session,
  result,
  recordKey,
  children,
}: {
  session: Session;
  result: Result<Detail>;
  recordKey: string;
  children?: React.ReactNode;
}) {
  const code = recordKey;
  const { data } = result;
  const error = restore(result.error);
  useEffect(() => {
    if (!data) return;
    remember(session.username, {
      kind: 'course',
      code: data.courseCode,
      label: data.name,
      href: `/courses/${encodeURIComponent(data.courseCode)}`,
    });
  }, [data, session.username]);
  return (
    <Box>
      <Breadcrumb
        parent={{ href: '/courses', label: 'Courses' }}
        current={data ? data.name : code}
      />
      <PageHeader
        title={data ? data.name : code}
        description={data ? `${data.credits} credits` : undefined}
      />

      <ErrorBanner error={error} />

      {data ? (
        <DetailLayout
          record={
            <RecordCard
              title="Course"
              fields={[
                { label: 'Course code', value: <Key>{data.courseCode}</Key> },
                { label: 'Name', value: data.name },
                { label: 'Credits', value: data.credits },
                { label: 'Students enrolled', value: data.enrolledCount },
                { label: 'Description', value: data.description || '—' },
                { label: 'Created', value: <LocalDate value={data.createdAt} /> },
              ]}
            />
          }
        >
          {children}
        </DetailLayout>
      ) : null}
    </Box>
  );
}

/** Every student enrolled in this course; each row opens that student's profile. */
export function Roster({ result }: { result: Result<CursorPage<Enrollment>> }) {
  const router = useRouter();
  const resource = useRouteCursor(result);
  return (
    <Box>
      <Heading size="md" mb="4" fontWeight="semibold">
        Enrolled students
      </Heading>
      <ErrorBanner error={resource.error} />
      <DataTable<Enrollment>
        columns={[
          {
            key: 'studentCode',
            header: 'Code',
            width: '9rem',
            cell: (row) => <Key>{row.student.studentCode}</Key>,
          },
          {
            key: 'name',
            header: 'Student',
            cell: (row) => `${row.student.firstName} ${row.student.lastName}`,
          },
          { key: 'email', header: 'Email', cell: (row) => row.student.email },
          {
            key: 'enrolledAt',
            header: 'Enrolled',
            width: '11rem',
            cell: (row) => <LocalDate value={row.enrolledAt} dateOnly />,
          },
        ]}
        rows={resource.data?.content ?? []}
        keyOf={(row) => row.student.studentCode}
        loading={resource.loading}
        empty={
          <EmptyState
            icon={Users}
            title="No students enrolled"
            description="Nobody is taking this course yet. Enrollments are made from the Enrollments tab."
          />
        }
        onRowClick={(row) =>
          router.push(`/students/${encodeURIComponent(row.student.studentCode)}`)
        }
      />
      <CursorPagination
        data={resource.data}
        canGoPrev={resource.canGoPrev}
        canGoNext={resource.canGoNext}
        onPrev={resource.goPrev}
        onNext={resource.goNext}
      />
    </Box>
  );
}

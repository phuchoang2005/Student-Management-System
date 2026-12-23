'use client';
import LocalDate from '@/components/LocalDate';
import { restore, type Result } from '@/lib/api/errors';
import * as enrollments from '@/lib/actions/enrollments';

import { Alert, Box, Checkbox, HStack, Heading, Stack, Text } from '@chakra-ui/react';
import { ClipboardList, GraduationCap, Plus, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';

import ConfirmDialog from '@/components/ConfirmDialog';
import CursorPagination from '@/components/CursorPagination';
import DataTable from '@/components/DataTable';
import ErrorBanner from '@/components/ErrorBanner';
import PageHeader from '@/components/PageHeader';
import SearchInput from '@/components/SearchInput';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import SurfaceCard from '@/components/ui/SurfaceCard';
import Key from '@/components/ui/Key';
import { confirmDone } from '@/components/ui/toaster';
import RowAction from '@/components/ui/RowAction';
import StudentPicker from '@/components/StudentPicker';
import type {
  BatchEnrollmentResponse,
  BatchEnrollmentStatus,
  CourseSummary,
  Enrollment,
} from '@/lib/api/types';
import { courses } from '@/lib/api/lookup';
import type { CursorPage } from '@/lib/api/types';
import { useRoutePage, useRouteCursor } from '@/lib/hooks/useRoutePage';
import useCursorResource from '@/lib/hooks/useCursorResource';
import useAsyncAction from '@/lib/hooks/useAsyncAction';

/**
 * Two very different jobs share this route, because they are the two ways an enrollment gets looked
 * at:
 *
 *   **Registrar** works student-first — type a student code, see what that student is taking, and
 *   enroll or end from there. They never see or type a numeric id; the code is the whole handle.
 *
 *   **Course Administrator** works course-first — pick a course, see who is in it, click through to
 *   a student's profile. That is their only route into a student record: the role has no Students
 *   tab, by design.
 *
 * A Student is not here at all. Their enrolled courses are on their own Courses tab, served by
 * `/me/courses` and scoped by the session rather than by anything they type.
 */

export function RegistrarView({
  studentCode,
  result,
}: {
  studentCode: string;
  result: Result<CursorPage<Enrollment>> | null;
}) {
  const router = useRouter();
  const { navigate } = useRoutePage();
  const setStudentCode = (code: string) => navigate({ studentCode: code, cursor: undefined });
  const [enrolling, setEnrolling] = useState(false);
  const [ending, setEnding] = useState<Enrollment | null>(null);

  const resource = useRouteCursor(result);
  const endAction = useAsyncAction(enrollments.remove);

  const confirmEnd = async () => {
    if (!ending) return;
    // Checked through the return value, not `endAction.error`: that field holds the state this
    // render closed over, so on a first failure it is still `null` and the dialog would close as
    // though the enrollment had ended.
    const result = await endAction.run(studentCode, ending.course.courseCode);
    if (result !== undefined) {
      confirmDone('Enrollment ended');
      setEnding(null);
    }
  };

  return (
    <Box>
      <PageHeader
        title="Enrollments"
        description="Find a student to see and manage the courses they are taking."
        actions={
          studentCode ? (
            <Button onClick={() => setEnrolling(true)}>
              <Plus strokeWidth={1.5} />
              Enroll in a course
            </Button>
          ) : undefined
        }
      />

      <Box maxW="28rem" mb="10">
        <StudentPicker
          value={studentCode}
          onSelect={setStudentCode}
          helper="Their enrolled courses load as soon as you pick one."
          autoFocus
        />
      </Box>

      <ErrorBanner error={resource.error} />
      <ErrorBanner error={endAction.error} />

      {!studentCode ? (
        <EmptyState
          icon={ClipboardList}
          title="No student selected"
          description="Search above to pick a student. Every course they are enrolled in appears here, ready to add to or end."
        />
      ) : (
        <>
          <Heading size="md" mb="4" fontWeight="semibold">
            Courses for <Key>{studentCode}</Key>
          </Heading>
          <DataTable<Enrollment>
            columns={[
              {
                key: 'courseCode',
                header: 'Code',
                width: '9rem',
                cell: (row) => <Key>{row.course.courseCode}</Key>,
              },
              { key: 'name', header: 'Course', cell: (row) => row.course.name },
              {
                key: 'credits',
                header: 'Credits',
                width: '6rem',
                cell: (row) => row.course.credits,
              },
              {
                key: 'enrolledAt',
                header: 'Enrolled',
                width: '11rem',
                cell: (row) => <LocalDate value={row.enrolledAt} dateOnly />,
              },
              {
                key: 'actions',
                header: '',
                width: '7rem',
                align: 'end' as const,
                priority: 'actions' as const,
                cell: (row) => (
                  <RowAction
                    destructive
                    onClick={(event) => {
                      event.stopPropagation();
                      setEnding(row);
                    }}
                  >
                    End
                  </RowAction>
                ),
              },
            ]}
            rows={resource.data?.content ?? []}
            keyOf={(row) => row.course.courseCode}
            loading={resource.loading}
            empty={
              <EmptyState
                icon={GraduationCap}
                title="Not enrolled in anything"
                description={`${studentCode} is not taking any course yet. Use "Enroll in a course" above to add one.`}
              />
            }
            onRowClick={(row) =>
              router.push(`/courses/${encodeURIComponent(row.course.courseCode)}`)
            }
          />
          <CursorPagination
            data={resource.data}
            canGoPrev={resource.canGoPrev}
            canGoNext={resource.canGoNext}
            onPrev={resource.goPrev}
            onNext={resource.goNext}
          />
        </>
      )}

      <EnrollDialog
        open={enrolling}
        studentCode={studentCode}
        onClose={() => setEnrolling(false)}
      />
      <ConfirmDialog
        open={!!ending}
        title="End enrollment"
        message={
          ending
            ? `End ${studentCode}'s enrollment in ${ending.course.courseCode}? Only the enrollment is removed — the student and the course are untouched.`
            : ''
        }
        confirmLabel="End enrollment"
        pending={endAction.pending}
        onCancel={() => setEnding(null)}
        onConfirm={confirmEnd}
      />
    </Box>
  );
}

/**
 * Pick any number of courses for the student already on screen, then submit once.
 *
 * The list is the course catalogue rather than a free-text code field, because a Registrar enrolling
 * someone into a term's worth of courses should not have to remember or retype five codes — and a
 * typo here used to be indistinguishable from a course that does not exist.
 *
 * Submitting reports each course separately instead of stopping at the first problem: enrolling into
 * five courses when the student is already in one of them enrolls the other four and says so. The
 * backend commits each course independently, so what the summary reports as enrolled is durable
 * even though other rows in the same request failed.
 */
function EnrollDialog({
  open,
  studentCode,
  onClose,
}: {
  open: boolean;
  studentCode: string;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [outcome, setOutcome] = useState<BatchEnrollmentResponse | null>(null);
  const action = useAsyncAction(enrollments.createBatch);

  const catalogue = useCursorResource<CourseSummary>(
    (query, cursor) => courses.search(query || undefined, cursor),
    { enabled: open },
  );

  // Clear the selection and any previous summary each time the picker opens, so a second enrollment
  // never starts from the last one's state.
  useEffect(() => {
    if (!open) return;
    setSelected([]);
    setOutcome(null);
    action.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, studentCode]);

  const toggle = (courseCode: string) =>
    setSelected((current) =>
      current.includes(courseCode)
        ? current.filter((code) => code !== courseCode)
        : [...current, courseCode],
    );

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (selected.length === 0) return;
    const result = await action.run(studentCode, selected);
    if (!result) return;
    // Hold the card open on the summary rather than closing over it: a partial success is the one
    // outcome the Registrar has to read before moving on.
    setOutcome(result);
    setSelected([]);
  };

  if (!open) return null;

  return (
    <form onSubmit={onSubmit}>
      <SurfaceCard
        mt="8"
        title={
          <>
            Enroll <Key>{studentCode}</Key>
          </>
        }
      >
        <Stack gap="6">
          <ErrorBanner error={action.error} />
          <ErrorBanner error={catalogue.error} />

          {outcome ? <EnrollmentOutcome outcome={outcome} /> : null}

          <SearchInput
            value={catalogue.query}
            onChange={catalogue.setQuery}
            placeholder="Search courses…"
          />

          <DataTable<CourseSummary>
            columns={[
              {
                key: 'selected',
                header: '',
                width: '3rem',
                cell: (row) => (
                  <Checkbox.Root
                    checked={selected.includes(row.courseCode)}
                    onCheckedChange={() => toggle(row.courseCode)}
                    // The row's own click handler toggles too; without this the click would be
                    // handled twice and cancel itself out.
                    onClick={(event) => event.stopPropagation()}
                    aria-label={`Select ${row.courseCode}`}
                  >
                    <Checkbox.HiddenInput />
                    <Checkbox.Control />
                  </Checkbox.Root>
                ),
              },
              {
                key: 'courseCode',
                header: 'Code',
                width: '9rem',
                cell: (row) => <Key>{row.courseCode}</Key>,
              },
              { key: 'name', header: 'Course', cell: (row) => row.name },
              { key: 'credits', header: 'Credits', width: '6rem', cell: (row) => row.credits },
              {
                key: 'enrolledCount',
                header: 'Students',
                width: '7rem',
                cell: (row) => row.enrolledCount,
              },
            ]}
            rows={catalogue.data?.content ?? []}
            keyOf={(row) => row.courseCode}
            loading={catalogue.loading}
            empty={
              <EmptyState
                icon={GraduationCap}
                title={catalogue.query ? 'No courses match that search' : 'No courses yet'}
                description={
                  catalogue.query
                    ? 'Try a different course code or name.'
                    : 'Courses are created on the Courses tab; enrollments follow from there.'
                }
              />
            }
            onRowClick={(row) => toggle(row.courseCode)}
          />
          <CursorPagination
            data={catalogue.data}
            canGoPrev={catalogue.canGoPrev}
            canGoNext={catalogue.canGoNext}
            onPrev={catalogue.goPrev}
            onNext={catalogue.goNext}
          />

          <HStack gap="4" justify="flex-end" wrap="wrap">
            <Text fontSize="sm" color="fg.muted" mr="auto">
              {selected.length === 0
                ? 'Select one or more courses.'
                : `${selected.length} course${selected.length === 1 ? '' : 's'} selected` +
                  ` — ${selected.join(', ')}`}
            </Text>
            <Button tone="neutral" variant="outline" type="button" onClick={onClose}>
              Close
            </Button>
            <Button type="submit" loading={action.pending} disabled={selected.length === 0}>
              Enroll in {selected.length || 'no'} course{selected.length === 1 ? '' : 's'}
            </Button>
          </HStack>
        </Stack>
      </SurfaceCard>
    </form>
  );
}

/** What the batch did, course by course. Shown until the picker is closed or reopened. */
function EnrollmentOutcome({ outcome }: { outcome: BatchEnrollmentResponse }) {
  const failures = outcome.results.filter((result) => result.status !== 'ENROLLED');

  return (
    <Alert.Root status={failures.length === 0 ? 'success' : 'warning'}>
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>
          {outcome.enrolled} of {outcome.requested} enrolled
        </Alert.Title>
        <Alert.Description>
          {failures.length === 0 ? (
            'Every selected course was added.'
          ) : (
            <Stack gap="1" mt="1">
              {/* The enrolled ones are durable; only these need explaining. */}
              {failures.map((result) => (
                <Text key={result.courseCode} fontSize="sm">
                  <Key>{result.courseCode}</Key> — {FAILURE_LABELS[result.status]}
                </Text>
              ))}
            </Stack>
          )}
        </Alert.Description>
      </Alert.Content>
    </Alert.Root>
  );
}

const FAILURE_LABELS: Record<BatchEnrollmentStatus, string> = {
  ENROLLED: 'enrolled',
  UNKNOWN_COURSE: 'no such course',
  ALREADY_ENROLLED: 'already enrolled',
  INVALID_COURSE_CODE: 'not a valid course code',
};

// ------------------------------------------------------------------------------------------
// Course Administrator: pick a course, see its roster, click through to a student
// ------------------------------------------------------------------------------------------

export function CourseAdminView({
  catalogue,
  course,
  enrolled,
}: {
  catalogue: Result<CursorPage<CourseSummary>>;
  course: Result<CourseSummary> | null;
  enrolled: Result<CursorPage<Enrollment>> | null;
}) {
  const router = useRouter();
  const { navigate } = useRoutePage();
  const selected = course?.data;
  const setSelected = (row: CourseSummary | null) =>
    navigate({ courseCode: row?.courseCode, roster: undefined });
  const courseList = useRouteCursor(catalogue);
  const roster = useRouteCursor(enrolled, 'roster');
  return (
    <Box>
      <PageHeader
        title="Enrollments"
        description="Every current course. Select one to see who is enrolled, and a student to open their profile."
      />

      <ErrorBanner error={courseList.error ?? restore(course?.error ?? null)} />

      <SearchInput
        value={courseList.query}
        onChange={courseList.setQuery}
        placeholder="Search courses…"
      />

      <DataTable<CourseSummary>
        columns={[
          {
            key: 'courseCode',
            header: 'Code',
            width: '9rem',
            cell: (row) => <Key>{row.courseCode}</Key>,
          },
          { key: 'name', header: 'Course', cell: (row) => row.name },
          { key: 'credits', header: 'Credits', width: '6rem', cell: (row) => row.credits },
          {
            key: 'enrolledCount',
            header: 'Students',
            width: '7rem',
            cell: (row) => row.enrolledCount,
          },
        ]}
        rows={courseList.data?.content ?? []}
        keyOf={(row) => row.courseCode}
        loading={courseList.loading}
        empty={
          <EmptyState
            icon={GraduationCap}
            title={courseList.query ? 'No courses match that search' : 'No courses yet'}
            description={
              courseList.query
                ? 'Try a different course code or name.'
                : 'Courses are created on the Courses tab; enrollments follow from there.'
            }
          />
        }
        onRowClick={(row) => setSelected(row)}
      />
      <CursorPagination
        data={courseList.data}
        canGoPrev={courseList.canGoPrev}
        canGoNext={courseList.canGoNext}
        onPrev={courseList.goPrev}
        onNext={courseList.goNext}
      />

      {selected ? (
        <Box mt="8">
          <HStack justify="space-between" mb="4" gap="4">
            <Heading size="md" fontWeight="semibold">
              Enrolled in <Key>{selected.courseCode}</Key> — {selected.name}
            </Heading>
            <Button size="sm" tone="neutral" variant="outline" onClick={() => setSelected(null)}>
              Clear
            </Button>
          </HStack>
          <ErrorBanner error={roster.error} />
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
            rows={roster.data?.content ?? []}
            keyOf={(row) => row.student.studentCode}
            loading={roster.loading}
            empty={
              <EmptyState
                icon={Users}
                title="No students enrolled"
                description="Nobody is taking this course yet. The Registrar enrolls students from their side of this tab."
              />
            }
            onRowClick={(row) =>
              router.push(`/students/${encodeURIComponent(row.student.studentCode)}`)
            }
          />
          <CursorPagination
            data={roster.data}
            canGoPrev={roster.canGoPrev}
            canGoNext={roster.canGoNext}
            onPrev={roster.goPrev}
            onNext={roster.goNext}
          />
        </Box>
      ) : null}
    </Box>
  );
}

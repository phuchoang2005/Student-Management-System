'use client';
import { restore, type Result } from '@/lib/api/errors';
import * as books from '@/lib/actions/books';

import { Box, HStack, Stack, Text } from '@chakra-ui/react';
import NextLink from 'next/link';

import { useEffect, useState, type FormEvent } from 'react';

import ErrorBanner from '@/components/ErrorBanner';
import PageHeader from '@/components/PageHeader';
import RecordCard from '@/components/RecordCard';
import Button from '@/components/ui/Button';
import SurfaceCard from '@/components/ui/SurfaceCard';
import Key from '@/components/ui/Key';
import { confirmDone } from '@/components/ui/toaster';
import type { Session, BookDetail as Detail } from '@/lib/api/types';
import StudentPicker from '@/components/StudentPicker';
import StatusDot from '@/components/ui/StatusDot';
import DetailLayout from '@/components/DetailLayout';
import Breadcrumb from '@/components/Breadcrumb';
import { can } from '@/lib/auth/permissions';
import useAsyncAction from '@/lib/hooks/useAsyncAction';
import { remember } from '@/lib/recent';

/** One book, plus the Librarian's assign/unassign controls. */

export default function View({
  session,
  result,
  recordKey,
}: {
  session: Session;
  result: Result<Detail>;
  recordKey: string;
}) {
  const isbn = recordKey;
  const { data } = result;
  const error = restore(result.error);
  const mayWrite = can(session.role, 'books:write');
  useEffect(() => {
    if (!data) return;
    remember(session.username, {
      kind: 'book',
      code: data.isbn,
      label: data.title,
      href: `/books/${encodeURIComponent(data.isbn)}`,
    });
  }, [data, session.username]);
  return (
    <Box>
      <Breadcrumb parent={{ href: '/books', label: 'Books' }} current={data ? data.title : isbn} />
      <PageHeader title={data ? data.title : isbn} description={data ? data.author : undefined} />

      <ErrorBanner error={error} />

      {data ? (
        <DetailLayout
          record={
            <RecordCard
              title="Book"
              fields={[
                { label: 'ISBN', value: <Key>{data.isbn}</Key> },
                { label: 'Title', value: data.title },
                { label: 'Author', value: data.author },
                { label: 'Published', value: data.publishedDate ?? '—' },
                {
                  label: 'Held by',
                  value: data.owner ? (
                    // A Student reading their own book has no Students tab to land on, so only the
                    // roles that can open a profile get a link.
                    can(session.role, 'students:read') && session.role !== 'STUDENT' ? (
                      <NextLink href={`/students/${encodeURIComponent(data.owner.studentCode)}`}>
                        <Text as="span" textDecoration="underline">
                          {data.owner.firstName} {data.owner.lastName} ({data.owner.studentCode})
                        </Text>
                      </NextLink>
                    ) : (
                      `${data.owner.firstName} ${data.owner.lastName} (${data.owner.studentCode})`
                    )
                  ) : (
                    'On shelf'
                  ),
                },
              ]}
            />
          }
        >
          {mayWrite ? (
            <OwnershipControls isbn={data.isbn} currentOwner={data.ownerStudentCode} />
          ) : null}
        </DetailLayout>
      ) : null}
    </Box>
  );
}

/**
 * Assign / release, both keyed on student code.
 *
 * Release is idempotent server-side — releasing an already-shelved book is a 200 with a null owner,
 * not an error — so the button stays enabled and its result is simply the current state.
 */
function OwnershipControls({ isbn, currentOwner }: { isbn: string; currentOwner: string | null }) {
  const [studentCode, setStudentCode] = useState('');
  const assign = useAsyncAction(books.assignOwner);
  const release = useAsyncAction(books.clearOwner);

  const onAssign = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = await assign.run(isbn, studentCode);
    if (result) {
      confirmDone('Book assigned');
      setStudentCode('');
    }
  };

  const onRelease = async () => {
    const result = await release.run(isbn);
    if (result) {
      confirmDone('Book released');
    }
  };

  return (
    <SurfaceCard title="Ownership">
      <Stack gap="6">
        <ErrorBanner error={assign.error} />
        <ErrorBanner error={release.error} />

        <form onSubmit={onAssign}>
          <HStack gap="4" align="flex-start">
            <Box flex="1">
              <StudentPicker
                label={currentOwner ? 'Reassign to' : 'Assign to'}
                value={studentCode}
                onSelect={setStudentCode}
                error={assign.error?.fieldError('studentCode')}
              />
            </Box>
            <Button type="submit" loading={assign.pending} mt="6" disabled={!studentCode}>
              {currentOwner ? 'Reassign' : 'Assign'}
            </Button>
          </HStack>
        </form>

        <HStack justify="space-between" gap="4">
          <StatusDot active={!!currentOwner}>
            {currentOwner ? (
              <>
                Held by <Key>{currentOwner}</Key>
              </>
            ) : (
              'On the shelf'
            )}
          </StatusDot>
          <Button
            tone="neutral"
            variant="outline"
            loading={release.pending}
            disabled={!currentOwner}
            onClick={onRelease}
          >
            Release
          </Button>
        </HStack>
      </Stack>
    </SurfaceCard>
  );
}

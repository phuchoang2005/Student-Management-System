'use client';
import type { Page } from '@/lib/api/types';
import { useRoutePage } from '@/lib/hooks/useRoutePage';
import { restore, type Result } from '@/lib/api/errors';
import * as staffAccounts from '@/lib/actions/staff-accounts';

import { Alert, Badge, Box, Code, HStack, Stack, Text } from '@chakra-ui/react';
import { ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import DataTable from '@/components/DataTable';
import ErrorBanner from '@/components/ErrorBanner';
import Reveal from '@/components/motion/Reveal';
import FormField, { SelectField } from '@/components/FormField';
import PageHeader from '@/components/PageHeader';
import Pagination from '@/components/Pagination';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import RoleBadge from '@/components/ui/RoleBadge';
import SurfaceCard from '@/components/ui/SurfaceCard';
import { confirmDone } from '@/components/ui/toaster';
import RowAction from '@/components/ui/RowAction';
import type { Role, StaffAccountCreated, StaffAccountSummary } from '@/lib/api/types';
import { ROLE_LABELS } from '@/lib/auth/permissions';
import useAsyncAction from '@/lib/hooks/useAsyncAction';

const STAFF_ROLES: Role[] = ['REGISTRAR', 'LIBRARIAN', 'COURSE_ADMINISTRATOR'];

/**
 * The System Administrator's entire surface: create a staff account, and enable or disable one.
 *
 * The `id` here is the one surrogate the API still exposes, deliberately: `PATCH
 * /staff-accounts/{id}/status` addresses an `identity` record that has no business key of its own
 * — a username can be renamed, an id cannot — so it stays. It is never typed by hand; it comes from
 * the listing.
 */

export default function StaffAccounts({
  result,
  page,
}: {
  result: Result<Page<StaffAccountSummary>>;
  page: number;
}) {
  const { loading, navigate } = useRoutePage();
  const resource = {
    data: result.data,
    error: restore(result.error),
    loading,
    page,
    setPage: (page: number) => navigate({ page: String(page) }),
  };
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<Role>('REGISTRAR');
  const [created, setCreated] = useState<StaffAccountCreated | null>(null);

  const createAction = useAsyncAction(staffAccounts.create);
  const statusAction = useAsyncAction(staffAccounts.setStatus);

  const onCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = await createAction.run(username.trim(), role);
    if (result) {
      setCreated(result);
      setUsername('');
    }
  };

  const toggle = async (account: StaffAccountSummary) => {
    const result = await statusAction.run(account.id, !account.enabled);
    if (result !== undefined) {
      // The row's button reads Enable / Disable, so the confirmation is its past tense.
      confirmDone(account.enabled ? 'Account disabled' : 'Account enabled');
    }
  };

  return (
    <Box>
      <PageHeader
        title="Staff accounts"
        description="Create Registrar, Librarian, and Course Administrator logins, and deactivate them when they leave."
      />

      <ErrorBanner error={resource.error} />
      <ErrorBanner error={statusAction.error} />

      <form onSubmit={onCreate}>
        <SurfaceCard title="New staff account" mb="8">
          <Stack gap="6">
            <ErrorBanner error={createAction.error} />
            <HStack gap="4" align="flex-end" wrap="wrap">
              <Box flex="1" minW="14rem">
                <FormField
                  label="Username"
                  name="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. j.smith"
                  error={createAction.error?.fieldError('username')}
                  required
                />
              </Box>
              <Box minW="12rem">
                <SelectField
                  label="Role"
                  name="role"
                  value={role}
                  onChange={(e) => setRole(e.currentTarget.value as Role)}
                >
                  {STAFF_ROLES.map((value) => (
                    <option key={value} value={value}>
                      {ROLE_LABELS[value]}
                    </option>
                  ))}
                </SelectField>
              </Box>
              <Button type="submit" loading={createAction.pending}>
                Create
              </Button>
            </HStack>
          </Stack>
        </SurfaceCard>
      </form>

      <Reveal show={!!created}>
        <Alert.Root status="success" mb="6">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Account created — password shown once</Alert.Title>
            <Alert.Description>
              <Text>
                Username: <Code>{created?.username}</Code>
              </Text>
              <Text>
                Initial password: <Code>{created?.initialPassword}</Code>
              </Text>
              <Text mt="2" fontSize="sm">
                Unlike a student&rsquo;s, a staff initial password has no lookup path afterwards.
                Pass it on now.
              </Text>
            </Alert.Description>
          </Alert.Content>
        </Alert.Root>
      </Reveal>

      <DataTable<StaffAccountSummary>
        columns={[
          { key: 'username', header: 'Username', width: '18rem', cell: (row) => row.username },
          {
            key: 'role',
            header: 'Role',
            width: '11rem',
            cell: (row) => <RoleBadge role={row.role} />,
          },
          {
            key: 'enabled',
            header: 'Status',
            width: '8rem',
            cell: (row) => (
              <Badge colorPalette="gray" variant={row.enabled ? 'solid' : 'outline'}>
                {row.enabled ? 'Active' : 'Disabled'}
              </Badge>
            ),
          },
          {
            key: 'actions',
            header: '',
            width: '9rem',
            align: 'end' as const,
            priority: 'actions' as const,
            cell: (row) => (
              <RowAction destructive={row.enabled} onClick={() => toggle(row)}>
                {row.enabled ? 'Deactivate' : 'Reactivate'}
              </RowAction>
            ),
          },
        ]}
        pack
        rows={resource.data?.content ?? []}
        keyOf={(row) => String(row.id)}
        loading={resource.loading}
        empty={
          <EmptyState
            icon={ShieldCheck}
            title="No staff accounts yet"
            description="Create a Registrar, Librarian, or Course Administrator login above to give someone access to the system."
          />
        }
      />

      <Pagination data={resource.data} page={resource.page} onPageChange={resource.setPage} />
    </Box>
  );
}

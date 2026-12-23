import { Box, Stack, Text } from '@chakra-ui/react';
import { KeyRound } from 'lucide-react';
import NextLink from 'next/link';

import PageHeader from '@/components/PageHeader';
import RecordCard from '@/components/RecordCard';
import Button from '@/components/ui/Button';
import RoleBadge from '@/components/ui/RoleBadge';
import { requireSession } from '@/lib/auth/session';
import SignOut from './SignOut';
import { CHANGE_PASSWORD_HREF, ROLE_LABELS } from '@/lib/auth/permissions';

export default async function AccountPage() {
  const session = await requireSession();
  return (
    <Box maxW="42rem">
      <PageHeader title="Account" description="The account you are signed in with." />

      <RecordCard
        fields={[
          { label: 'Signed in as', value: session.username },
          { label: 'Role', value: <RoleBadge role={session.role} /> },
          { label: 'What this role reaches', value: ROLE_LABELS[session.role] },
        ]}
      />

      <Stack direction={{ base: 'column', sm: 'row' }} gap="3" mt="8" align="stretch">
        <Button asChild tone="neutral" variant="outline">
          <NextLink href={CHANGE_PASSWORD_HREF}>
            <KeyRound strokeWidth={1.5} />
            Change password
          </NextLink>
        </Button>
        <SignOut username={session.username} />
      </Stack>

      <Text textStyle="meta" color="fg.muted" mt="6" maxW="60ch">
        Signing out ends this session everywhere it is in use. A System Administrator can also end
        it for you, which is not the same as disabling the account.
      </Text>
    </Box>
  );
}

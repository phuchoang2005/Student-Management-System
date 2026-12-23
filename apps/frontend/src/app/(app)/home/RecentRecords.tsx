'use client';
import { Box, Grid, HStack, Heading, Separator, Text } from '@chakra-ui/react';
import NextLink from 'next/link';
import Key from '@/components/ui/Key';
import { useRecentRecords } from '@/lib/recent';

const KIND_LABEL: Record<string, string> = {
  student: 'Student',
  course: 'Course',
  book: 'Book',
};

export default function RecentRecords({ username }: { username: string }) {
  const recent = useRecentRecords(username);
  if (!recent.length) return null;
  return (
    <Box mt="16">
      <Heading size="md" mb="1">
        Where you were
      </Heading>
      <Text textStyle="body" color="fg.muted" mb="6">
        Records you opened this session. Cleared when you sign out.
      </Text>
      <Separator />
      <Grid templateColumns={{ base: '1fr', md: 'repeat(2, minmax(0, 1fr))' }} gap="0">
        {recent.map((record) => (
          <HStack
            asChild
            key={record.href}
            gap="4"
            py="4"
            px={{ base: '0', md: '3' }}
            borderBottomWidth="1px"
            borderColor="border.muted"
            _hover={{ bg: 'bg.muted' }}
            transitionProperty="background-color"
            transitionDuration="fast"
            transitionTimingFunction="zen"
          >
            <NextLink href={record.href}>
              <Box minW="0" flex="1">
                {/* The kind sits beside the key rather than pinned to the far edge: in a
                        two-column grid that put a one-word label half a screen from the record it
                        describes, which is the same mistake the course table's figures used to
                        make. */}
                <HStack gap="3" minW="0">
                  <Key>{record.code}</Key>
                  <Text textStyle="meta" color="fg.subtle">
                    {KIND_LABEL[record.kind]}
                  </Text>
                </HStack>
                <Text textStyle="body" color="fg.muted" truncate>
                  {record.label}
                </Text>
              </Box>
            </NextLink>
          </HStack>
        ))}
      </Grid>
    </Box>
  );
}

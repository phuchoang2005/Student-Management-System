import { requireSession } from '@/lib/auth/session';
import RecentRecords from './RecentRecords';

import { Box, HStack, Icon, Stack, Text } from '@chakra-ui/react';
import { ArrowRight } from 'lucide-react';
import NextLink from 'next/link';

import PageHeader from '@/components/PageHeader';
import type { Role } from '@/lib/api/types';
import { ROLE_LABELS, navItemsFor } from '@/lib/auth/permissions';

/**
 * What each role is responsible for, in its own words. Mirrors the login board's `ROLE_WORK`, which
 * is what someone read a moment ago while choosing this vantage point.
 */
const ROLE_WORK: Record<Role, string> = {
  REGISTRAR: 'You register students and decide which courses they take.',
  LIBRARIAN: 'You keep the catalogue and track who is holding which book.',
  COURSE_ADMINISTRATOR: 'You own the course catalogue and read its rosters.',
  STUDENT: 'You can see your own record, your own courses, and your own books.',
  SYSTEM_ADMINISTRATOR:
    'You provision staff accounts and end sessions. This role reaches no student, book, or course record.',
};

/**
 * One line per section, saying what is actually there.
 *
 * Keyed by role as well as path, because the same route is a different screen depending on who
 * opens it: `/students` is a searchable roll for a Registrar and is the Student's own record
 * rendered directly, with no list and no search box at all.
 */
const SECTION_WORK: Record<string, string> = {
  'REGISTRAR:/students': 'Search the roll, register someone new, or correct a record.',
  'LIBRARIAN:/students': 'Look up a student to see what they are holding.',
  'STUDENT:/students': 'Your own record, as the registrar holds it.',
  'REGISTRAR:/courses': 'Browse the catalogue and open a course.',
  'COURSE_ADMINISTRATOR:/courses': 'Create and maintain courses, and read their rosters.',
  'STUDENT:/courses': 'The courses you are enrolled in.',
  'LIBRARIAN:/books': 'Add books, assign them to a student, or take them back.',
  'STUDENT:/books': 'The books you are holding.',
  'REGISTRAR:/enrollments': 'Find a student, then add or end their courses.',
  'COURSE_ADMINISTRATOR:/enrollments': 'Pick a course to read who is in it.',
  'SYSTEM_ADMINISTRATOR:/staff-accounts': 'Create staff logins, and disable ones no longer in use.',
  'SYSTEM_ADMINISTRATOR:/sessions': 'See who is signed in right now, and end a session.',
};

export default async function HomePage() {
  const session = await requireSession();
  const sections = navItemsFor(session.role).filter((item) => item.href !== '/home');

  return (
    <Box>
      <PageHeader title={ROLE_LABELS[session.role]} description={ROLE_WORK[session.role]} />

      <Stack gap="0" as="ul" listStyleType="none" borderTopWidth="1px" borderColor="border">
        {sections.map((section) => (
          <Box
            as="li"
            key={section.href}
            borderBottomWidth="1px"
            borderColor="border.muted"
            _hover={{ bg: 'bg.muted' }}
            transitionProperty="background-color"
            transitionDuration="fast"
            transitionTimingFunction="zen"
          >
            <HStack asChild gap="4" px={{ base: '0', md: '3' }} py="5" align="center">
              <NextLink href={section.href}>
                <Icon asChild boxSize="5" strokeWidth={1.5} color="fg.muted" aria-hidden>
                  <section.icon />
                </Icon>
                <Box flex="1" minW="0">
                  <Text textStyle="title" fontSize="1.0625rem">
                    {section.label}
                  </Text>
                  <Text textStyle="body" color="fg.muted" mt="0.5">
                    {SECTION_WORK[`${session.role}:${section.href}`] ?? ''}
                  </Text>
                </Box>
                <Icon
                  asChild
                  boxSize="4"
                  strokeWidth={1.5}
                  color="fg.subtle"
                  flexShrink={0}
                  aria-hidden
                >
                  <ArrowRight />
                </Icon>
              </NextLink>
            </HStack>
          </Box>
        ))}
      </Stack>

      <RecentRecords username={session.username} />
    </Box>
  );
}

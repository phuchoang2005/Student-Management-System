import { requireSession, load } from '@/lib/auth/session';
import { can } from '@/lib/auth/permissions';
import Forbidden from '@/components/Forbidden';
import { param, type Search } from '@/lib/api/query';
import { courses, enrollments } from '@/lib/api/endpoints';
import { RegistrarView, CourseAdminView } from './View';

export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const session = await requireSession();
  if (!can(session.role, 'enrollments:read')) return <Forbidden />;
  const query = await searchParams;
  const cursor = param(query, 'cursor');
  if (can(session.role, 'enrollments:write')) {
    const studentCode = param(query, 'studentCode') ?? '';
    const result = studentCode ? await load(enrollments.byStudent(studentCode, cursor)) : null;
    return <RegistrarView studentCode={studentCode} result={result} />;
  }
  const code = param(query, 'courseCode');
  const [catalogue, course, enrolled] = await Promise.all([
    load(courses.search(param(query, 'query'), cursor)),
    code ? load(courses.get(code)) : null,
    code ? load(enrollments.byCourse(code, param(query, 'roster'))) : null,
  ]);
  return <CourseAdminView catalogue={catalogue} course={course} enrolled={enrolled} />;
}

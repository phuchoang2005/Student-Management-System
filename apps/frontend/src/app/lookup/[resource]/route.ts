import { type NextRequest } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { can } from '@/lib/auth/permissions';
import { students, courses, books } from '@/lib/api/endpoints';
import { failure } from '@/lib/api/errors';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ resource: string }> },
) {
  const session = await getSession();
  if (!session) return new Response(null, { status: 401 });
  const { resource } = await params;
  if (resource !== 'students' && resource !== 'courses' && resource !== 'books')
    return new Response(null, { status: 404 });
  if (session.mustChangePassword || !can(session.role, `${resource}:read`))
    return new Response(null, { status: 403 });
  const q = request.nextUrl.searchParams;
  const code = q.get('code');
  const size = Number(q.get('size') || 20);
  if (!Number.isInteger(size) || size < 1 || size > 100) return new Response(null, { status: 400 });
  const endpoint = { students, courses, books }[resource];
  try {
    const data =
      code !== null
        ? await endpoint.get(code)
        : await endpoint.search(q.get('query') || undefined, q.get('cursor') || undefined, size);
    return Response.json(data, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    const { body, status } = failure(error);
    return Response.json(body, { status: status || 502 });
  }
}

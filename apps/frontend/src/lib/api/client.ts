import 'server-only';
import { cookies } from 'next/headers';
import { ApiError, type ErrorBody } from './errors';

const origin = process.env.BACKEND_ORIGIN ?? 'http://localhost:8080';
export const SESSION_COOKIE = 'JSESSIONID';

type Params = Record<string, string | number | boolean | null | undefined>;

/** Drops null/undefined/'' so `?query=&page=0` never sends an empty query the backend would match on. */
function clean(params: Params): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') out[key] = String(value);
  }
  return out;
}

interface RequestOptions {
  body?: unknown;
  params?: Params;
}

export async function request<T>(
  method: string,
  path: string,
  { body, params }: RequestOptions = {},
): Promise<T> {
  const search = params ? new URLSearchParams(clean(params)).toString() : '';
  const url = search ? `${path}?${search}` : path;

  const jar = await cookies();
  const session = jar.get(SESSION_COOKIE);
  const login = path === '/api/v1/auth/login';
  const headers = new Headers();
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  if (session && !login && path !== '/api/v1/auth/demo-accounts') {
    headers.set('Cookie', SESSION_COOKIE + '=' + encodeURIComponent(session.value));
  }
  const res = await fetch(new URL(url, origin), {
    method,
    headers,
    cache: 'no-store',
    redirect: 'manual',
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (path === '/logout' && res.status === 302) return null as T;
  const payload = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, payload as ErrorBody | null);
  if (login) {
    const cookie = res.headers
      .getSetCookie()
      .find((value) => value.startsWith(SESSION_COOKIE + '='));
    const id = cookie?.split(';')[0].slice(SESSION_COOKIE.length + 1);
    if (!id) throw new ApiError(502, { message: 'Sign in did not establish a session.' });
    jar.set(SESSION_COOKIE, id, {
      httpOnly: true,
      path: '/',
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production' || /;\s*Secure/i.test(cookie!),
    });
  }
  return payload as T;
}
export default request;

import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { SESSION_COOKIE } from '../api/client';
import { auth } from '../api/endpoints';
import { ApiError, failure, type Result } from '../api/errors';

export async function readSession() {
  if (!(await cookies()).has(SESSION_COOKIE)) return null;
  try {
    return await auth.current();
  } catch (error) {
    if (error instanceof ApiError && [401, 403].includes(error.status)) return null;
    throw error;
  }
}
export const getSession = cache(readSession);

export async function requireSession(allowPasswordChange = false) {
  const session = await getSession();
  if (!session) redirect('/login');
  if (session.mustChangePassword && !allowPasswordChange) redirect('/change-password');
  return session;
}

export async function load<T>(request: Promise<T>): Promise<Result<T>> {
  try {
    return { data: await request, error: null };
  } catch (error) {
    if (error instanceof ApiError && [401, 403].includes(error.status) && !(await readSession()))
      redirect('/login');
    if (!(error instanceof ApiError) || error.status >= 500) throw error;
    return { error: failure(error), data: null };
  }
}

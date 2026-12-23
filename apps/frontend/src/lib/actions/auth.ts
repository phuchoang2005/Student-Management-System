'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { SESSION_COOKIE } from '../api/client';
import { auth, logoutEndpoint } from '../api/endpoints';
import { failure, type Failure } from '../api/errors';
import { landingRoute } from '../auth/permissions';
import { run, validate } from './run';

export async function login(_previous: Failure | null, form: FormData): Promise<Failure | null> {
  let session;
  try {
    const username = form.get('username');
    const password = form.get('password');
    validate(typeof username === 'string' && typeof password === 'string');
    session = await auth.login(username, password);
  } catch (error) {
    return failure(error);
  }
  redirect(session.mustChangePassword ? '/change-password' : landingRoute(session.role));
}

export async function logout() {
  try {
    await logoutEndpoint();
  } catch {
    /* Always end the browser session even if Spring is unavailable. */
  }
  (await cookies()).delete(SESSION_COOKIE);
  redirect('/login');
}

export async function changePassword(current: string, next: string, repeat: string) {
  return run('password:change', ['/change-password'], () => {
    validate([current, next, repeat].every((value) => typeof value === 'string'));
    return auth.changePassword(current, next, repeat);
  });
}

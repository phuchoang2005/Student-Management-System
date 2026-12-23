import 'server-only';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { can, type Capability } from '../auth/permissions';
import { requireSession, readSession } from '../auth/session';
import { failure, type Result, ApiError } from '../api/errors';

export async function run<T>(
  capability: Capability,
  paths: string[],
  operation: () => Promise<T>,
): Promise<Result<T>> {
  const session = await requireSession(capability === 'password:change');
  if (!can(session.role, capability))
    return { data: null, error: { status: 403, body: { message: 'Access denied.' } } };
  let data: T;
  try {
    data = await operation();
  } catch (error) {
    if (error instanceof ApiError && [401, 403].includes(error.status) && !(await readSession()))
      redirect('/login');
    return { data: null, error: failure(error) };
  }
  for (const path of paths) revalidatePath(path, 'layout');
  return { data, error: null };
}

export function validate(condition: boolean): asserts condition {
  if (!condition) throw new ApiError(400, { message: 'Invalid form data.' });
}

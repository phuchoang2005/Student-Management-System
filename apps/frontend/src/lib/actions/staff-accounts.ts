'use server';
import { staffAccounts } from '../api/endpoints';
import { ApiError } from '../api/errors';
import { run, validate } from './run';

const paths = ['/staff-accounts', '/sessions'];

export async function create(...args: Parameters<typeof staffAccounts.create>) {
  return run('staff:manage', paths, () => {
    validate(
      typeof args[0] === 'string' &&
        ['LIBRARIAN', 'REGISTRAR', 'COURSE_ADMINISTRATOR'].includes(args[1]),
    );
    return staffAccounts.create(...args);
  });
}

export async function setStatus(...args: Parameters<typeof staffAccounts.setStatus>) {
  return run('staff:manage', paths, () => {
    if (!Number.isSafeInteger(args[0]) || args[0] <= 0 || typeof args[1] !== 'boolean')
      throw new ApiError(400, { message: 'Invalid account status request.' });
    return staffAccounts.setStatus(...args);
  });
}

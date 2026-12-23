'use server';
import { enrollments } from '../api/endpoints';
import { run, validate } from './run';

const paths = ['/enrollments', '/students', '/courses'];

export async function create(...args: Parameters<typeof enrollments.create>) {
  return run('enrollments:write', paths, () => {
    validate(typeof args[0] === 'string' && typeof args[1] === 'string');
    return enrollments.create(...args);
  });
}

export async function createBatch(...args: Parameters<typeof enrollments.createBatch>) {
  return run('enrollments:write', paths, () => {
    validate(
      typeof args[0] === 'string' &&
        Array.isArray(args[1]) &&
        args[1].every((code) => typeof code === 'string'),
    );
    return enrollments.createBatch(...args);
  });
}

export async function remove(...args: Parameters<typeof enrollments.remove>) {
  return run('enrollments:write', paths, () => enrollments.remove(...args));
}

'use server';
import { students } from '../api/endpoints';
import { run, validate } from './run';

const paths = ['/students', '/books', '/courses', '/enrollments'];

export async function register(...args: Parameters<typeof students.register>) {
  return run('students:write', paths, () => {
    validate(typeof args[0]?.studentCode === 'string');
    return students.register(...args);
  });
}

export async function update(...args: Parameters<typeof students.update>) {
  return run('students:write', paths, () => {
    validate(typeof args[1]?.firstName === 'string');
    return students.update(...args);
  });
}

export async function remove(...args: Parameters<typeof students.remove>) {
  return run('students:write', paths, () => students.remove(...args));
}

export async function initialPassword(...args: Parameters<typeof students.initialPassword>) {
  return run('students:initial-password', [], () => students.initialPassword(...args));
}

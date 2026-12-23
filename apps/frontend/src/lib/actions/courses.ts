'use server';
import { courses } from '../api/endpoints';
import { run, validate } from './run';

const paths = ['/courses', '/students', '/enrollments'];

export async function create(...args: Parameters<typeof courses.create>) {
  return run('courses:write', paths, () => {
    validate(typeof args[0]?.courseCode === 'string');
    return courses.create(...args);
  });
}

export async function update(...args: Parameters<typeof courses.update>) {
  return run('courses:write', paths, () => {
    validate(typeof args[1]?.name === 'string');
    return courses.update(...args);
  });
}

export async function remove(...args: Parameters<typeof courses.remove>) {
  return run('courses:write', paths, () => courses.remove(...args));
}

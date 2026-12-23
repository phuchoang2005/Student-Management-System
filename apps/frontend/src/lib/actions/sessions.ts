'use server';
import { sessions } from '../api/endpoints';
import { run } from './run';

const paths = ['/sessions'];

export async function revoke(...args: Parameters<typeof sessions.revoke>) {
  return run('sessions:manage', paths, () => sessions.revoke(...args));
}

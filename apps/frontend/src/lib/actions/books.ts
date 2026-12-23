'use server';
import { books } from '../api/endpoints';
import { run, validate } from './run';

const paths = ['/books', '/students'];

export async function create(...args: Parameters<typeof books.create>) {
  return run('books:write', paths, () => {
    validate(typeof args[0]?.isbn === 'string');
    return books.create(...args);
  });
}

export async function remove(...args: Parameters<typeof books.remove>) {
  return run('books:write', paths, () => books.remove(...args));
}

export async function assignOwner(...args: Parameters<typeof books.assignOwner>) {
  return run('books:write', paths, () => {
    validate(typeof args[1] === 'string');
    return books.assignOwner(...args);
  });
}

export async function clearOwner(...args: Parameters<typeof books.clearOwner>) {
  return run('books:write', paths, () => books.clearOwner(...args));
}

'use client';
import { ApiError } from './errors';
import type {
  BookSummary,
  CourseSummary,
  CourseDetail,
  StudentSummary,
  StudentDetail,
  CursorPage,
} from './types';

async function lookup<T>(resource: string, params: Record<string, string>): Promise<T> {
  const response = await fetch('/lookup/' + resource + '?' + new URLSearchParams(params), {
    cache: 'no-store',
  });
  if (response.status === 401) window.location.replace('/login');
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, data);
  return data;
}
function search<T>(resource: string) {
  return (query = '', cursor = '', size = 20) =>
    lookup<CursorPage<T>>(resource, { query, cursor, size: String(size) });
}
export const students = {
  search: search<StudentSummary>('students'),
  get: (code: string) => lookup<StudentDetail>('students', { code }),
};
export const courses = {
  search: search<CourseSummary>('courses'),
  get: (code: string) => lookup<CourseDetail>('courses', { code }),
};
export const books = { search: search<BookSummary>('books') };

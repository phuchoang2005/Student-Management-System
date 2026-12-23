'use client';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { restore, type Result } from '../api/errors';
import type { CursorPage } from '../api/types';

export function useRoutePage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [loading, start] = useTransition();
  const navigate = useCallback(
    (changes: Record<string, string | undefined>, replace = false) => {
      const next = new URLSearchParams(params.toString());
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      const url = pathname + (next.size ? '?' + next : '');
      start(() =>
        replace ? router.replace(url, { scroll: false }) : router.push(url, { scroll: false }),
      );
    },
    [router, params, pathname],
  );
  return { navigate, loading, params };
}

export function useRouteCursor<T>(result: Result<CursorPage<T>> | null, key = 'cursor') {
  const { navigate, loading, params } = useRoutePage();
  const current = params.get(key) ?? '';
  const search = params.get('query') ?? '';
  const [query, setQuery] = useState(search);
  const previous = useRef(new Map<string, string>());
  // An older navigation may finish while the user is still typing a longer query.
  const submitted = useRef<string | null>(null);
  useEffect(() => {
    if (submitted.current !== search) setQuery(search);
    submitted.current = null;
  }, [search]);
  useEffect(() => {
    if (query === search) return;
    const timer = setTimeout(() => {
      submitted.current = query;
      navigate({ query, [key]: undefined }, true);
    }, 300);
    return () => clearTimeout(timer);
  }, [query, search, navigate, key]);
  const next = result?.data?.nextCursor;
  return {
    query,
    setQuery,
    data: result?.data ?? null,
    error: restore(result?.error ?? null),
    loading,
    canGoPrev: !!current,
    canGoNext: !!next,
    goNext: () => {
      if (next) {
        previous.current.set(next, current);
        navigate({ [key]: next });
      }
    },
    goPrev: () => navigate({ [key]: previous.current.get(current) }),
  };
}

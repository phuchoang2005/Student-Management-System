'use client';

import { useEffect, useState } from 'react';

const key = (username: string) => 'management.recent.' + username;
const LIMIT = 6;

export interface RecentRecord {
  /** The business key — what the record actually is. */
  code: string;
  /** Human label, e.g. a student's name or a course title. */
  label: string;
  href: string;
  kind: 'student' | 'course' | 'book';
}

function read(username: string): RecentRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.sessionStorage.getItem(key(username));
    return raw ? (JSON.parse(raw) as RecentRecord[]) : [];
  } catch {
    // A malformed or unavailable store is not worth an error path: this is a convenience.
    return [];
  }
}

/** Notifies hooks in this tab; `storage` only fires in *other* tabs, so it cannot do this job. */
const CHANGED = 'management.recent.changed';

export function remember(username: string, record: RecentRecord) {
  if (typeof window === 'undefined') return;
  const next = [record, ...read(username).filter((r) => r.href !== record.href)].slice(0, LIMIT);
  try {
    window.sessionStorage.setItem(key(username), JSON.stringify(next));
    window.dispatchEvent(new Event(CHANGED));
  } catch {
    /* Storage full or blocked — the feature simply does nothing. */
  }
}

export function clearRecent(username: string) {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(key(username));
  } catch {
    /* Storage disabled. */
  }
  window.dispatchEvent(new Event(CHANGED));
}

export function useRecentRecords(username: string): RecentRecord[] {
  const [records, setRecords] = useState<RecentRecord[]>([]);

  useEffect(() => {
    const sync = () => setRecords(read(username));
    sync();
    window.addEventListener(CHANGED, sync);
    return () => window.removeEventListener(CHANGED, sync);
  }, [username]);

  return records;
}

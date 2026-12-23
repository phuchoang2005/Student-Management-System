'use client';

import { useEffect, useState } from 'react';

// The first render is deterministic even when the server and browser use different time zones.
export default function LocalDate({
  value,
  dateOnly = false,
}: {
  value: string;
  dateOnly?: boolean;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const date = new Date(value);
  const text = mounted
    ? dateOnly
      ? date.toLocaleDateString()
      : date.toLocaleString()
    : value.slice(0, dateOnly ? 10 : 19).replace('T', ' ');
  return <time dateTime={value}>{text}</time>;
}

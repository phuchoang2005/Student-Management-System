'use client';
import Button from '@/components/ui/Button';
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div role="alert">
      <p>Unable to load this page. Check the connection and try again.</p>
      <Button onClick={reset}>Try again</Button>
    </div>
  );
}

import { Text } from '@/components/typography';

import { Button } from '@/components/button';
import { Card, text } from '@/components/screen';
import { ApiError } from '@/features/api/api-client';

/** A part of the token page that could not be loaded, and why. */
export function Unavailable({
  title,
  error,
  retry,
}: {
  title: string;
  error: Error | null;
  retry: () => void;
}) {
  const reason = error instanceof ApiError ? error.reason : undefined;
  // Nothing to try again for: the token just has no such data.
  const none = error instanceof ApiError && error.status === 404;

  return (
    <Card>
      <Text style={text.heading}>{title}</Text>
      <Text style={text.muted}>
        {reason ?? 'We could not reach Wandapay. Check your connection and try again.'}
      </Text>
      {!none && <Button title="Try again" variant="secondary" onPress={retry} />}
    </Card>
  );
}

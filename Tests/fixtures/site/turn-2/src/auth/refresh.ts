import type { Session } from './types.ts';

const inFlight = new Map<string, Promise<Session>>();

/** Exchange a refresh token for a new session. Concurrent calls share one request. */
export function refreshSession(endpoint: string, session: Session): Promise<Session> {
  const pending = inFlight.get(session.refreshToken);
  if (pending) return pending;
  const request = exchange(endpoint, session).finally(() => inFlight.delete(session.refreshToken));
  inFlight.set(session.refreshToken, request);
  return request;
}

async function exchange(endpoint: string, session: Session): Promise<Session> {
  const response = await fetch(endpoint + '/refresh', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ refreshToken: session.refreshToken }),
  });
  if (!response.ok) throw new Error('Session expired');
  return (await response.json()) as Session;
}

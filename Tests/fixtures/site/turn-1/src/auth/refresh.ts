import type { Session } from './types.ts';

/** Exchange a refresh token for a new session. */
export async function refreshSession(endpoint: string, session: Session): Promise<Session> {
  const response = await fetch(endpoint + '/refresh', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ refreshToken: session.refreshToken }),
  });
  if (!response.ok) throw new Error('Session expired');
  return (await response.json()) as Session;
}

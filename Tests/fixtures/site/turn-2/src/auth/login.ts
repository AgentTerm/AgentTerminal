import type { ApiClient } from '../api/client.ts';
import type { SessionManager } from './session.ts';
import type { Credentials, Session } from './types.ts';

export async function login(api: ApiClient, sessions: SessionManager, credentials: Credentials): Promise<Session> {
  const session = await api.post<Session>('/session', credentials);
  sessions.save(session);
  return session;
}

export async function logout(api: ApiClient, sessions: SessionManager): Promise<void> {
  try {
    await api.delete('/session');
  } finally {
    // Sign out locally even when the server cannot be reached.
    sessions.clear();
  }
}

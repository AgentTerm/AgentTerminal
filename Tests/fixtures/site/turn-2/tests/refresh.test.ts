import assert from 'node:assert/strict';
import { refreshSession } from '../src/auth/refresh.ts';
import type { Session } from '../src/auth/types.ts';

export const suite = 'auth/refresh';

const session: Session = { accessToken: 'old', refreshToken: 'r', expiresAt: 0 };
const respond = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

export const tests = {
  async 'concurrent calls share one request'() {
    let calls = 0;
    globalThis.fetch = (async () => {
      calls++;
      return respond(200, { ...session, accessToken: 'new' });
    }) as typeof fetch;
    const [first, second] = await Promise.all([
      refreshSession('/api/session', session),
      refreshSession('/api/session', session),
    ]);
    assert.equal(calls, 1);
    assert.equal(first.accessToken, 'new');
    assert.equal(first, second);
  },
  async 'a rejected refresh token fails'() {
    globalThis.fetch = (async () => respond(401, {})) as typeof fetch;
    await assert.rejects(refreshSession('/api/session', session), /Session expired/);
  },
};

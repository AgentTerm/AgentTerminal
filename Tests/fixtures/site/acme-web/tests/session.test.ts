import assert from 'node:assert/strict';
import { SessionManager } from '../src/auth/session.ts';
import type { Session, TokenStore } from '../src/auth/types.ts';

export const suite = 'auth/session';

function memoryStore(): TokenStore {
  const values = new Map<string, string>();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: key => void values.delete(key),
  };
}

const session: Session = { accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 3_600_000 };

export const tests = {
  'saves and loads a session'() {
    const store = memoryStore();
    new SessionManager(store).save(session);
    assert.deepEqual(new SessionManager(store).load(), session);
  },
  'treats a token about to expire as expired'() {
    const manager = new SessionManager(memoryStore());
    manager.save({ ...session, expiresAt: Date.now() + 10_000 });
    assert.equal(manager.isExpired(), true);
  },
  'clear removes the stored session'() {
    const store = memoryStore();
    const manager = new SessionManager(store);
    manager.save(session);
    manager.clear();
    assert.equal(new SessionManager(store).load(), null);
  },
};

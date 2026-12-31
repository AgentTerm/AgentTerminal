import type { Session, TokenStore } from './types.ts';

const KEY = 'acme.session';
const SKEW_MS = 30_000;

export class SessionManager {
  private current: Session | null = null;
  private readonly store: TokenStore;
  private readonly endpoint: string;

  constructor(store: TokenStore, endpoint = '/api/session') {
    this.store = store;
    this.endpoint = endpoint;
  }

  load(): Session | null {
    const raw = this.store.getItem(KEY);
    this.current = raw ? (JSON.parse(raw) as Session) : null;
    return this.current;
  }

  save(session: Session): void {
    this.current = session;
    this.store.setItem(KEY, JSON.stringify(session));
  }

  clear(): void {
    this.current = null;
    this.store.removeItem(KEY);
  }

  isExpired(now = Date.now()): boolean {
    return !this.current || this.current.expiresAt - SKEW_MS <= now;
  }

  /** A usable access token, refreshed first when it is about to expire. */
  async token(): Promise<string> {
    if (this.isExpired()) await this.refresh();
    return this.current!.accessToken;
  }

  private async refresh(): Promise<void> {
    if (!this.current) throw new Error('Not signed in');
    const response = await fetch(this.endpoint + '/refresh', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken: this.current.refreshToken }),
    });
    if (!response.ok) {
      this.clear();
      throw new Error('Session expired');
    }
    this.save((await response.json()) as Session);
  }
}

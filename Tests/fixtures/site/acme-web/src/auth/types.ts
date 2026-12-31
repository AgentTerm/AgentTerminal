export interface Credentials {
  email: string;
  password: string;
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  /** Milliseconds since the epoch. */
  expiresAt: number;
}

/** The part of Web Storage the session manager needs. */
export type TokenStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

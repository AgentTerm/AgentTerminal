import type { ApiClient } from './client.ts';

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'member';
}

export function listUsers(api: ApiClient): Promise<User[]> {
  return api.get<User[]>('/users');
}

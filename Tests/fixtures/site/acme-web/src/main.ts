import { ApiClient } from './api/client.ts';
import { listUsers } from './api/users.ts';
import { SessionManager } from './auth/session.ts';
import { renderUsers } from './components/users-table.ts';

const api = new ApiClient('/api');
const sessions = new SessionManager(localStorage);
sessions.load();
api.authorize(() => sessions.token());

const root = document.querySelector<HTMLElement>('#app')!;
const page = Number(new URLSearchParams(location.search).get('page') ?? 1);

listUsers(api).then(users => renderUsers(root, users, page));

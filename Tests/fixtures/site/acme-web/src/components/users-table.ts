import type { User } from '../api/users.ts';
import { paginate } from '../lib/paginate.ts';

const cell = (text: string) => Object.assign(document.createElement('td'), { textContent: text });

export function renderUsers(root: HTMLElement, users: User[], page: number): void {
  const view = paginate(users, page);
  const table = document.createElement('table');
  table.className = 'users';
  for (const user of view.items) {
    const row = table.insertRow();
    row.append(cell(user.name), cell(user.email), cell(user.role));
  }
  const footer = document.createElement('p');
  footer.className = 'pager';
  footer.textContent = 'Page ' + view.page + ' of ' + view.pages + ' · ' + view.total + ' users';
  root.replaceChildren(table, footer);
}

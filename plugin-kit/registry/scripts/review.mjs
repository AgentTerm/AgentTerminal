#!/usr/bin/env node
// Checks the entry files a pull request adds or changes and writes a Markdown report for the reviewer.
// Usage: node scripts/review.mjs <directory with the submitted entry files> <report.md>
// The entry files and the packages they point at are untrusted data. They are parsed, never run,
// and everything taken from them is written as inline code so it cannot become markup or a mention.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspect, readEntries } from './lib.mjs';

export const MARKER = '<!-- agentterm-plugin-review -->';
const RISK = {
  'terminal:read': 'sees everything printed in the terminal, which may include secrets',
  'terminal:write': 'types into a session like the user does, so it can run any command',
  'workspace:write': 'writes files inside the project directory',
  network: 'plugin code can send data to this host'
};
const code = text => '`' + (String(text).replace(/[`\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').slice(0, 500) || ' ') + '`';
const cell = text => code(String(text).replace(/\|/g, '/'));

export function describe(result) {
  const { record, manifest, summary, files } = result;
  const contributes = manifest.contributes || {};
  const lines = [
    '| | |', '| --- | --- |',
    `| Name | ${cell(manifest.name)} |`,
    `| Description | ${cell(manifest.description)} |`,
    `| Version | ${cell(manifest.version)} |`,
    `| Tier | ${cell(record.tier)} |`,
    `| Needs AgentTerm | ${cell(manifest.engines.agentterm)} |`,
    `| Package | ${record.latest.size} bytes, SHA-256 ${code(record.latest.sha256)} |`,
    `| Runs plugin code | ${summary.code ? '**yes**' : 'no'} |`, ''
  ];
  const section = (title, items) => { if (items.length) lines.push(`**${title}**`, '', ...items.map(item => `- ${item}`), ''); };
  section('Assistants', (contributes.agents || []).map(item => `${code(item.id)} ${code(item.name)}`));
  section('Language servers', (contributes.languageServers || []).map(item => `${code(item.id)} for ${item.languages.map(code).join(', ')}`));
  section('Commands the application would start (the user\'s own executables, looked up on PATH)', summary.commands.map(code));
  section('Themes', (contributes.themes || []).map(item => `${code(item.id)} ${code(item.name)}`));
  // The whole text of a snippet is shown, line breaks marked, so nothing hides past the first line.
  const body = item => '`' + (String(item.command ?? item.text).replace(/\r?\n/g, ' ⏎ ').replace(/[`\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').slice(0, 4200) || ' ') + '`';
  section('Snippets (filled in at the prompt, the user presses Return)', (contributes.snippets || []).map(item =>
    `${code(item.title)}${item.target && item.target !== 'shell' ? ` for ${code(item.target)} sessions` : ''}${item.params ? ` with ${item.params.map(param => code(param.name)).join(', ')}` : ''}: ${body(item)}`));
  section('Install instructions (opened in the browser when the command is missing)',
    [...(contributes.agents || []), ...(contributes.languageServers || [])].filter(item => item.install).map(item => `${code(item.id)}: ${code(item.install)}`));
  section('Session templates', (contributes.templates || []).map(item => `${code(item.name)}: ${item.sessions.map(session => code(session.agent)).join(' + ')}`));
  section('Plugin commands', (contributes.commands || []).map(item => `${code(item.id)} ${code(item.title)}`));
  section('Panels', (manifest.panels || []).map(item => `${code(item.id)} ${code(item.title)} from ${code(item.entry)}`));
  section('Permissions requested', summary.permissions.map(permission => {
    const risk = RISK[permission] || (permission.startsWith('network:') ? RISK.network : '');
    return risk ? `:warning: ${code(permission)}: ${risk}` : code(permission);
  }));
  if (!summary.permissions.length) lines.push('**Permissions requested**: none', '');
  if (summary.code) section('Files in the package (read the code before approving)', [...files].map(([name, data]) => `${code(name)} ${data.length} bytes`).slice(0, 200));
  return lines;
}

// entries: from readEntries. Returns { report, failed }.
export async function review({ entries, fetch, token }) {
  const lines = [MARKER, '## Plugin submission check', ''];
  let failed = 0;
  if (!entries.length) lines.push('No entry file under `plugins/` was added or changed.', '');
  for (const item of entries) {
    lines.push(`### ${code(item.id)}`, '', `File ${code('plugins/' + item.name)}`, '');
    let errors = item.errors, result = null;
    if (!errors.length) {
      try { result = await inspect(item.entry, { fetch, token }); } catch (error) { errors = [error.message]; }
    }
    if (errors.length) {
      failed += 1;
      lines.push(':x: **Does not pass.**', '', ...errors.map(error => `- ${code(error)}`), '');
    } else lines.push(':white_check_mark: **Passes the automatic checks.** A maintainer still reviews it.', '', ...describe(result));
  }
  lines.push('This report is generated from the latest release of each repository. It is rebuilt when the pull request changes.');
  let report = lines.join('\n') + '\n';
  if (report.length > 60000) report = report.slice(0, 60000) + '\n\n(The report was cut here because it is too long.)\n';
  return { report, failed };
}

async function main(argv) {
  if (argv.length !== 2) { console.error('Usage: node scripts/review.mjs <directory> <report.md>'); return 2; }
  const entries = readEntries(path.resolve(argv[0]), process.env.GITHUB_REPOSITORY_OWNER);
  const { report, failed } = await review({ entries, fetch, token: process.env.GITHUB_TOKEN });
  fs.writeFileSync(argv[1], report);
  console.log(report);
  return failed ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(status => { process.exitCode = status; }, error => { console.error(error); process.exitCode = 1; });
}

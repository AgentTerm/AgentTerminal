'use strict';
// A scripted language server for Tests/lsp.test.cjs. Modes come from the command line:
//   plain (default)  semantic tokens: one token per word of the open document; also diagnostics, hover and definition
//   nolegend         initializes without a semantic tokens provider; the rest works
//   diagonly         offers nothing but document sync, and publishes diagnostics
//   utf8             insists on UTF-8 positions, which the client did not offer
//   crash            exits right after initialize
//   huge             announces a message larger than the client accepts
//   helper           also starts a long-lived child process and prints its pid to the log
//   asks             sends workspace/configuration, an unknown request and a refresh to the client
// Diagnostics: one per word starting with ERR, WARN, INFO or HINT, sent after every open and change.
//   A text containing OLDVER gets them stamped with the previous version, NOVER with none, ODDURI
//   with the document's URI spelled differently. Positions are JavaScript string offsets, i.e. UTF-16.
// Hover and definition answer by the word under the position: h_markup, h_plain, h_string, h_list,
//   h_code, h_none, h_slow (never answers); d_loc, d_list, d_link, d_out, d_jar, d_alias, d_none,
//   d_empty. Any other word is echoed back by hover with its line and column.
// Every message received is appended as one JSON line to the file named by LSP_LOG.
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const mode = process.argv[2] || 'plain', log = process.env.LSP_LOG;
const note = entry => { if (log) fs.appendFileSync(log, JSON.stringify(entry) + '\n'); };
const send = message => { const body = Buffer.from(JSON.stringify({ jsonrpc: '2.0', ...message })); process.stdout.write('Content-Length: ' + body.length + '\r\n\r\n'); process.stdout.write(body); };
const docs = new Map();
let buffer = Buffer.alloc(0), asked = 100, rootUri = '';
const versions = new Map();
const range = (line, from, to) => ({ start: { line, character: from }, end: { line, character: to } });
function diagnose(uri) {
  const text = docs.get(uri), diagnostics = [];
  text.split('\n').forEach((row, line) => {
    for (const match of row.matchAll(/\b(ERR|WARN|INFO|HINT)\w*/g)) diagnostics.push({ range: range(line, match.index, match.index + match[0].length),
      severity: ['ERR', 'WARN', 'INFO', 'HINT'].indexOf(match[1]) + 1, message: 'bad word ' + match[0], source: 'fake', code: match[1] === 'ERR' ? 'E1' : 7,
      tags: match[1] === 'HINT' ? [1, 99] : undefined, relatedInformation: [{ location: { uri: 'file:///etc/passwd', range: range(0, 0, 0) }, message: 'see' }] });
  });
  const version = versions.get(uri);
  send({ method: 'textDocument/publishDiagnostics', params: { uri: text.includes('ODDURI') ? uri.replace(/%[0-9A-F]{2}/g, hex => hex.toLowerCase()) : uri,
    ...(text.includes('NOVER') ? {} : { version: text.includes('OLDVER') ? version - 1 : version }), diagnostics } });
}
function word(params) {
  const row = (docs.get(params.textDocument.uri) || '').split('\n')[params.position.line] || '';
  for (const match of row.matchAll(/[A-Za-z_]\w*/g))
    if (match.index <= params.position.character && params.position.character <= match.index + match[0].length)
      return { text: match[0], range: range(params.position.line, match.index, match.index + match[0].length) };
  return null;
}
note({ started: process.pid, cwd: process.cwd(), mode });
if (mode === 'helper') { const child = spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)'], { stdio: 'ignore' }); note({ helper: child.pid }); }
function tokens(text) {
  const data = []; let line = 0, column = 0;
  text.split('\n').forEach((row, index) => {
    for (const match of row.matchAll(/[A-Za-z_]\w*/g)) {
      const type = /^[A-Z]/.test(match[0]) ? 1 : match[0].startsWith('p_') ? 2 : 0;
      data.push(index - line, index === line ? match.index - column : match.index, match[0].length, type, match[0].endsWith('_ro') ? 1 : 0);
      line = index; column = match.index;
    }
  });
  return data;
}
function handle(message) {
  note(message);
  const { id, method, params } = message;
  switch (method) {
    case 'initialize':
      rootUri = params.rootUri;
      send({ id, result: { capabilities: { textDocumentSync: 2,
        ...(mode === 'utf8' ? { positionEncoding: 'utf-8' } : {}),
        ...(mode === 'diagonly' ? {} : { hoverProvider: true, definitionProvider: { workDoneProgress: false } }),
        ...(mode === 'nolegend' || mode === 'diagonly' ? {} : { semanticTokensProvider: { full: true, legend: { tokenTypes: ['variable', 'class', 'parameter', 'weird'], tokenModifiers: ['readonly'] } } }) } } });
      if (mode === 'crash') process.stdout.write('', () => process.exit(3));
      if (mode === 'huge') process.stdout.write('Content-Length: 999999999\r\n\r\n');
      return;
    case 'initialized':
      if (mode === 'asks') {
        send({ id: asked++, method: 'workspace/configuration', params: { items: [{ section: 'a' }, { section: 'b' }] } });
        send({ id: asked++, method: 'workspace/applyEdit', params: { edit: {} } });
        send({ id: asked++, method: 'workspace/semanticTokens/refresh' });
        send({ method: 'window/logMessage', params: { type: 3, message: 'hello' } });
      }
      return;
    case 'textDocument/didOpen': case 'textDocument/didChange':
      docs.set(params.textDocument.uri, method.endsWith('Open') ? params.textDocument.text : params.contentChanges.at(-1).text);
      versions.set(params.textDocument.uri, params.textDocument.version);
      return diagnose(params.textDocument.uri);
    case 'textDocument/didClose': docs.delete(params.textDocument.uri); return;
    case 'textDocument/hover': {
      const at = word(params);
      switch (at?.text) {
        case undefined: case 'h_none': return send({ id, result: null });
        case 'h_slow': return;
        case 'h_markup': return send({ id, result: { contents: { kind: 'markdown', value: '**bold** <img src=x onerror=alert(1)> [run](command:evil)' }, range: at.range } });
        case 'h_plain': return send({ id, result: { contents: { kind: 'plaintext', value: 'a < b\n*not bold*' } } });
        case 'h_string': return send({ id, result: { contents: 'just a *string*' } });
        case 'h_code': return send({ id, result: { contents: { language: 'c', value: 'int x;' } } });
        case 'h_list': return send({ id, result: { contents: ['first', { language: 'c"><script>', value: 'int y;' }, '', 42], range: { start: { line: -1 } } } });
        // Sizes around what the application takes as Markdown (6000) and takes at all (20000).
        case 'h_fits': return send({ id, result: { contents: { kind: 'markdown', value: '*'.repeat(6000) } } });
        case 'h_over': return send({ id, result: { contents: '*'.repeat(6001) } });
        case 'h_huge': return send({ id, result: { contents: { kind: 'markdown', value: '[a](b)'.repeat(10000) } } });
        case 'h_many': return send({ id, result: { contents: ['a'.repeat(4000), 'b'.repeat(2000), '**c**', { language: 'c', value: 'd'.repeat(3000) }, 'e',
          { kind: 'plaintext', value: 'f'.repeat(20000) }, 'g'] } });
        default: return send({ id, result: { contents: { kind: 'markdown', value: at.text + '@' + at.range.start.line + ':' + at.range.start.character }, range: at.range } });
      }
    }
    case 'textDocument/definition': {
      const at = word(params), own = params.textDocument.uri, other = rootUri + '/lib/other%20file.fake';
      switch (at?.text) {
        case 'd_loc': return send({ id, result: { uri: own, range: range(0, 2, 6) } });
        case 'd_list': return send({ id, result: [{ uri: other, range: range(4, 1, 3) }, { uri: own, range: range(1, 0, 0) }] });
        case 'd_link': return send({ id, result: [{ originSelectionRange: at.range, targetUri: other, targetRange: range(2, 0, 9), targetSelectionRange: range(2, 3, 8) }] });
        case 'd_out': return send({ id, result: [{ uri: new URL('../outside/std.h', rootUri + '/').href, range: range(9, 0, 0) }, { uri: own, range: range(3, 1, 1) }] });
        case 'd_jar': return send({ id, result: { uri: 'jar:file:///lib/x.jar!/A.class', range: range(0, 0, 0) } });
        case 'd_alias': return send({ id, result: { uri: rootUri + '/alias.fake', range: range(0, 0, 0) } });
        case 'd_empty': return send({ id, result: [] });
        default: return send({ id, result: null });
      }
    }
    case 'textDocument/semanticTokens/full': {
      const text = docs.get(params.textDocument.uri);
      if (text === undefined) return send({ id, error: { code: -32602, message: 'document is not open' } });
      if (text.includes('SLOW')) return; // Never answers: the client must time out.
      return send({ id, result: { data: tokens(text) } });
    }
    case 'shutdown': return send({ id, result: null });
    case 'exit': return process.exit(0);
    default: if (id !== undefined && method) send({ id, error: { code: -32601, message: 'unknown' } });
  }
}
process.stdin.on('data', bytes => {
  buffer = Buffer.concat([buffer, bytes]);
  for (;;) {
    const head = buffer.indexOf('\r\n\r\n');
    if (head < 0) return;
    const size = Number(/Content-Length: (\d+)/.exec(buffer.subarray(0, head).toString())[1]);
    if (buffer.length < head + 4 + size) return;
    const body = buffer.subarray(head + 4, head + 4 + size).toString();
    buffer = buffer.subarray(head + 4 + size);
    handle(JSON.parse(body));
  }
});
process.stdin.on('end', () => process.exit(0));

'use strict';
// A scripted language server for Tests/lsp.test.cjs. Modes come from the command line:
//   plain (default)  semantic tokens: one token per word of the open document
//   nolegend         initializes without a semantic tokens provider
//   crash            exits right after initialize
//   huge             announces a message larger than the client accepts
//   helper           also starts a long-lived child process and prints its pid to the log
//   asks             sends workspace/configuration, an unknown request and a refresh to the client
// Every message received is appended as one JSON line to the file named by LSP_LOG.
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const mode = process.argv[2] || 'plain', log = process.env.LSP_LOG;
const note = entry => { if (log) fs.appendFileSync(log, JSON.stringify(entry) + '\n'); };
const send = message => { const body = Buffer.from(JSON.stringify({ jsonrpc: '2.0', ...message })); process.stdout.write('Content-Length: ' + body.length + '\r\n\r\n'); process.stdout.write(body); };
const docs = new Map();
let buffer = Buffer.alloc(0), asked = 100;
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
      send({ id, result: { capabilities: { textDocumentSync: 2,
        ...(mode === 'nolegend' ? {} : { semanticTokensProvider: { full: true, legend: { tokenTypes: ['variable', 'class', 'parameter', 'weird'], tokenModifiers: ['readonly'] } } }) } } });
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
    case 'textDocument/didOpen': docs.set(params.textDocument.uri, params.textDocument.text); return;
    case 'textDocument/didChange': docs.set(params.textDocument.uri, params.contentChanges.at(-1).text); return;
    case 'textDocument/didClose': docs.delete(params.textDocument.uri); return;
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

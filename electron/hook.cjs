'use strict';
// Runs as an assistant lifecycle hook: `hook.cjs <event>` with the hook JSON on
// stdin. It reports one event to the AgentTerm worker that owns this PTY and
// must never influence the assistant: no output, exit code 0, short deadline.
// Hook input is untrusted. Only three short enum-like fields are forwarded;
// prompts, commands and tool input never leave this process.
const quit = ()=>process.exit(0);
process.on('uncaughtException',quit);
process.on('unhandledRejection',quit);
setTimeout(quit,1500);
const endpoint = process.env.AGENTTERM_STATUS_SOCKET, key = process.env.AGENTTERM_STATUS_KEY;
const event = process.argv[2];
if (!endpoint || !key || !/^[a-z]{1,16}$/.test(event || '')) quit();

const word = value=>typeof value==='string' && /^[\w.:-]{1,64}$/.test(value) ? value : '';
let text = '', over = false, sent = false;
function report() {
  if (sent) return;
  sent = true;
  let input = {};
  if (!over) try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed==='object' && !Array.isArray(parsed)) input = parsed;
  } catch {}
  const packet = {op:'event',key,event,type:word(input.notification_type),tool:word(input.tool_name),source:word(input.source)};
  const socket = require('node:net').createConnection(endpoint,()=>socket.end(JSON.stringify(packet)+'\n'));
  socket.on('error',quit);
  socket.on('close',quit);
}
process.stdin.setEncoding('utf8');
process.stdin.on('error',report);
process.stdin.on('end',report);
process.stdin.on('data',chunk=>{
  if (over) return;
  text += chunk;
  if (text.length > 262144) { over = true; text = ''; }
});
setTimeout(report,400);

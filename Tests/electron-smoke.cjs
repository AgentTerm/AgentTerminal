// Run in an isolated profile using "npm run test:electron". Nothing from the
// regular user workspace or any real agent account is loaded.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

async function waitFor(check, label) {
  for (let n=0;n<150;n++) {
    if (await check()) return;
    await delay(60);
  }
  throw Error('Timed out: '+label);
}

async function run(win,store,sessions) {
  const web=win.webContents;
  const project=store.authorize(store.home);
  process.env.ZDOTDIR=project;
  process.env.HISTFILE=process.platform==='win32' ? 'NUL' : '/dev/null';
  const id=randomUUID();
  fs.writeFileSync(path.join(project,'smoke.txt'),'中文');
  await waitFor(()=>web.executeJavaScript("Boolean(window.mountTerminal && document.querySelector('#nav button'))"),'renderer startup');
  assert.equal(await web.executeJavaScript("typeof window.require"),'undefined');
  assert.equal(await web.executeJavaScript("typeof window.process"),'undefined');
  const data=await web.executeJavaScript("window.desktop.invoke('read',"+JSON.stringify({project,path:'smoke.txt'})+")");
  assert.equal(data.text,'中文');
  await assert.rejects(web.executeJavaScript("window.desktop.invoke('authorize',{})"));
  console.log('PASS renderer, preload isolation, UTF-8 file IPC');
  let token=randomUUID(), ready=false, output='', error;
  const receive=(incoming,event)=>{
    if (incoming!==token) return;
    if (event.error) error=event.error;
    if (event.ready) ready=true;
    if (event.replay || event.data) {
      output+=Buffer.from(event.replay||event.data,'base64').toString();
      sessions.ack(id,incoming);
    }
  };
  const attach=async()=>{
    await sessions.call('start',{id,token,project,agent:'shell',cols:86,rows:27},receive);
    await waitFor(()=>{ if (error) throw Error(error);return ready; },'PTY handshake');
  };
  const input=text=>sessions.call('input',{id,token,data:Buffer.from(text+'\r').toString('base64')});
  try {
    const windows=process.platform==='win32';
    await attach();
    await input(windows ? '$env:AT_TEST="live"; echo "FIRST-$env:AT_TEST"' : 'export AT_TEST=live; echo FIRST-$AT_TEST');
    await waitFor(()=>output.includes('FIRST-live'),'PTY command');
    sessions.detach();
    const previous=token;
    token=randomUUID();ready=false;output='';
    await attach();
    assert.ok(output.includes('FIRST-live'),'worker replay missing');
    await assert.rejects(sessions.call('input',{id,token:previous,data:'YQ=='}));
    await input(windows ? 'echo "RECONNECTED-$env:AT_TEST"' : 'echo RECONNECTED-$AT_TEST');
    await waitFor(()=>output.includes('RECONNECTED-live'),'persistent shell');
    console.log('PASS detached PTY reconnect, replay and stale connection rejection');
  } finally {
    await sessions.call('terminate',{id});
  }
}
module.exports={run};

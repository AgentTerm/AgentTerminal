'use strict';
// Stand-alone entry for the plugin host smoke test: electron Tests/electron-plugins-main.cjs
// Uses a throw-away profile and never leaves this machine: the two test host names resolve to local servers.
const { app } = require('electron');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { registerScheme } = require('../electron/plugins/host.cjs');

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'agentterm-plugins-'));
app.setName('AgentTerm plugin host test');
app.setPath('userData', home);
// Resolver rules are read once at startup, so the ports have to be known before the servers exist.
const free = () => Number(execFileSync(process.execPath, ['-e',
  "const s=require('node:net').createServer().listen(0,'127.0.0.1',()=>{console.log(s.address().port);s.close();})"],
  { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, encoding: 'utf8' }));
const ports = { granted: free(), denied: free() };
app.commandLine.appendSwitch('host-resolver-rules',
  `MAP granted.test 127.0.0.1:${ports.granted}, MAP denied.test 127.0.0.1:${ports.denied}`);
// The local servers use a certificate made for this run.
app.commandLine.appendSwitch('ignore-certificate-errors');
registerScheme();
// Removed last, after Chromium has stopped writing to the profile.
process.on('exit', () => fs.rmSync(home, { recursive: true, force: true }));
app.dock?.hide();

const timeout = setTimeout(() => { console.log('FAIL timed out'); app.exit(1); }, 120000);
app.whenReady().then(() => require('./electron-plugins.cjs').run({ home, ports }))
  .then(failures => failures, error => { console.error(error); return 1; })
  .then(failures => {
    clearTimeout(timeout);
    console.log(failures ? 'FAIL plugin host smoke: ' + failures : 'PASS plugin host smoke');
    app.exit(failures ? 1 : 0);
  });

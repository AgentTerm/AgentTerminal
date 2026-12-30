'use strict';
(() => {
  const terminals = new Map();
  const encoder = new TextEncoder();
  let focused;
  window.api = async (op, args = {}) => {
    if (window.desktop) return window.desktop.invoke(op,args);
    const channel = window.webkit?.messageHandlers?.agentterm;
    if (!channel) throw new Error('请通过 AgentTerm.app 打开工作台。');
    return channel.postMessage({op, args});
  };
  window.agentTermReceive = (token, event) => terminals.get(token)?.receive(event);
  window.addEventListener('menu', e => {
    if (e.detail === 'find' && !document.querySelector('dialog[open]')) focused?.find();
  });

  function makeSearch(host, term) {
    let bar, input;
    const addon = new SearchAddon.SearchAddon();
    term.loadAddon(addon);
    function search(reverse = false) {
      if (!input.value) { term.clearSelection(); return; }
      const ok = reverse ? addon.findPrevious(input.value) : addon.findNext(input.value);
      input.style.color = ok ? '#e6e7ef' : '#ff8188';
    }
    function dismiss() { bar.hidden = true; term.focus(); }
    return () => {
      if (!bar) {
        bar = document.createElement('div');
        bar.style.cssText = 'position:absolute;top:5px;right:12px;background:#202328;border:1px solid #444854;border-radius:8px;padding:5px;box-shadow:0 6px 25px #0005;z-index:12';
        input = document.createElement('input');
        input.placeholder = '在当前终端查找';
        input.style.cssText = 'width:160px;padding:4px';
        input.oninput = () => search();
        input.onkeydown = e => {
          e.stopPropagation();
          // Return and Escape belong to the input method while it is composing.
          if (e.isComposing || e.keyCode === 229) return;
          if (e.key === 'Enter') search(e.shiftKey);
          if (e.key === 'Escape') dismiss();
        };
        bar.append(input);
        for (const [text, action] of [['↑', () => search(true)],['↓', () => search()],['×',dismiss]]) {
          const button = document.createElement('button');
          button.textContent = text;
          button.onclick = action;
          bar.append(button);
        }
        host.append(bar);
      }
      bar.hidden = false;
      input.focus(); input.select();
    };
  }

  window.mountTerminal = (host, session, onExit) => {
    const token = crypto.randomUUID();
    const id = session.id;
    const term = new Terminal({
      allowProposedApi: true, cursorBlink: true, cursorStyle: 'block',
      macOptionIsMeta: false, scrollback: 8000, fontSize: 13, lineHeight: 1.22,
      fontFamily: 'Menlo, "SF Mono", "PingFang SC", monospace',
      theme: {
        background:'#111215', foreground:'#e1e4eb', cursor:'#75eac9',
        cursorAccent:'#101719', selectionBackground:'#46756d99',
        black:'#21252d', red:'#ff7b86', green:'#73dba5', yellow:'#e9c176',
        blue:'#7db4ff', magenta:'#c5a2ff', cyan:'#62dec3', white:'#e2e4ed',
        brightBlack:'#858a96', brightRed:'#ffa2ac', brightGreen:'#88e9b9',
        brightYellow:'#ffd78f', brightBlue:'#a1c9ff', brightMagenta:'#d8bdff',
        brightCyan:'#95f0df', brightWhite:'#f9fafe'
      }
    });
    // Emoji are two cells wide for current CLIs. electron/mirror.cjs must use the same table.
    if (window.Unicode11Addon && term.unicode) {
      term.loadAddon(new Unicode11Addon.Unicode11Addon());
      term.unicode.activeVersion = '11';
    }
    term.open(host);
    let dead = false, disposed = false, replaying = false, ready = false, queued = [];
    let sizing = false, wanted;
    const send = (op, args = {}) => api(op, {id,token,...args});
    const decode = str => Uint8Array.from(atob(str), ch => ch.charCodeAt(0));
    function fail(err) {
      if (!dead && !disposed) term.writeln('\r\n\x1b[31m' + String(err.message || err).replace(/[\x00-\x1f]/g, ' ') + '\x1b[0m');
    }
    function end(code) {
      if (dead || disposed) return;
      dead = true;
      terminals.delete(token);
      term.options.disableStdin = true;
      term.writeln('\r\n\x1b[90m' + (code < 0 ? '连接中断，请重新连接会话。' : '进程已结束 · ' + code) + '\x1b[0m');
      onExit(code);
    }
    function writeBytes(bytes) {
      if (dead || disposed || !bytes.length) return;
      if (!ready) { queued.push(bytes); return; }
      for (let i = 0; i < bytes.length; i += 16384) {
        send('input', {data:btoa(String.fromCharCode(...bytes.subarray(i, i+16384)))}).catch(fail);
      }
    }
    // Only the newest size reaches the PTY while a window is being dragged.
    function resize(size) {
      wanted = size;
      if (sizing || !ready || dead || disposed) return;
      sizing = true;
      const next = wanted;
      wanted = undefined;
      send('resize', {cols:next.cols, rows:next.rows}).catch(fail).finally(() => {
        sizing = false;
        if (wanted) resize(wanted);
      });
    }
    function fit() {
      if (disposed || dead || host.clientWidth < 25 || host.clientHeight < 25) return;
      const area = host.querySelector('.xterm-screen')?.getBoundingClientRect();
      const width = area?.width / term.cols, height = area?.height / term.rows;
      if (!width || !height) return;
      const cols = Math.max(2, Math.floor((host.clientWidth - 16)/width));
      const rows = Math.max(1, Math.floor(host.clientHeight/height));
      if (cols !== term.cols || rows !== term.rows) term.resize(cols, rows);
    }
    const renderer = {
      receive(event) {
        if (event.error) fail(event.error);
        if (event.notice && !dead && !disposed)
          term.writeln('\x1b[33m' + String(event.notice).replace(/[\x00-\x1f]/g, ' ') + '\x1b[0m');
        if (event.replay) {
          // Do not echo old terminal query responses back into the live shell.
          replaying = true;
          return new Promise(resolve=>term.write(decode(event.replay), () => { replaying = false; resolve(true); }));
        }
        if (event.ready) {
          ready = true;
          resize({cols:term.cols, rows:term.rows});
          queued.forEach(writeBytes); queued = [];
        }
        if (event.data) return new Promise(resolve => term.write(decode(event.data), () => resolve(true)));
        if (event.exit != null) end(event.exit);
      },
      fit,
      focus() { if (!disposed) { focused = renderer; fit(); term.focus(); } },
      find: makeSearch(host, term),
      write(text) {
        if (!dead && !disposed) {
          // Review text becomes an editable draft, never an automatic Return.
          term.paste(String(text).replace(/[\x00-\x1f\x7f-\x9f]+/g,' '));
          renderer.focus();
        }
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        if (focused === renderer) focused = undefined;
        terminals.delete(token);
        observer.disconnect();
        if (!dead) send('terminate').catch(console.error);
        term.dispose();
      }
    };
    terminals.set(token, renderer);
    term.onData(data => { if (!replaying) writeBytes(encoder.encode(data)); });
    term.onBinary(data => { if (!replaying) writeBytes(Uint8Array.from(data, ch => ch.charCodeAt(0))); });
    term.onResize(resize);
    host.addEventListener('focusin', () => { focused = renderer; });
    const observer = new ResizeObserver(fit);
    observer.observe(host);
    fit();
    send('start', {project:session.project,agent:session.agent,cols:term.cols,rows:term.rows})
      .catch(error => { fail(error); end(127); });
    return renderer;
  };
})();

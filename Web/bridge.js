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
  // Terminal colours. A plugin theme replaces some of them; every value is checked here again,
  // so only hex colours ever reach xterm.
  const ansi = ['black','red','green','yellow','blue','magenta','cyan','white','brightBlack','brightRed','brightGreen',
    'brightYellow','brightBlue','brightMagenta','brightCyan','brightWhite'];
  const base = {
    background:'#071e24', foreground:'#deeee7', cursor:'#50f9bf',
    cursorAccent:'#101719', selectionBackground:'#3b806899',
    black:'#14323a', red:'#ff7b86', green:'#5cf2bf', yellow:'#e9c176',
    blue:'#88cbff', magenta:'#c5a2ff', cyan:'#48f8bc', white:'#e0efe9',
    brightBlack:'#7c9f9d', brightRed:'#ffa2ac', brightGreen:'#77facd',
    brightYellow:'#ffd78f', brightBlue:'#a1c9ff', brightMagenta:'#d8bdff',
    brightCyan:'#8afbd4', brightWhite:'#f9fafe'
  };
  // What a light plugin theme starts from: the sixteen colours above are too pale for a light surface.
  const lightBase = {
    background:'#ffffff', foreground:'#1f2328', cursor:'#0969da',
    cursorAccent:'#ffffff', selectionBackground:'#0969da40',
    black:'#24292f', red:'#cf222e', green:'#116329', yellow:'#7d4e00',
    blue:'#0969da', magenta:'#8250df', cyan:'#1b7c83', white:'#6e7781',
    brightBlack:'#57606a', brightRed:'#a40e26', brightGreen:'#1a7f37',
    brightYellow:'#9a6700', brightBlue:'#218bff', brightMagenta:'#a475f9',
    brightCyan:'#3192aa', brightWhite:'#8c959f'
  };
  const hex = value => typeof value === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value);
  const open = new Set();
  let palette = base, contrast = 1;
  window.agentTermTerminalTheme = (theme, light = false) => {
    const next = {...(light ? lightBase : base)}, t = theme && typeof theme === 'object' ? theme : {};
    for (const name of ['background','foreground','cursor']) if (hex(t[name])) next[name] = t[name];
    if (Array.isArray(t.ansi) && t.ansi.length === 16 && t.ansi.every(hex)) ansi.forEach((name, n) => { next[name] = t.ansi[n]; });
    palette = next;
    // Programs choose colours for a dark terminal; on a light one xterm darkens text that would not show.
    contrast = light ? 4.5 : 1;
    for (const term of open) { term.options.theme = palette; term.options.minimumContrastRatio = contrast; }
  };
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
      input.style.color = ok ? 'light-dark(var(--ink),#e4f1ec)' : 'light-dark(var(--red),#ff8188)';
    }
    function dismiss() { bar.hidden = true; term.focus(); }
    return () => {
      if (!bar) {
        bar = document.createElement('div');
        bar.style.cssText = 'position:absolute;top:5px;right:12px;background:light-dark(var(--tile),#122f36);border:1px solid light-dark(var(--line),#365962);border-radius:8px;padding:5px;box-shadow:0 6px 25px light-dark(#1f232826,#0005);z-index:12';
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

  // Command blocks of a plain shell session. The shell integration (electron/shell) marks
  // prompts, commands and results with OSC 133, reports the command line with OSC 633;E and
  // the directory with OSC 7. Terminal output is untrusted: any program can print these, so
  // they only ever move decorations. Text goes to the page through textContent, and to a
  // terminal only as a draft without Return. electron/blocks.cjs follows the same rules in
  // the worker for reconnects. Keep them identical.
  const KEEP = 1000, LENGTH = 4096, SHARE = 8000;
  function blockCommand(data, nonce) {
    const parts = data.split(';');
    if (parts[0] !== 'E' || parts.length !== 3 || !nonce || parts[2] !== nonce) return null;
    return parts[1].replace(/\\(\\|x([0-9a-fA-F]{2}))/g, (_all, _one, hex) => hex ? String.fromCharCode(parseInt(hex, 16)) : '\\').slice(0, LENGTH);
  }
  function blockDirectory(data, host) {
    const found = /^file:\/\/([^/]*)(\/.*)$/s.exec(data);
    if (!found || data.length > 8192) return '';
    const from = found[1].toLowerCase();
    if (from && from !== 'localhost' && from !== String(host || '').toLowerCase()) return '';
    let path;
    try { path = decodeURIComponent(found[2]); } catch { return ''; }
    if (path.length > 4096 || /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(path) || /\/\.{1,2}(\/|$)|\/\//.test(path)) return '';
    return path.length > 1 ? path.replace(/\/$/, '') : path;
  }
  function elapsed(ms) {
    if (!(ms >= 0)) return '';
    if (ms < 1000) return Math.round(ms) + ' 毫秒';
    if (ms < 60000) return (ms / 1000).toFixed(1) + ' 秒';
    return Math.floor(ms / 60000) + ' 分 ' + Math.floor(ms % 60000 / 1000) + ' 秒';
  }

  function makeBlocks(host, term, hooks, draft) {
    let blocks = [], open = null, pending = '', nonce = '', machine = '', cwd = '';
    let selected = null, hovered = null, deferred = null, cell = 0, top = 0, queued = false, clock = null, disposed = false;
    const mac = /Mac/i.test(navigator.platform || navigator.userAgent || '');
    const make = (tag, name, text) => { const node = document.createElement(tag); node.className = name; if (text) node.textContent = text; return node; };
    const layer = make('div', 'blocks'), tint = make('div', 'blockTint'), tools = make('div', 'blockTools'), info = make('span', 'blockInfo');
    const bars = [], buttons = {};
    layer.hidden = tint.hidden = tools.hidden = true;
    layer.append(tint);
    tools.append(info);
    for (const [name, text, title] of [['copyCommand', '复制命令', '复制这条命令'], ['copyOutput', '复制输出', '复制这条命令的输出'],
      ['rerun', '重新运行', '把命令填入提示符，不会自动回车'], ['send', '发给助手', '把输出填入助手会话的输入区，不会自动回车']]) {
      const button = buttons[name] = make('button', 'blockAct', text);
      button.type = 'button';
      button.title = title;
      button.onclick = event => { event.stopPropagation(); const block = hovered || selected; if (block) act(name, block); };
      if (name !== 'send' || hooks.send) tools.append(button);
    }
    // Keep the terminal focused and its text selection untouched while a button is used.
    tools.onmousedown = event => { event.preventDefault(); event.stopPropagation(); };
    host.append(layer, tools);

    const normal = () => term.buffer.active.type === 'normal';
    // A block whose first lines scrolled out of the scrollback lives on from the top of the buffer:
    // a long build keeps its exit code and duration. Erased lines, in contrast, retire the block.
    const gone = block => block.prompt.isDisposed && !block.cut || !!block.output?.isDisposed && !block.clipped || !!block.end?.isDisposed;
    const release = block => { for (const mark of [block.prompt, block.output, block.end]) mark?.dispose(); };
    // Erased or trimmed lines dispose their markers, which retires the block: nothing is left to misplace.
    // Blocks that lose their first lines to the scrollback limit carry on from the top of the buffer. The list is internal
    // to xterm.js, hence optional (without it such blocks are simply retired), and replaced by a terminal reset.
    let lines = null, trimming = null;
    function watch() {
      const next = term._core?.buffers?.normal?.lines;
      if (next === lines) return;
      trimming?.dispose();
      lines = next;
      trimming = next?.onTrim?.(amount => {
        while (blocks.length && gone(blocks[0])) release(blocks.shift());
        for (const block of blocks) {
          if (!block.cut && !block.prompt.isDisposed) { if (block.prompt.line >= amount) break; block.cut = true; }
          if (block.output && !block.clipped && !block.output.isDisposed && block.output.line < amount) block.clipped = true;
        }
      }) || null;
    }
    function prune() {
      watch();
      if (blocks.some(gone)) {
        blocks.filter(gone).forEach(release);
        blocks = blocks.filter(block => !gone(block));
      }
      if (open && gone(open)) open = null;
      if (selected && gone(selected)) selected = null;
      if (hovered && gone(hovered)) hovered = null;
    }
    function forget() {
      blocks.forEach(release);
      blocks = []; open = selected = hovered = deferred = null;
    }
    function finish(exit) {
      Object.assign(open, {phase:'done', exit, ended:Date.now(), end:term.registerMarker(0), partial:term.buffer.active.cursorX > 0});
      open = null;
    }
    function begin() {
      open = {prompt:term.registerMarker(0), output:null, end:null, phase:'prompt', command:'', exit:null, started:0, ended:0, partial:false, cut:false, clipped:false};
      blocks.push(open);
      while (blocks.length > KEEP) release(blocks.shift());
    }
    // [first line, line after the last] in the normal buffer.
    function range(block) {
      const buffer = term.buffer.normal, start = block.cut ? 0 : block.prompt.line;
      const end = block.phase === 'done' ? block.end.line + (block.partial ? 1 : 0) : buffer.baseY + buffer.cursorY + 1;
      return [start, Math.max(end, start + 1)];
    }
    const shown = () => blocks.filter(block => block.phase !== 'prompt');
    function text(from, to) {
      const buffer = term.buffer.normal, lines = [];
      for (let y = from; y < to; y++) {
        const line = buffer.getLine(y);
        if (!line) break;
        if (line.isWrapped && lines.length) lines[lines.length - 1] += line.translateToString(true);
        else lines.push(line.translateToString(true));
      }
      while (lines.length && !lines[lines.length - 1]) lines.pop();
      return lines.join('\n');
    }
    const output = block => block.output ? text(block.clipped ? 0 : block.output.line, range(block)[1]) : '';
    function copy(value) {
      const fill = event => { event.clipboardData.setData('text/plain', value); event.preventDefault(); event.stopImmediatePropagation(); };
      let done = false;
      document.addEventListener('copy', fill, true);
      try { done = document.execCommand('copy'); } catch { done = false; }
      document.removeEventListener('copy', fill, true);
      if (!done) navigator.clipboard?.writeText(value).catch(() => {});
    }
    function say(name, message) {
      const button = buttons[name], label = button.textContent;
      if (button.dataset.busy) return;
      button.dataset.busy = '1';
      button.textContent = message;
      setTimeout(() => { button.textContent = label; delete button.dataset.busy; }, 1100);
    }
    function act(name, block) {
      prune();
      if (disposed || !blocks.includes(block) || block.phase === 'prompt') return false;
      if (name === 'copyCommand' && block.command) { copy(block.command); say(name, '已复制'); return true; }
      if (name === 'copyOutput') { copy(output(block)); say(name, '已复制'); return true; }
      // Only ever a draft at the prompt. A running program would read it as its own input.
      if (name === 'rerun' && block.command && normal() && open?.phase !== 'run') { draft(block.command); return true; }
      if (name === 'send' && hooks.send) {
        let body = output(block);
        if (body.length > SHARE) body = '…（输出过长，仅保留末尾 ' + SHARE + ' 个字符）\n' + body.slice(-SHARE);
        const status = block.phase === 'run' ? '仍在运行' : block.exit == null ? '已结束' : '退出码 ' + block.exit;
        hooks.send((block.command ? '命令 `' + block.command.slice(0, 400) + '`' : '一条命令') + '（' + status + '）的输出：\n' + (body || '（没有输出）'));
        return true;
      }
      return false;
    }
    function measure() {
      const area = host.querySelector('.xterm-screen')?.getBoundingClientRect();
      if (!area?.height) return 0;
      top = area.top - host.getBoundingClientRect().top;
      return cell = area.height / term.rows;
    }
    function draw() {
      queued = false;
      if (disposed) return;
      prune();
      const list = normal() ? shown() : [];
      const buffer = term.buffer.active, first = buffer.viewportY, last = first + term.rows;
      let used = 0, target = null, running = false;
      if (list.length && (cell || measure())) {
        const focus = hovered && list.includes(hovered) ? hovered : selected;
        for (const block of list) {
          const [start, end] = range(block);
          if (end <= first || start >= last) continue;
          const bar = bars[used] ||= layer.appendChild(make('div', 'blockBar'));
          const from = Math.max(start, first), height = (Math.min(end, last) - from) * cell, offset = top + (from - first) * cell;
          bar.className = 'blockBar ' + (block.phase === 'run' ? 'run' : block.exit === 0 ? 'ok' : block.exit == null ? 'unknown' : 'fail') +
            (block === selected ? ' current' : '');
          bar.style.top = offset + 'px';
          bar.style.height = height + 'px';
          bar.hidden = false;
          used++;
          if (block === selected) { tint.style.top = offset + 'px'; tint.style.height = height + 'px'; }
          if (block === focus) {
            target = block;
            tools.style.top = Math.max(0, offset) + 'px';
            running = block.phase === 'run';
            info.textContent = running ? '运行中 · ' + elapsed(Date.now() - block.started) :
              (block.exit === 0 ? '成功' : block.exit == null ? '已结束' : '退出码 ' + block.exit) + ' · ' + elapsed(block.ended - block.started);
            info.className = 'blockInfo ' + (running ? 'run' : block.exit === 0 ? 'ok' : block.exit == null ? 'unknown' : 'fail');
            buttons.copyCommand.disabled = !block.command;
            buttons.rerun.disabled = !block.command || open?.phase === 'run';
          }
        }
      }
      for (let i = used; i < bars.length; i++) bars[i].hidden = true;
      layer.hidden = !used;
      tint.hidden = !used || !selected || !list.includes(selected) || range(selected)[1] <= first || range(selected)[0] >= last;
      tools.hidden = !target;
      // The elapsed time of a running command keeps counting while its tools are shown.
      if (running && !clock) clock = setInterval(schedule, 1000);
      if (!running && clock) { clearInterval(clock); clock = null; }
    }
    function schedule() {
      if (queued || disposed) return;
      queued = true;
      requestAnimationFrame(draw);
    }
    function rebuild(items) {
      const buffer = term.buffer.active, here = buffer.baseY + buffer.cursorY, valid = line => Number.isInteger(line) && line >= 0 && line < buffer.length;
      for (const item of items.slice(-KEEP)) {
        if (!item || !valid(item.p) || !['prompt', 'run', 'done'].includes(item.phase)) continue;
        if (item.phase !== 'prompt' && !(valid(item.o) && item.o >= item.p) || item.phase === 'done' && !(valid(item.e) && item.e >= item.o)) continue;
        const mark = line => term.registerMarker(line - here);
        const block = {prompt:mark(item.p), output:item.phase === 'prompt' ? null : mark(item.o), end:item.phase === 'done' ? mark(item.e) : null,
          phase:item.phase, command:typeof item.command === 'string' ? item.command.slice(0, LENGTH) : '',
          exit:Number.isInteger(item.exit) && item.exit >= 0 && item.exit < 256 ? item.exit : null,
          started:Number(item.started) || 0, ended:Number(item.ended) || 0, partial:item.partial === true, cut:false, clipped:false};
        if (!block.prompt || block.phase !== 'prompt' && !block.output || block.phase === 'done' && !block.end) { release(block); continue; }
        blocks.push(block);
      }
      const newest = blocks[blocks.length - 1];
      open = newest && newest.phase !== 'done' ? newest : null;
      schedule();
    }
    function move(step) {
      prune();
      const list = shown();
      if (!list.length) return;
      const at = selected ? list.indexOf(selected) + step : step < 0 ? list.length - 1 : list.length;
      selected = list[Math.max(0, at)] || null;
      if (selected) {
        const [start, end] = range(selected), first = term.buffer.active.viewportY;
        if (start < first || end > first + term.rows) term.scrollToLine(start);
      } else term.scrollToBottom();
      schedule();
    }

    const handlers = [
      term.parser.registerOscHandler(133, data => {
        if (!normal()) return true;
        prune();
        const kind = data[0];
        if (kind === 'A') {
          pending = '';
          if (open?.phase === 'run') finish(null);
          // A prompt drawn again (Ctrl-L, an empty line, a theme redraw) moves the block instead of adding one.
          if (open) { open.prompt.dispose(); open.prompt = term.registerMarker(0); open.cut = false; }
          else begin();
        } else if (kind === 'C') {
          if (!open) begin();
          if (open.phase === 'prompt') {
            Object.assign(open, {phase:'run', output:term.registerMarker(0), started:Date.now(), command:pending});
            pending = '';
          }
        } else if (kind === 'D' && open?.phase === 'run') {
          const code = /^D;(\d{1,3})$/.exec(data);
          finish(code ? Number(code[1]) : null);
        }
        schedule();
        return true;
      }),
      term.parser.registerOscHandler(633, data => {
        const value = blockCommand(data, nonce);
        if (value != null) pending = value;
        return true;
      }),
      term.parser.registerOscHandler(7, data => {
        const next = blockDirectory(data, machine);
        if (next && next !== cwd) { cwd = next; hooks.cwd?.(cwd); }
        return true;
      }),
      {dispose:() => trimming?.dispose()},
      term.onRender(schedule),
      term.onScroll(schedule),
      term.onResize(() => { cell = 0; deferred = null; schedule(); }),
      term.buffer.onBufferChange(() => {
        // Blocks that arrived while a full-screen program was showing are placed once the shell screen is back.
        if (deferred && normal()) { const items = deferred; deferred = null; rebuild(items); }
        schedule();
      })
    ];
    term.attachCustomKeyEventHandler(event => {
      const arrow = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
      const combo = !event.altKey && !event.shiftKey && (mac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey);
      if (arrow && combo && normal() && shown().length) {
        if (event.type === 'keydown') move(arrow);
        return false;
      }
      if (event.key === 'Escape' && selected && !event.isComposing && event.keyCode !== 229) {
        if (event.type === 'keydown') { selected = null; schedule(); }
        return false;
      }
      return true;
    });
    const point = event => {
      if (tools.contains(event.target)) return;
      let found = null;
      if (normal() && (cell || measure())) {
        const row = Math.floor((event.clientY - host.getBoundingClientRect().top - top) / cell) + term.buffer.active.viewportY;
        found = shown().find(block => { const [start, end] = range(block); return row >= start && row < end; }) || null;
      }
      if (found !== hovered) { hovered = found; schedule(); }
    };
    const leave = () => { if (hovered) { hovered = null; schedule(); } };
    host.addEventListener('mousemove', point);
    host.addEventListener('mouseleave', leave);

    return {
      // From the worker: the secret for command lines and, after a reconnect, the blocks of the snapshot.
      restore(meta, intact) {
        if (disposed || !meta || typeof meta !== 'object') return;
        nonce = typeof meta.nonce === 'string' ? meta.nonce : '';
        machine = typeof meta.host === 'string' ? meta.host : '';
        pending = typeof meta.pending === 'string' ? meta.pending.slice(0, LENGTH) : '';
        const where = typeof meta.cwd === 'string' ? blockDirectory('file://' + encodeURI(meta.cwd), '') : '';
        if (where && where !== cwd) { cwd = where; hooks.cwd?.(cwd); }
        forget();
        // Line numbers only hold for an untouched replay at the width it was made for.
        if (!intact || !Array.isArray(meta.blocks) || meta.cols !== term.cols) return schedule();
        if (normal()) rebuild(meta.blocks); else deferred = meta.blocks;
      },
      typed() { if (selected) { selected = null; schedule(); } },
      resized() { cell = 0; schedule(); },
      act,
      move,
      pick: index => shown()[index],
      // A plain description, also used by tests.
      list() {
        prune();
        return {cwd, selected:selected ? shown().indexOf(selected) : -1, running:open?.phase === 'run', viewport:term.buffer.active.viewportY,
          blocks:shown().map(block => ({start:range(block)[0], end:range(block)[1], phase:block.phase, exit:block.exit,
            command:block.command, output:output(block), started:block.started, ended:block.ended}))};
      },
      dispose() {
        disposed = true;
        clearInterval(clock);
        handlers.forEach(handler => handler?.dispose());
        host.removeEventListener('mousemove', point);
        host.removeEventListener('mouseleave', leave);
        forget();
        layer.remove(); tools.remove();
      }
    };
  }

  window.mountTerminal = (host, session, onExit, hooks = {}) => {
    const token = crypto.randomUUID();
    const id = session.id;
    const term = new Terminal({
      allowProposedApi: true, cursorBlink: true, cursorStyle: 'block',
      macOptionIsMeta: false, scrollback: 8000, fontSize: 13, lineHeight: 1.22,
      fontFamily: 'Menlo, "SF Mono", "PingFang SC", monospace',
      theme: palette, minimumContrastRatio: contrast
    });
    open.add(term);
    // Emoji are two cells wide for current CLIs. electron/mirror.cjs must use the same table.
    if (window.Unicode11Addon && term.unicode) {
      term.loadAddon(new Unicode11Addon.Unicode11Addon());
      term.unicode.activeVersion = '11';
    }
    term.open(host);
    let dead = false, disposed = false, replaying = false, ready = false, queued = [];
    let sizing = false, wanted, wrote = false, intact = false, blocks;
    const send = (op, args = {}) => api(op, {id,token,...args});
    const decode = str => Uint8Array.from(atob(str), ch => ch.charCodeAt(0));
    function fail(err) {
      wrote = true;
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
      // The screen may be inset from the host to leave room for the block gutter.
      const inset = Math.max(0, area.left - host.getBoundingClientRect?.().left) || 0;
      const cols = Math.max(2, Math.floor((host.clientWidth - 16 - inset)/width));
      const rows = Math.max(1, Math.floor(host.clientHeight/height));
      if (cols !== term.cols || rows !== term.rows) term.resize(cols, rows);
      blocks?.resized();
    }
    const renderer = {
      receive(event) {
        if (event.error) fail(event.error);
        // The assistant's CLI was not found: the page may have install instructions to offer.
        if (event.missing === true) hooks.missing?.();
        if (event.notice && !dead && !disposed && (wrote = true))
          term.writeln('\x1b[33m' + String(event.notice).replace(/[\x00-\x1f]/g, ' ') + '\x1b[0m');
        if (event.replay) {
          // Do not echo old terminal query responses back into the live shell.
          if (!replaying && !intact) intact = !wrote;
          wrote = replaying = true;
          return new Promise(resolve=>term.write(decode(event.replay), () => { replaying = false; resolve(true); }));
        }
        // Queued behind the replay it describes and ahead of any newer output.
        if (event.shell && blocks) { const meta = event.shell, whole = intact; term.write('', () => blocks.restore(meta, whole)); }
        if (event.ready) {
          ready = true;
          resize({cols:term.cols, rows:term.rows});
          queued.forEach(writeBytes); queued = [];
        }
        if (event.data) { wrote = true; return new Promise(resolve => term.write(decode(event.data), () => resolve(true))); }
        if (event.exit != null) end(event.exit);
      },
      fit,
      focus() { if (!disposed) { focused = renderer; fit(); term.focus(); } },
      find: makeSearch(host, term),
      // Review text and block output become an editable draft, never an automatic Return.
      // Line breaks survive only as part of a bracketed paste, which the program reads as text.
      write(text, lines = false) {
        if (!dead && !disposed) {
          const keep = lines && term.modes?.bracketedPasteMode === true;
          // Inside the paste a tab is text too. ESC is not, so the text cannot end the paste early.
          const clean = keep ? String(text).replace(/\r\n?/g,'\n').replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u2028\u2029]+/g,' ').replace(/\n+$/,'')
            : String(text).replace(/[\x00-\x1f\x7f-\x9f\u2028\u2029]+/g,' ');
          term.paste(clean);
          renderer.focus();
        }
      },
      // Whether the program at the prompt asked for bracketed paste, so line breaks can arrive as text.
      pastes: () => !dead && !disposed && term.modes?.bracketedPasteMode === true,
      // Command blocks of a shell session: {cwd, selected, running, blocks}, or null when not followed.
      blocks: () => blocks ? blocks.list() : null,
      block: (name, index) => { const all = blocks?.pick(index); return all ? blocks.act(name, all) : false; },
      step: direction => blocks?.move(direction < 0 ? -1 : 1),
      dispose() {
        if (disposed) return;
        disposed = true;
        if (focused === renderer) focused = undefined;
        terminals.delete(token);
        observer.disconnect();
        blocks?.dispose();
        if (!dead) send('terminate').catch(console.error);
        open.delete(term); term.dispose();
      }
    };
    terminals.set(token, renderer);
    // Assistants draw their own full-screen interface, so only plain shells are followed.
    if (session.agent === 'shell' && term.parser?.registerOscHandler && term.registerMarker && term.onRender)
      blocks = makeBlocks(host, term, hooks, text => renderer.write(text));
    term.onData(data => { if (!replaying) { blocks?.typed(); writeBytes(encoder.encode(data)); } });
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

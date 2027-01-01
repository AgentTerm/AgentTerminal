// Progressive enhancement only. The page is complete and readable without this file.
(function () {
  'use strict';
  var root = document.documentElement;
  root.classList.add('js');

  // Download: point the main button at the installer for this device and mark it in the list.
  // Without this script the button leads to the full list, which is always complete.
  (function () {
    var button = document.querySelector('[data-download]');
    var hint = document.querySelector('[data-download-hint]');
    var list = document.querySelector('.downloads');
    if (!button || !list) return;
    var zh = root.lang.indexOf('zh') === 0;
    var ua = navigator.userAgent || '';
    var data = navigator.userAgentData;
    var platform = (data && data.platform) || navigator.platform || '';
    var touchMac = /Mac/.test(platform) && navigator.maxTouchPoints > 1;   // iPadOS reports itself as a Mac
    var os = /iPhone|iPad|iPod|Android/i.test(ua) || touchMac ? 'mobile'
      : /Win/i.test(platform) || /Windows/i.test(ua) ? 'win'
      : /Mac/i.test(platform) || /Macintosh/i.test(ua) ? 'mac'
      : /Linux|X11|CrOS/i.test(platform + ' ' + ua) ? 'linux' : '';
    var names = {
      'mac-arm64': zh ? 'macOS 版（Apple Silicon）' : 'for macOS (Apple Silicon)',
      'mac-x64': zh ? 'macOS 版（Intel）' : 'for macOS (Intel)',
      'win-x64': zh ? 'Windows 版' : 'for Windows',
      'linux-x64': zh ? 'Linux 版（x64，AppImage）' : 'for Linux (x64, AppImage)',
      'linux-arm64': zh ? 'Linux 版（arm64，AppImage）' : 'for Linux (arm64, AppImage)'
    };
    function link(text, href) {
      var a = document.createElement('a');
      a.textContent = text;
      a.href = href;
      return a;
    }
    function fileFor(key) {
      return list.querySelector('.dl-file[data-asset="' + key + '"]' + (os === 'linux' ? '[data-ext="AppImage"]' : ''));
    }
    function choose(arch, sure) {
      if (os === 'mobile') {
        if (hint) hint.textContent = zh ? 'AgentTerm 是桌面应用，请在 Mac、Windows 或 Linux 电脑上下载。'
          : 'AgentTerm is a desktop app. Download it on a Mac, Windows or Linux computer.';
        return;
      }
      if (!os) return;
      var key = os === 'win' ? 'win-x64' : os + '-' + arch;
      var file = fileFor(key);
      if (!file) return;
      var icon = button.querySelector('svg');
      button.textContent = (zh ? '下载 ' : 'Download ') + names[key] + ' ';
      if (icon) button.appendChild(icon);
      button.href = file.href;
      file.classList.add('is-yours');
      var badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = list.getAttribute('data-yours') || '';
      file.querySelector('b').appendChild(badge);
      var card = file.closest('.dl');
      if (card) card.classList.add('is-current');
      if (!hint) return;
      hint.textContent = zh ? '0.2 预览版，安装包未签名 · ' : '0.2 preview, unsigned installer · ';
      // Safari and Firefox do not say which chip a Mac has, so the other build stays one click away.
      if (os === 'mac' && !sure) {
        var other = fileFor('mac-x64');
        if (other) {
          hint.appendChild(link(zh ? 'Intel 芯片的 Mac 下载这个' : 'Intel Mac? Download this one', other.href));
          hint.appendChild(document.createTextNode(' · '));
        }
      }
      hint.appendChild(link(zh ? '其他系统和安装说明' : 'Other systems and install notes', '#download'));
    }
    var guess = /aarch64|arm64|armv8/i.test(ua + ' ' + platform) ? 'arm64' : os === 'mac' ? 'arm64' : 'x64';
    var known = os !== 'mac';
    if (data && data.getHighEntropyValues) {
      data.getHighEntropyValues(['architecture']).then(function (values) {
        if (values.architecture === 'arm') choose('arm64', true);
        else if (values.architecture === 'x86') choose('x64', true);
        else choose(guess, known);
      }, function () { choose(guess, known); });
    } else choose(guess, known);
  })();

  // Copy button for the build commands.
  document.querySelectorAll('[data-copy]').forEach(function (button) {
    var target = document.getElementById(button.getAttribute('data-copy'));
    if (!target || !navigator.clipboard) { button.hidden = true; return; }
    var idle = button.textContent;
    button.addEventListener('click', function () {
      navigator.clipboard.writeText(target.getAttribute('data-text') || target.textContent).then(function () {
        button.textContent = button.getAttribute('data-done') || idle;
        setTimeout(function () { button.textContent = idle; }, 1800);
      }, function () {});
    });
  });

  // Screenshots open at full size in a native <dialog>. Without it, the link opens the image.
  if (typeof HTMLDialogElement === 'function') {
    var dialog = document.createElement('dialog');
    dialog.className = 'lightbox';
    var form = document.createElement('form');
    form.method = 'dialog';
    var close = document.createElement('button');
    close.type = 'submit';
    close.textContent = '\u00d7';
    form.appendChild(close);
    var image = document.createElement('img');
    dialog.appendChild(form);
    dialog.appendChild(image);
    document.body.appendChild(dialog);
    dialog.addEventListener('click', function (event) {
      if (event.target === dialog || event.target === image) dialog.close();
    });
    document.querySelectorAll('a[data-zoom]').forEach(function (link) {
      link.addEventListener('click', function (event) {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
        event.preventDefault();
        var thumb = link.querySelector('img');
        image.alt = thumb ? thumb.alt : '';
        image.src = link.href;
        close.setAttribute('aria-label', root.lang.indexOf('zh') === 0 ? '关闭' : 'Close');
        dialog.showModal();
      });
    });
  }

  // The small-screen menu closes after a link is chosen or when focus leaves it.
  document.querySelectorAll('details.menu').forEach(function (menu) {
    menu.addEventListener('click', function (event) { if (event.target.closest('nav a')) menu.open = false; });
    document.addEventListener('click', function (event) { if (!menu.contains(event.target)) menu.open = false; });
    menu.addEventListener('keydown', function (event) { if (event.key === 'Escape') { menu.open = false; menu.querySelector('summary').focus(); } });
  });

  // Fade sections in as they enter the viewport.
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!calm && 'IntersectionObserver' in window) {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { entry.target.classList.add('in'); observer.unobserve(entry.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    root.classList.add('reveal-on');
    document.querySelectorAll('.reveal').forEach(function (node) { observer.observe(node); });
  }
})();

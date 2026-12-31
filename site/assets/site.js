// Progressive enhancement only. The page is complete and readable without this file.
(function () {
  'use strict';
  var root = document.documentElement;
  root.classList.add('js');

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

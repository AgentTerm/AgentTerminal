'use strict';
// What the window's native parts (the colour behind the page, the Windows caption buttons, native
// menus) take from the chosen theme. The page itself is coloured in Web/app.js and Web/app.css.
const COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
// The stylesheet's own colours for each appearance (Web/app.css, :root).
const BASE = { dark: { bg: '#071e24', muted: '#a2bcba', ink: '#e3f0eb' }, light: { bg: '#ffffff', muted: '#57606a', ink: '#1f2328' } };

function rgb(value, fallback) {
  const text = typeof value === 'string' && COLOR.test(value) ? value.slice(1) : fallback.slice(1);
  const full = text.length === 3 ? [...text].map(digit => digit + digit).join('') : text;
  return [0, 2, 4].map(at => parseInt(full.slice(at, at + 2), 16));
}
const hex = parts => '#' + parts.map(part => Math.round(part).toString(16).padStart(2, '0')).join('');

// theme: an entry of the registry's contributions().themes, or nothing for the built-in look.
function chrome(theme) {
  const light = theme?.appearance === 'light', base = BASE[light ? 'light' : 'dark'], colors = theme?.colors || {};
  const bg = rgb(colors.bg, base.bg), muted = rgb(colors.muted, base.muted);
  // The toolbar's colour, as the stylesheet mixes it: the caption buttons are drawn over its end.
  return { light, background: hex(bg), color: hex(bg.map((part, n) => part * 0.96 + muted[n] * 0.04)), symbolColor: hex(rgb(colors.ink, base.ink)) };
}

module.exports = { chrome };

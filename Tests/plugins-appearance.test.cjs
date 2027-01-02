'use strict';
// What the window's native parts take from the chosen theme (electron/plugins/appearance.cjs).
const test = require('node:test');
const assert = require('node:assert/strict');
const { chrome } = require('../electron/plugins/appearance.cjs');

test('no theme and a theme without colours give the built-in look of their appearance', () => {
  const dark = { light: false, background: '#071e24', color: '#0d242a', symbolColor: '#e3f0eb' };
  for (const theme of [undefined, null, false, '', {}, { appearance: 'dark' }, { appearance: 'sepia', colors: null }]) assert.deepEqual(chrome(theme), dark);
  assert.deepEqual(chrome({ appearance: 'light' }), { light: true, background: '#ffffff', color: '#f8f9f9', symbolColor: '#1f2328' });
});

test('the caption buttons take the toolbar colour and the text colour of the theme', () => {
  assert.deepEqual(chrome({ appearance: 'light', colors: { bg: '#fdf6e3', muted: '#657b83', ink: '#073642' } }),
    { light: true, background: '#fdf6e3', color: '#f7f1df', symbolColor: '#073642' });
  assert.deepEqual(chrome({ appearance: 'dark', colors: { bg: '#282a36', muted: '#aab', ink: '#F8F8F2CC' } }),
    { light: false, background: '#282a36', color: '#2d2f3b', symbolColor: '#f8f8f2' });
});

test('values that are not hex colours fall back instead of reaching the window', () => {
  const look = chrome({ appearance: 'light', colors: { bg: 'red', muted: 'url(x)', ink: 7 } });
  assert.deepEqual(look, chrome({ appearance: 'light' }));
});

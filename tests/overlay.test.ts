import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DEFS } from '../client/src/glyphs.ts';

test('the hidden picture with the gradients of the icons never covers the game', () => {
  // Every svg on the page is stretched to its box by the style sheet, so attributes for the size count for nothing.
  assert.match(readFileSync('client/src/style.css', 'utf8'), /^svg \{ width: 100%/m);
  const style = /<svg style="([^"]*)"/.exec(DEFS)?.[1] ?? ''; for (const rule of ['width:0', 'height:0', 'pointer-events:none']) assert.ok(style.split(';').includes(rule), rule);
});

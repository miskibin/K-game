import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { EN } from '../client/src/en.ts';

const POLISH = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/, SCREENS = ['demo/tour', 'start', 'game', 'hud', 'screens', 'journey', 'main', 'debug', 'skins', 'parley', 'forge', 'council', 'counsel', 'roads', 'kingdoms', 'remarks', 'trial'];
const read = (f: string) => readFileSync(new URL(`../client/src/${f}.ts`, import.meta.url), 'utf8').replace(/^\s*(\/\/|\/?\*).*$/gm, '');
const names = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();

test('every sentence on the screen has an English version', () => {
  for (const f of SCREENS) for (const m of read(f).matchAll(/\btr\('([^'\n]+)'/g)) assert.ok(m[1].replaceAll('\\n', '\n') in EN, `${f}.ts: ${m[1]}`);
});

test('no Polish sentence skips the translation', () => {
  for (const f of SCREENS) for (const l of read(f).split('\n')) {
    if (l.startsWith('const called')) continue;
    const rest = l.replace(/\btr\('[^'\n]+'/g, 'tr(').replace(/\/\*.*?\*\//g, '').replace(/\/\/ .*$/, ''); assert.doesNotMatch(rest, POLISH, `${f}.ts: ${rest.trim().slice(0, 160)}`);
    assert.doesNotMatch(rest, /`\$\{[^`]*\}: [A-Za-z]/, `${f}.ts: a word after a name is not translated: ${rest.trim().slice(0, 160)}`);
  }
});

test('names in braces survive the translation', () => { for (const [pl, en] of Object.entries(EN)) { assert.equal(names(en), names(pl), pl); assert.doesNotMatch(en, POLISH, pl); } });

test('Polish is the default and every table is translated', async () => {
  const pl = await import('../client/src/text.ts'); assert.equal(pl.ROLE.king, 'Król');
  // Every sentence of the tables must be a key, including those without Polish letters.
  const walk = (v: unknown): void => { if (typeof v === 'string') { if (v && !v.startsWith('#')) assert.ok(v in EN, v); } else if (v && typeof v === 'object') Object.values(v).forEach(walk); }; walk({ ...pl, BOON_COLOR: 0 });
});

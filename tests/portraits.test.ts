import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { LORDS } from '../client/src/text.ts';
import { recorded } from '../client/src/levels.ts';
import { LIPS } from '../client/src/lips.ts';

test('each recorded rival line has an animated mouth track in its own language', () => {
  const expected = [];
  for (const [lord, { lines }] of Object.entries(LORDS)) {
    assert.ok(existsSync(`client/public/lords/${lord}.webp`), lord);
    for (const [cue, takes] of Object.entries(lines)) {
      for (let n = 1; n <= takes.length; n++) {
        for (const lang of ['', 'en/']) {
          const key = `${lang}${lord}-${cue}-${n}`;
          if (lang && !recorded('voice/' + key)) continue;
          assert.ok(recorded('voice/' + key), key);
          assert.ok(existsSync(`client/public/audio/voice/${key}.ogg`), key);
          assert.match(LIPS[key], /^[0-8]+$/, key);
          assert.match(LIPS[key], /[2-6]/, key);
          expected.push(key);
        }
      }
    }
  }
  assert.deepEqual(Object.keys(LIPS).sort(), expected.sort());
});

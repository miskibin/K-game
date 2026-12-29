import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';

const { holdCursor } = createRequire(import.meta.url)('../desktop/cursor.cjs');

function desktop() {
  const page = Object.assign(new EventEmitter(), { ipc: new EventEmitter(), mainFrame: {} });
  const win = Object.assign(new EventEmitter(), {
    webContents: page, focused: true, isFocused() { return this.focused; },
    isDestroyed: () => false, isMinimized: () => false, isVisible: () => true,
  });
  const calls: boolean[] = [];
  holdCursor(win, (hold: boolean) => { calls.push(hold); return true; });
  const enable = (on: boolean, senderFrame = page.mainFrame) => page.ipc.emit('game:confine-cursor', { senderFrame }, on);
  return { win, page, enable, calls };
}

test('windowed play confines the pointer, follows window changes and releases on Alt+Tab or menu', () => {
  const { win, enable, calls } = desktop();
  enable(true, {}); // Another frame cannot request a clip.
  win.emit('focus');
  assert.equal(calls.length, 0);
  enable(true);
  win.emit('maximize'); win.emit('move'); win.emit('resize');
  assert.deepEqual(calls, [true, true, true, true]);
  win.focused = false; win.emit('blur'); win.emit('move');
  assert.equal(calls.at(-1), false);
  win.focused = true; win.emit('focus');
  assert.equal(calls.at(-1), true);
  enable(false); win.emit('enter-full-screen');
  assert.equal(calls.at(-1), false);
});

test('a crashed or reloaded renderer cannot leave the system pointer confined', () => {
  const { win, page, enable, calls } = desktop();
  for (const event of ['render-process-gone', 'did-start-loading']) {
    enable(true);
    page.emit(event);
    win.emit('focus');
    assert.equal(calls.at(-1), false);
  }
  enable(true); win.emit('closed');
  assert.equal(calls.at(-1), false);
});

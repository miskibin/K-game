/**
 * In full screen the pointer stays on the screen of the game: the view rolls when it rests at an edge, and on a second monitor it would
 * slip away instead. Only Windows, the one system the game is installed on. Windows lets go by itself when another window takes over,
 * so the hold is put back whenever the game gets the focus again.
 */
const { screen } = require('electron');

function clipper() {
  if (process.platform !== 'win32') return null;
  try {
    const koffi = require('koffi');
    koffi.struct('RECT', { left: 'long', top: 'long', right: 'long', bottom: 'long' });
    return koffi.load('user32.dll').func('bool __stdcall ClipCursor(const RECT *rect)');
  } catch (e) { console.error('cursor', e.message); return null; }
}

function holdCursor(win) {
  const clip = clipper(); if (!clip) return;
  let held = false;
  const free = () => { if (held) { clip(null); held = false; } };
  const apply = () => {
    if (win.isDestroyed() || !win.isFullScreen() || !win.isFocused()) return free();
    // Windows counts in real pixels, Electron in scaled ones.
    const r = screen.dipToScreenRect(win, win.getContentBounds());
    held = clip({ left: r.x, top: r.y, right: r.x + r.width, bottom: r.y + r.height });
  };
  for (const e of ['enter-full-screen', 'leave-full-screen', 'enter-html-full-screen', 'leave-html-full-screen', 'focus', 'resize', 'move', 'restore']) win.on(e, apply);
  // The window is still changing size when some of these arrive, and a click into it can come before the focus does.
  win.webContents.on('before-mouse-event', (_, m) => { if (m.type === 'mouseDown') apply(); });
  win.on('blur', free); win.on('minimize', free); win.on('closed', () => { held && clip(null); });
}

module.exports = { holdCursor };

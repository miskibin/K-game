/** Use physical client coordinates directly, including negative monitor origins.
 * Rounding a scaled window edge outwards can leave a pixel on the other screen. */
function clipper(win) {
  if (process.platform !== 'win32') return null;
  try {
    const k = require('koffi'), user = k.load('user32.dll');
    k.struct('GameRect', { left: 'int32_t', top: 'int32_t', right: 'int32_t', bottom: 'int32_t' });
    k.struct('GamePoint', { x: 'int32_t', y: 'int32_t' });
    const bounds = user.func('int __stdcall GetClientRect(uintptr_t hwnd, _Out_ GameRect *rect)');
    const origin = user.func('int __stdcall ClientToScreen(uintptr_t hwnd, _Inout_ GamePoint *point)');
    const clip = user.func('int __stdcall ClipCursor(const GameRect *rect)');
    return (hold) => {
      if (!hold) return clip(null);
      const handle = win.getNativeWindowHandle();
      const hwnd = handle.length === 8 ? handle.readBigUInt64LE() : handle.readUInt32LE();
      const r = {}, p = { x: 0, y: 0 };
      if (!bounds(hwnd, r) || !origin(hwnd, p) || r.right <= 0 || r.bottom <= 0) return false;
      return clip({ left: p.x, top: p.y, right: p.x + r.right, bottom: p.y + r.bottom });
    };
  } catch (e) { console.error('cursor', e.message); return null; }
}

function holdCursor(win, clip = clipper(win)) {
  if (!clip) return;
  let enabled = false, held = false;
  const free = () => { if (held) { clip(false); held = false; } };
  const apply = () => {
    if (!enabled || win.isDestroyed() || !win.isFocused() || !win.isVisible() || win.isMinimized()) return free();
    if (clip(true)) held = true;
    else free();
  };
  const stop = () => { enabled = false; free(); };
  const page = win.webContents;
  page.ipc.on('game:confine-cursor', (event, on) => {
    if (event.senderFrame !== page.mainFrame || typeof on !== 'boolean') return;
    enabled = on;
    apply();
  });
  for (const e of ['enter-full-screen', 'leave-full-screen', 'enter-html-full-screen', 'leave-html-full-screen',
    'focus', 'show', 'resize', 'move', 'restore', 'maximize', 'unmaximize']) win.on(e, apply);
  // Chromium and Windows can clear a clip after capture or a focus change.
  page.on('before-mouse-event', (_, m) => { if (m.type === 'mouseDown' || m.type === 'mouseUp') apply(); });
  for (const e of ['blur', 'minimize', 'hide']) win.on(e, free);
  page.on('did-start-loading', stop);
  page.on('render-process-gone', stop);
  win.on('closed', stop);
}

module.exports = { holdCursor };

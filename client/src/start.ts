import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/latin-ext-600.css';
import '@fontsource-variable/plus-jakarta-sans';
import './style.css';
import { openDemo } from './demo/open.ts';
import { LANG } from './lang.ts';

// The tour has its own terrain caches and crowd. A fresh document in both
// directions keeps it out of matches, saved games and multiplayer rooms.
const params = new URLSearchParams(location.search);
if (params.has('demo') && !params.has('r')) {
  document.documentElement.lang = LANG;
  void openDemo();
} else void import('./main.ts');

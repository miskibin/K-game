import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/latin-ext-600.css';
import '@fontsource-variable/plus-jakarta-sans';
import './style.css';
import { btn, el } from './dom.ts';
import { LANG, tr } from './lang.ts';

// The tour has its own terrain caches and crowd. A fresh document in both
// directions keeps it out of matches, saved games and multiplayer rooms.
const params = new URLSearchParams(location.search);
if (params.has('demo') && !params.has('r')) {
  document.documentElement.lang = LANG;
  const leave = () => location.replace(location.pathname);
  const loading = el('div', { class: 'veil on', role: 'status' }, tr('Wczytywanie mapy demo…'));
  document.body.append(loading);
  addEventListener('keydown', (event) => { if (event.code === 'Escape') leave(); });
  import('./demo/tour.ts').then(({ tour }) => {
    tour(leave);
    loading.remove();
  }).catch((error) => {
    console.error(error);
    loading.replaceChildren(tr('Nie udało się otworzyć mapy demo.'), btn(tr('Wróć do menu'), leave));
  });
} else void import('./main.ts');

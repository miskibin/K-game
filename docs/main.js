const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);

const words = {
  title: ['Strategia czasu rzeczywistego', 'Real-time strategy'],
  about: ['O grze', 'The game'],
  gallery: ['Galeria', 'Gallery'],
  how: ['Jak zagrać', 'How to play'],
  play: ['Zagraj', 'Play now'],
  cta: ['Zagraj w przeglądarce', 'Play in browser'],
  pitch: [
    'Zbuduj twierdzę, poprowadź armię i chroń swojego króla. W tej krainie przetrwa tylko jedna korona.',
    'Build your keep, lead your army and protect your king. Only one crown can survive.',
  ],
  meta: ['2–4 graczy ◆ Online lub z botami ◆ Za darmo', '2–4 players ◆ Online or with bots ◆ Free to play'],
  discover: ['Poznaj grę', 'Explore the game'],
  genre: ['Strategia czasu rzeczywistego', 'Real-time strategy'],
  game: ['Od wioski do twierdzy', 'From village to fortress'],
  frames: ['Kadry z gry', 'In-game screenshots'],
  start: ['Pierwsza potyczka', 'First skirmish'],
  next: ['Następny kadr', 'Next image'],
  prev: ['Poprzedni kadr', 'Previous image'],
  expand: ['Powiększ obraz', 'Expand image'],
  close: ['Zamknij', 'Close'],
};
const chapters = [
  [
    'orchards',
    ['Skróć drogę do spichlerza', 'Keep the granary close'],
    [
      'Zanim zwerbujesz pierwszego rycerza, ktoś musi upiec chleb. Postaw młyn i piekarnię blisko pól, żeby ludzie spędzali mniej czasu w drodze.',
      'Before you can recruit a knight, someone has to bake bread. Place the mill and bakery near your fields so your villagers spend less time on the road.',
    ],
  ],
  [
    'night',
    ['Obsadź mury', 'Man the walls'],
    [
      'Zanim zapadnie zmrok, wyślij łuczników na mury. Gdy pod bramą pojawi się taran, zdecyduj, czy wysłać jazdę poza bezpieczne fortyfikacje.',
      'Get archers onto the walls before dusk. When a battering ram reaches your gate, decide whether to risk sending the cavalry outside.',
    ],
  ],
  [
    'clash',
    ['Przełam szyk', 'Break their ranks'],
    [
      'Husaria potrafi rozbić łuczników jednym uderzeniem. Jeśli przeciwnik osłoni ich włócznikami, poprowadź szarżę z flanki.',
      'A cavalry charge can scatter a line of archers. If your rival screens them with spearmen, swing around the flank.',
    ],
  ],
  [
    'market',
    ['Zdobądź sojusznika', 'Find an ally'],
    [
      'Zagraj ze znajomym przeciw dwóm botom. Zobaczycie tę samą mapę, przejdziecie przez swoje bramy i razem odniesiecie zwycięstwo.',
      'Team up with a friend against two bots. Share vision, march through each other’s gates and win together.',
    ],
  ],
];
const questions = [
  [
    ['Jak zacząć grę solo?', 'How do I play solo?'],
    [
      'Otwórz grę i wybierz „Szybka potyczka”. Po przerwie serwer może potrzebować około minuty na uruchomienie.',
      'Open the game and choose “Quick skirmish”. The server may take a minute to wake up. Select “English” in the main menu to switch languages.',
    ],
  ],
  [
    ['Jak zaprosić znajomych?', 'How do I invite friends?'],
    [
      'Wybierz „Zagraj ze znajomymi” i prześlij znajomym link do pokoju. Ustalcie drużyny przed startem. Wolne miejsca możecie oddać botom.',
      'Select “Play with friends” and share the room link. Pick your teams before the match starts and fill any spare seats with bots.',
    ],
  ],
  [
    ['Co zbudować najpierw?', 'What should I build first?'],
    [
      'Spichlerz, skład i pierwsza chata drwala są darmowe. Potem przydadzą się farma, młyn i piekarnia. Gdy zabraknie rąk do pracy, sprawdź racje i podatki w zamku pod klawiszem H.',
      'Start with a granary, a storehouse and your first woodcutter’s hut. All three are free. Add a farm, mill and bakery. If workers are scarce, press H to check rations and taxes.',
    ],
  ],
  [
    ['Jak zwiedzić Koronne Wzgórze?', 'How do I explore Crown Hill?'],
    [
      'W menu gry wybierz „Otwórz mapę demo”. Klawisze 1–9 przenoszą do gotowych ujęć. Użyj WASD do lotu, Q i E do zmiany wysokości, a kółka myszy do zbliżeń. O ukrywa panel, Esc wraca do menu.',
      'Choose “Open demo map” from the game menu. Press 1–9 to jump between views. Fly with WASD, change altitude with Q and E and zoom with the mouse wheel. O hides the controls. Esc returns to the menu.',
    ],
  ],
  [
    ['Jak zrobić takie ujęcia?', 'How can I take screenshots?'],
    [
      'W ustawieniach wybierz jakość Ultra. W partii z botami naciśnij klawisz pod Esc, a następnie O, żeby ukryć podpowiedzi. Poruszaj kamerą za pomocą WASD, zmieniaj wysokość klawiszami Q i E. Klawisz P zatrzymuje grę.',
      'Select Ultra in settings. In a bot match, press the key below Esc, then O to hide the hints. Fly with WASD, change altitude with Q and E, and pause with P.',
    ],
  ],
];
const filters = [
  ['Wszystkie', 'All'],
  ['Osady', 'Towns'],
  ['Armie', 'Armies'],
  ['Krainy', 'Lands'],
];
const shots = {
  citadel: [0, 'Ilustracja promocyjna', 'Cover artwork'],
  'crown-hill': [1, 'Koronne Wzgórze', 'Crown Hill'],
  stag: [3, 'Na skraju sadu', 'At the orchard'],
  hussars: [2, 'Husaria przed bramą', 'Hussars at the gate'],
  miller: [1, 'W drodze do młyna', 'On the way to the mill'],
  riverside: [1, 'Baszty o zmierzchu', 'The towers at dusk'],
  blossom: [3, 'Wiśniowa Rzeka', 'Cherry River'],
  market: [1, 'Na rynku', 'Market square'],
  clash: [2, 'Starcie armii', 'Clash of armies'],
  orchards: [1, 'Sady pod zamkiem', 'The castle orchards'],
  fountain: [3, 'Jamnik przy fontannie', 'Dachshund by the fountain'],
  stronghold: [1, 'Cytadela', 'The citadel'],
  winter: [3, 'Śnieżne pogranicze', 'Snowbound frontier'],
  night: [1, 'Nocna straż', 'Night watch'],
  orchard: [1, 'Sad pod murami', 'The orchard by the walls'],
  pond: [1, 'Na rybach', 'Gone fishing'],
  bridge: [3, 'Przeprawa', 'The crossing'],
  harvest: [1, 'Czas żniw', 'Harvest time'],
  snowtown: [1, 'Czerwona twierdza', 'The red fortress'],
  wolves: [3, 'Wilki wśród wiśni', 'Wolves among the cherry trees'],
  village: [1, 'Wioska przy polach', 'Village by the fields'],
  melee: [2, 'W ogniu walki', 'In the thick of battle'],
};
const featured = ['crown-hill', 'stag', 'hussars', 'riverside', 'citadel'];
const src = (id) => 'images/' + id + '.webp';
let lang = 1,
  current = 0,
  chapter = 0,
  filter = 0,
  viewing,
  collection;
try {
  if (localStorage.getItem('one-crown-left.language') === 'pl') lang = 0;
} catch {}
const tr = (pair) => pair[lang];
const label = (id) => shots[id][1 + lang];
const gallery = () => Object.keys(shots).filter((id) => id !== 'citadel' && (!filter || filter === shots[id][0]));
const dialog = $('dialog');
function button(container, title, action, selected) {
  const b = document.createElement('button');
  b.textContent = title;
  b.onclick = action;
  if (selected !== undefined) b.setAttribute('aria-pressed', selected);
  container.append(b);
  return b;
}
function picture(id) {
  const img = new Image();
  img.loading = 'lazy';
  img.alt = '';
  img.src = 'thumbs/' + id + '.webp';
  return img;
}
function slide(index) {
  current = (index + featured.length) % featured.length;
  const id = featured[current];
  $('#scene').dataset.view = id;
  $('#scene').src = src(id);
  $('#scene').alt = label(id);
  $$('#thumbs button').forEach((b, i) => b.setAttribute('aria-pressed', i === current));
}
function show(id, list) {
  viewing = id;
  collection = list;
  $('#large').src = src(id);
  $('#large').alt = label(id);
  $('#caption').textContent = label(id) + '  ·  ' + (list.indexOf(id) + 1) + ' / ' + list.length;
  if (!dialog.open) dialog.showModal();
}
function move(step) {
  if (!dialog.open) return slide(current + step);
  const pos = (collection.indexOf(viewing) + step + collection.length) % collection.length;
  show(collection[pos], collection);
}
function choose(next) {
  chapter = next;
  $$('#chapters button').forEach((b, i) => {
    b.setAttribute('aria-expanded', chapter === i);
    b.nextElementSibling.hidden = chapter !== i;
  });
  const id = chapters[next][0];
  $('.feature img').src = src(id);
  $('.feature img').alt = label(id);
  $('.feature').onclick = () =>
    show(
      id,
      chapters.map((item) => item[0]),
    );
}
function tiles(next) {
  filter = next;
  $$('#filters button').forEach((b, i) => b.setAttribute('aria-pressed', filter === i));
  const grid = $('#grid');
  grid.replaceChildren();
  const list = gallery();
  list.forEach((id) => {
    const b = button(grid, '', () => show(id, list));
    const caption = document.createElement('span');
    caption.textContent = label(id);
    b.append(picture(id), caption);
  });
}
function render() {
  document.documentElement.lang = lang ? 'en' : 'pl';
  document.title = 'One Crown Left — ' + tr(words.title);
  $('#language span').textContent = lang ? 'PL' : 'EN';
  $('#language').setAttribute('aria-label', lang ? 'Polski' : 'English');
  $$('[data-t]').forEach((el) => (el.textContent = tr(words[el.dataset.t])));
  $('.meta').innerHTML = tr(words.meta).replaceAll('◆', '<b>◆</b>');
  for (const name of ['prev', 'next', 'expand', 'close']) {
    $$('.' + name).forEach((b) => b.setAttribute('aria-label', tr(words[name])));
  }
  for (const id of ['thumbs', 'chapters', 'filters', 'faq']) $('#' + id).replaceChildren();
  featured.forEach((id, i) => {
    const b = button($('#thumbs'), '', () => slide(i));
    b.setAttribute('aria-label', label(id));
    b.append(picture(id));
  });
  slide(current);
  chapters.forEach(([, title, info], i) => {
    button($('#chapters'), tr(title), () => choose(i));
    const p = document.createElement('p');
    p.textContent = tr(info);
    $('#chapters').append(p);
  });
  choose(chapter);
  filters.forEach((title, i) => button($('#filters'), tr(title), () => tiles(i)));
  tiles(filter);
  questions.forEach(([q, a], i) => {
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    const p = document.createElement('p');
    summary.textContent = tr(q);
    p.textContent = tr(a);
    details.append(summary, p);
    details.open = i === 0;
    $('#faq').append(details);
  });
}
$('#language').onclick = () => {
  lang = 1 - lang;
  try {
    localStorage.setItem('one-crown-left.language', lang ? 'en' : 'pl');
  } catch {}
  render();
};
$('.expand').onclick = () => show(featured[current], featured);
$$('.next').forEach((b) => (b.onclick = () => move(1)));
$$('.prev').forEach((b) => (b.onclick = () => move(-1)));
$('.close').onclick = () => dialog.close();
dialog.onclick = (e) => {
  if (e.target === dialog || e.target === $('.viewer')) dialog.close();
};
function menu(open) {
  $('nav').classList.toggle('open', open);
  $('#menu').setAttribute('aria-expanded', open);
}
$('#menu').onclick = () => menu(!$('nav').classList.contains('open'));
$('nav').onclick = () => menu(false);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') menu(false);
  if (!dialog.open && !e.target.closest('#home')) return;
  if (e.key === 'ArrowRight') move(1);
  if (e.key === 'ArrowLeft') move(-1);
});
for (const surface of [$('#home'), dialog]) {
  let start;
  surface.addEventListener('touchstart', (e) => (start = e.touches.length === 1 ? e.touches[0] : null), {
    passive: true,
  });
  surface.addEventListener('touchend', (e) => {
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.clientX;
    const dy = e.changedTouches[0].clientY - start.clientY;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx < 0 ? 1 : -1);
    start = null;
  });
}
render();

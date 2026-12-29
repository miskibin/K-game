import { btn, el } from '../dom.ts';
import { tr } from '../lang.ts';
import hill from '../../../docs/images/crown-hill.webp';
import fountain from '../../../docs/images/fountain.webp';
import mill from '../../../docs/images/miller.webp';
import stag from '../../../docs/images/stag.webp';

export async function openDemo() {
  const leave = () => location.replace(location.pathname);
  const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
  const preview = el('img', { class: 'demo-preview', src: hill, alt: tr('Koronne Wzgórze') });
  const status = el('span', {}, tr('Wczytywanie mapy demo…'));
  const back = btn(tr('Wróć do menu'), leave);
  const panel = el('div', { class: 'veil on demo-status', role: 'status' }, status, back);
  document.body.append(preview, panel);
  addEventListener('keydown', event => { if (event.code === 'Escape') leave(); });

  let failed = false;
  function fallback(reason: string) {
    if (failed) return;
    failed = true;
    document.querySelector('.tour')?.remove();
    const images = [[hill, tr('Koronne Wzgórze')], [fountain, tr('Przy fontannie')],
      [mill, tr('W drodze do młyna')], [stag, tr('Na skraju sadu')]];
    let index = 0;
    const label = el('span', {}, images[0][1]);
    function change(n: number) {
      index = (index + n + images.length) % images.length;
      const [src, name] = images[index];
      preview.setAttribute('src', src);
      preview.setAttribute('alt', name);
      label.textContent = name;
    }
    const retry = () => {
      const url = new URL(location.href);
      url.searchParams.set('safe', '1');
      location.replace(url);
    };
    status.textContent = reason;
    panel.replaceChildren(status, el('div', {},
      btn('‹', () => change(-1), '', { 'aria-label': tr('Poprzednie ujęcie') }), label,
      btn('›', () => change(1), '', { 'aria-label': tr('Następne ujęcie') })),
      el('div', {}, btn(tr('Spróbuj w 3D na niskich ustawieniach'), retry), back));
    document.body.append(preview, panel);
  }

  canvas.addEventListener('webglcontextlost', () => fallback(tr('Utracono połączenie z kartą graficzną. Pokazujemy zdjęcia z gry.')));
  try {
    const { tour } = await import('./tour.ts');
    if (!failed) await tour(leave, canvas, message => { status.textContent = message; });
    if (!failed) { panel.remove(); preview.remove(); }
  } catch (error) {
    console.error(error);
    const webgl = error instanceof Error && /WebGL context/i.test(error.message);
    fallback(webgl ? tr('Brak WebGL 2. Włącz akcelerację sprzętową i uruchom przeglądarkę ponownie. Teraz oglądasz zdjęcia z gry.')
      : tr('Nie udało się otworzyć mapy demo.') + ' ' + tr('Pokazujemy zdjęcia z gry.'));
  }
}

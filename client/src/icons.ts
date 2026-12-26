import type { Goods, Role } from '../../shared/types.ts';
const svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`, ic = (k: string) => `<b class="ic ${k}" aria-hidden="true"></b>`;
/** Coloured icons are drawn by `world/portraits.ts` from the models of the game; here is only their markup. */
export const ICON: Record<Goods | Role | 'unknown' | 'food' | 'wood' | 'crown' | 'shield' | 'up' | 'fight' | 'eye' | 'flag' | 'sun' | 'rain' | 'fog' | 'storm' | 'pennant' | 'pause' | 'play' | 'menu' | 'chest' | 'fort' | 'might' | 'swift' | 'sight' | 'full' | 'flee' | 'raze' | 'stone' | 'flour' | 'bread' | 'iron' | 'arms' | 'scroll', string> = {
  bowyer:ic('bowyer'), shieldmaker:ic('shieldmaker'), armorer:ic('armorer'), engineer:ic('engineer'), bows:ic('bows'), shields:ic('shields'), armor:ic('armor'), gears:ic('gears'),
  orchard:ic('orchard'),hopyard:ic('hopyard'),brewery:ic('brewery'),inn:ic('inn'),market:ic('market'),
  gold:svg('<circle cx="12" cy="12" r="10" fill="#db8531"/><circle cx="12" cy="11" r="8" fill="#ffdb63" stroke="#fff195"/><path d="M12 5l4 6-4 6-4-6z" fill="#cb7223"/>'),
  apples:svg('<path fill="#f06439" d="M12 7C1 1 1 19 9 22l3-1 3 1c8-3 8-21-3-15"/><path fill="#9abb40" d="M12 7Q11 1 19 1Q18 7 12 7"/><path stroke="#ffb584" stroke-width="2" d="M7 10l-1 4"/>'),
  hops:svg('<path fill="#829e36" d="M12 1C-5 11 11 20 12 23 14 20 28 11 12 1"/><path fill="none" stroke="#e0e980" stroke-width="2" d="M6 9l6 5 6-5M7 15l5 4 5-4M9 5l3 3 3-3"/>'),
  ale:svg('<path d="M13 8h7v10h-7" fill="none" stroke="#d6943f" stroke-width="3"/><rect x="3" y="6" width="13" height="16" rx="3" fill="#efa83b"/><path stroke="#ffdf90" stroke-width="2" d="M7 10v9m5-9v9"/><path fill="#fff5d5" d="M3 9Q0 3 5 4Q6 0 11 3Q19 2 16 9"/>'),
  spear: ic('spear'), rider: ic('rider'), shaft: ic('shaft'), smithy: ic('smithy'), iron: ic('iron'), arms: ic('arms'), archer: ic('archer'), bomber: ic('bomber'), hut: ic('hut'), farm: ic('farm'), quarry: ic('quarry'), mill: ic('mill'), bakery: ic('bakery'), playground: ic('playground'), dog: ic('dog'), flour: ic('flour'), scroll: ic('scroll'), bread: ic('bread'), stone: ic('stone'),
  gate: ic('gate'), barracks: ic('barracks'), cottage: ic('cottage'), house: ic('house'), lair: ic('lair'), ram: ic('ram'), catapult: ic('catapult'), raze: ic('raze'),
  king: ic('king'), knight: ic('knight'), templar: ic('templar'), thief: ic('thief'), witch: ic('witch'), peasant: ic('peasant'), tower: ic('tower'), wall: ic('wall'), trap: ic('trap'), wolf: ic('wolf'), troll: ic('troll'), chest: ic('chest'), fort: ic('fort'), might: ic('might'), swift: ic('swift'), sight: ic('sight'), unknown: ic('unknown'),
  food: ic('food'), wood: ic('wood'), crown: ic('crown'), shield: ic('shield'), up: ic('up'), fight: ic('fight'), eye: ic('eye'), flag: ic('flag'), sun: ic('sun'), rain: ic('rain'), fog: ic('fog'), storm: ic('storm'),
  pennant: svg('<path d="M4 2h2v20H4zM7.500 3.500c4-1.500 6.500 2 13 0V13c-6.500 2-9-1.500-13 0z"/>'),
  play: svg('<path d="M6 3l15 9-15 9z"/>'),
  pause: svg('<path d="M5 4h5v16H5zM14 4h5v16h-5z"/>'),
  menu: svg('<path d="M4 6h16v2.200H4zM4 11h16v2.200H4zM4 16h16v2.200H4z"/>'),
  full: svg('<path d="M3 3h7v2.500H5.500V10H3zm11 0h7v7h-2.500V5.500H14zM3 14h2.500v4.500H10V21H3zm15.500 0H21v7h-7v-2.500h4.500z"/>'),
  flee: svg('<path d="M10 4 2.500 11.500 10 19v-4.700h4.500a3.700 3.700 0 0 1 3.700 3.700v2h3.300v-2a7 7 0 0 0-7-7H10z"/>'),
};

import { glyph } from './glyphs.ts';
import type { Goods, Role } from '../../shared/types.ts';
const svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`, ic = (k: string) => `<b class="ic ${k}" aria-hidden="true"></b>`;
/** Icons are drawn in `glyphs.ts`; the hoods, beasts and weather are still small renders of models, made by `world/portraits.ts`. */
export const ICON: Record<Goods | Role | 'people' | 'village' | 'unknown' | 'food' | 'wood' | 'crown' | 'shield' | 'up' | 'fight' | 'eye' | 'flag' | 'sun' | 'rain' | 'fog' | 'storm' | 'pennant' | 'pause' | 'play' | 'menu' | 'chest' | 'fort' | 'might' | 'swift' | 'sight' | 'full' | 'flee' | 'raze' | 'stone' | 'flour' | 'bread' | 'iron' | 'arms' | 'plan' | 'scroll', string> = {
  plan: svg('<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="6" r="3"/><path d="M12 1v2M10.5 9 4 22M13.5 9 20 22M3 13q9 10 18 0"/></g>'),
  orchard: glyph('orchard'),hopyard: glyph('hopyard'),brewery: glyph('brewery'),inn: glyph('inn'),market: glyph('market'),
  gold: glyph('gold'),
  apples: glyph('apples'),
  hops: glyph('hops'),
  ale: glyph('ale'),
  spear: glyph('spear'), rider: glyph('rider'), shaft: glyph('shaft'), smithy: glyph('smithy'), iron: glyph('iron'), arms: glyph('arms'), archer: glyph('archer'), bomber: glyph('bomber'), hut: glyph('hut'), farm: glyph('farm'), quarry: glyph('quarry'), mill: glyph('mill'), bakery: glyph('bakery'), well: glyph('well'), playground: glyph('playground'), dogrun: glyph('dogrun'), dogpond: glyph('dogpond'), dog: glyph('dog'), flour: glyph('flour'), scroll: glyph('scroll'), bread: glyph('bread'), stone: glyph('stone'),
  gate: glyph('gate'), barracks: glyph('barracks'), cottage: glyph('cottage'), house: ic('house'), lair: ic('lair'), ram: glyph('ram'), catapult: glyph('catapult'), raze: glyph('raze'),
  king: glyph('king'), knight: glyph('knight'), templar: glyph('templar'), medic: glyph('medic'), thief: ic('thief'), witch: ic('witch'), peasant: glyph('peasant'), tower: glyph('tower'), wall: glyph('wall'), trap: glyph('trap'), wolf: ic('wolf'), troll: ic('troll'), chest: ic('chest'), fort: glyph('fort'), might: ic('might'), swift: ic('swift'), sight: ic('sight'), unknown: ic('unknown'),
  food: glyph('food'), wood: glyph('wood'), crown: glyph('crown'), shield: glyph('shield'), up: glyph('up'), fight: glyph('fight'), eye: ic('eye'), flag: glyph('flag'), sun: ic('sun'), rain: ic('rain'), fog: ic('fog'), storm: ic('storm'),
  barn: glyph('barn'), depot: glyph('depot'), armory: glyph('armory'), bowyer: glyph('bowyer'), shieldmaker: glyph('shieldmaker'), armorer: glyph('armorer'), engineer: glyph('engineer'), bows: glyph('bows'), shields: glyph('shields'), armor: glyph('armor'), gears: glyph('gears'),
  people: glyph('people'), village: glyph('village'),
  pennant: svg('<path d="M4 2h2v20H4zM7.500 3.500c4-1.500 6.500 2 13 0V13c-6.500 2-9-1.500-13 0z"/>'),
  play: svg('<path d="M6 3l15 9-15 9z"/>'),
  pause: svg('<path d="M5 4h5v16H5zM14 4h5v16h-5z"/>'),
  menu: svg('<path d="M4 6h16v2.200H4zM4 11h16v2.200H4zM4 16h16v2.200H4z"/>'),
  full: svg('<path d="M3 3h7v2.500H5.500V10H3zm11 0h7v7h-2.500V5.500H14zM3 14h2.500v4.500H10V21H3zm15.500 0H21v7h-7v-2.500h4.500z"/>'),
  flee: svg('<path d="M10 4 2.500 11.500 10 19v-4.700h4.500a3.700 3.700 0 0 1 3.700 3.700v2h3.300v-2a7 7 0 0 0-7-7H10z"/>'),
};

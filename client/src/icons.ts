import type { Role } from '../../shared/types.ts';
const svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`, ic = (k: string) => `<b class="ic ${k}" aria-hidden="true"></b>`;
/** Coloured icons are drawn by `world/portraits.ts` from the models of the game; here is only their markup. */
export const ICON: Record<Role | 'unknown' | 'food' | 'wood' | 'crown' | 'shield' | 'up' | 'fight' | 'eye' | 'flag' | 'sun' | 'rain' | 'fog' | 'storm' | 'pennant' | 'pause' | 'play' | 'menu' | 'chest' | 'fort' | 'might' | 'swift' | 'sight' | 'full' | 'flee' | 'raze' | 'stone' | 'flour' | 'bread' | 'iron' | 'arms' | 'scroll', string> = {
  spear: ic('spear'), rider: ic('rider'), shaft: ic('shaft'), smithy: ic('smithy'), iron: ic('iron'), arms: ic('arms'), archer: ic('archer'), bomber: ic('bomber'), hut: ic('hut'), farm: ic('farm'), quarry: ic('quarry'), mill: ic('mill'), bakery: ic('bakery'), flour: ic('flour'), scroll: ic('scroll'), bread: ic('bread'), stone: ic('stone'),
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

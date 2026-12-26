import { CHOICE, type MapId } from '../shared/map.ts';
import { castleStyle } from '../shared/warlord.ts';
import type { Lord, Side, Skill } from '../shared/types.ts';

const rulers: Lord[] = ['baron','gromislaw','hrabina'];

/** Keep the terrain seed fixed within a block. Crossed trials also rotate the four
 * castle plans independently, preserving one of each plan at the table. */
export function rotation(teams: number[], land: MapId | undefined, cross: boolean, lords: Lord[], skills: Skill[]) {
  const size = teams.length, maps = CHOICE[size > 2 ? 1 : 0], map = land ?? maps[0];
  if (![2,3,4].includes(size) || teams.some((t,i)=>t!==i) || !maps.includes(map))
    throw Error('Use 01, 012 or 0123 with a compatible stronghold map: '+maps.join(', '));
  if (cross && size !== 4) throw Error('--cross requires four independent castle plans (0123)');
  if (lords.length > size || skills.length > size || lords.some(l=>l && !rulers.includes(l)) ||
    skills.some(k=>k && !['normal','easy','hard'].includes(k))) throw Error('Invalid lineup or skill');
  const block = size * (cross ? size : 1);
  function trial(index: number, from: number) {
    const group = Math.floor(index/block), g = from + group;
    const slot = (q:number) => (q + index%size)%size;
    const lineup = teams.map(q => lords[slot(q)] || rulers[slot(q)===3 ? group%3 : slot(q)]);
    const levels = teams.map(q => skills[slot(q)] || 'normal');
    const planSeed = g + 1 + Math.floor(index%block/size);
    const styles = size===4 ? teams.map(q=>castleStyle(q as Side,size,planSeed)) : [];
    return { g, lineup, levels, planSeed, styles };
  }
  return { map, block, trial };
}

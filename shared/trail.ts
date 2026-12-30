import type { MapId } from './map.ts';
import type { Goods, Lord, Skill } from './types.ts';

/** How hard the whole trail is. Each of the three has a progress of its own. */
export const GRADES = ['easy', 'normal', 'hard'] as const;
export type Grade = (typeof GRADES)[number];
export interface Foe { lord: Lord; /** For each grade. */ skill: Record<Grade, Skill> }
/** One skirmish: a fixed match against lords who are waiting there. The player always sits in the first castle, and all the others are allies against him. */
export interface Stage {
  id: string; map: MapId; foes: Foe[];
  /** What the player owns at the start instead of the usual, for each grade. What is not named stays as it is. */
  mine?: Partial<Record<Grade, Partial<Record<Goods, number>>>>;
  /** The same for the lords. */
  theirs?: Partial<Record<Grade, Partial<Record<Goods, number>>>>;
  /** Seconds before any of the lords sets out against the player. */
  calm: Record<Grade, number>;
  /** Lords who fight at the player's side. */
  allies?: Foe[];
  /** The player may dig no stone and his ally no iron, so each has to trade with the other. */
  split?: true;
  /** Seconds at the start in which no kingdom may harm another. */
  armistice?: Record<Grade, number>;
  /** Which chapter of the trail this is, counted from 0. */
  chapter?: 1;
  /** What the land gives in plenty and what it lacks, for the page. */
  rich: Goods[]; poor: Goods[];
}
const grow = (easy: Skill, normal: Skill, hard: Skill): Record<Grade, Skill> => ({ easy, normal, hard });
/** The first chapter: from a quiet valley with one loud neighbour to a castle on a height that nobody has taken yet. */
export const TRAIL: Stage[] = [
  { id: 'ford', map: 'cherry', calm: { easy: 240, normal: 60, hard: 0 }, foes: [{ lord: 'gromislaw', skill: grow('easy', 'easy', 'normal') }], rich: ['wood', 'stone'], poor: ['iron'],
    mine: { easy: { wood: 220, stone: 60, food: 120, arms: 5 }, normal: { arms: 4, wood: 150 } } },
  { id: 'bog', map: 'fen', calm: { easy: 240, normal: 120, hard: 0 }, foes: [{ lord: 'baron', skill: grow('easy', 'normal', 'hard') }], rich: ['iron', 'food'], poor: ['stone', 'wood'],
    mine: { easy: { wood: 220, stone: 60, food: 120 }, normal: { wood: 150, stone: 40 } } },
  { id: 'pass', map: 'pass', calm: { easy: 300, normal: 60, hard: 60 }, foes: [{ lord: 'gromislaw', skill: grow('easy', 'easy', 'normal') }], rich: ['wood'], poor: ['stone'],
    mine: { easy: { wood: 200, stone: 80, food: 120 }, normal: { wood: 140, stone: 60 } }, theirs: { normal: { arms: 5, wood: 150 }, hard: { arms: 5 } } },
  { id: 'wells', map: 'wells', calm: { easy: 600, normal: 420, hard: 240 }, foes: [{ lord: 'gromislaw', skill: grow('easy', 'easy', 'normal') }, { lord: 'baron', skill: grow('easy', 'easy', 'normal') }], rich: ['stone'], poor: ['wood'],
    mine: { easy: { wood: 300, stone: 160, food: 200, bread: 100, arms: 10 }, normal: { wood: 240, stone: 100, food: 140, bread: 80, arms: 8 }, hard: { wood: 180, stone: 80, food: 100, arms: 6 } } },
  { id: 'height', map: 'gorge', calm: { easy: 120, normal: 0, hard: 0 }, foes: [{ lord: 'hrabina', skill: grow('easy', 'normal', 'hard') }], rich: ['stone'], poor: ['wood'],
    mine: { easy: { wood: 240, stone: 100, food: 140, arms: 8 }, normal: { wood: 180, stone: 80, arms: 5 } }, theirs: { hard: { wood: 200, stone: 100, arms: 8 } } },
  // The second chapter: allies, armistices and lands the first one never saw.
  { id: 'nests', map: 'eagles', chapter: 1, calm: { easy: 240, normal: 90, hard: 0 }, foes: [{ lord: 'hrabina', skill: grow('easy', 'normal', 'hard') }], rich: ['stone'], poor: ['wood'],
    mine: { easy: { wood: 260, stone: 120, food: 140, arms: 8 }, normal: { wood: 180, stone: 80, arms: 5 } } },
  { id: 'river', map: 'realm', chapter: 1, armistice: { easy: 600, normal: 480, hard: 360 }, calm: { easy: 720, normal: 480, hard: 360 }, foes: [{ lord: 'baron', skill: grow('easy', 'normal', 'hard') }], rich: ['wood', 'food'], poor: [],
    mine: { easy: { wood: 220, stone: 60, food: 120 } }, theirs: { normal: { wood: 260, stone: 140, food: 160, arms: 8 }, hard: { wood: 340, stone: 200, food: 200, arms: 14 } } },
  { id: 'market', map: 'market', chapter: 1, split: true, calm: { easy: 420, normal: 240, hard: 120 }, allies: [{ lord: 'baron', skill: grow('normal', 'normal', 'normal') }],
    foes: [{ lord: 'gromislaw', skill: grow('easy', 'normal', 'hard') }, { lord: 'hrabina', skill: grow('easy', 'easy', 'normal') }], rich: ['iron'], poor: ['stone'],
    mine: { easy: { wood: 240, stone: 60, iron: 30, food: 140, arms: 8 }, normal: { wood: 160, stone: 30, iron: 20, arms: 4 }, hard: { stone: 20, iron: 10 } } },
  { id: 'bells', map: 'bells', chapter: 1, armistice: { easy: 600, normal: 480, hard: 420 }, calm: { easy: 900, normal: 600, hard: 480 }, allies: [{ lord: 'hrabina', skill: grow('normal', 'normal', 'easy') }],
    foes: [{ lord: 'gromislaw', skill: grow('easy', 'easy', 'normal') }, { lord: 'baron', skill: grow('easy', 'normal', 'hard') }], rich: ['stone'], poor: ['wood'],
    mine: { easy: { wood: 320, stone: 160, food: 200, bread: 100, arms: 10 }, normal: { wood: 240, stone: 100, food: 140, bread: 80, arms: 6 }, hard: { wood: 180, stone: 80, food: 100 } } },
];
export interface Trek { stage: number; grade: Grade }
export const isTrek = (t: unknown): t is Trek => { const q = t as Trek | null; return !!q && Number.isInteger(q.stage) && q.stage >= 0 && q.stage < TRAIL.length && GRADES.includes(q.grade); };

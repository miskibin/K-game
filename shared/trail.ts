import type { Deed } from './deeds.ts';
import type { MapId } from './map.ts';
import type { Goods, Lord, Role, Skill } from './types.ts';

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
  /** What wins this skirmish besides the fall of the lords. Without it only that counts. */
  deed?: Record<Grade, Deed>;
  /** Soldiers who stand ready at the player's side from the start. */
  army?: Record<Grade, Role[]>;
  /** How much of his castle the lord has built already, whether it is of stone, and who guards it and his villages. */
  castle?: Record<Grade, { steps: number; stone: boolean; army: Role[]; /** Guards in each village he holds: all but the one closest to the player. Those farther away have more. */ posts: number }>;
  /** Which chapter of the trail this is, counted from 0. */
  chapter?: 1;
  /** What the land gives in plenty and what it lacks, for the page. */
  rich: Goods[]; poor: Goods[];
}
const grade = <T>(easy: T, normal: T, hard: T): Record<Grade, T> => ({ easy, normal, hard }), grow = grade<Skill>, men = (role: Role, n: number): Role[] => Array.from({ length: n }, () => role);
/** A lord who never sets out. A number, so that a saved match keeps it. */
const NEVER = 1e6;
/** Who joins the march in the first village freed, in the second, and so on. */
const BANDS: readonly (readonly Role[])[] = [[...men('spear', 4), ...men('archer', 2)], [...men('knight', 3), 'ram'], [...men('archer', 4), 'medic'], men('rider', 4), [...men('spear', 4), 'catapult'], [...men('knight', 3), 'templar'], [...men('bomber', 3), ...men('archer', 2)], [...men('templar', 2), 'ram']];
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
  // The second chapter: four skirmishes, and each is won in a way of its own. See `deeds.ts`.
  // To hold out: three roads lead up to the eyrie, and every wave of beasts takes one of them.
  { id: 'night', map: 'eagles', chapter: 1, calm: grade(NEVER, NEVER, NEVER), foes: [{ lord: 'hrabina', skill: grow('easy', 'easy', 'easy') }], rich: ['stone'], poor: ['wood'],
    mine: { easy: { wood: 320, stone: 160, food: 180, bread: 110, arms: 10 }, normal: { wood: 260, stone: 120, food: 140, bread: 80, arms: 7 }, hard: { wood: 200, stone: 80, food: 100, arms: 5 } },
    deed: grade<Deed>(
      { t: 'night', until: 780, waves: [[200, 4, 0], [320, 7, 0], [440, 10, 0], [550, 12, 1], [660, 18, 2]] },
      { t: 'night', until: 900, waves: [[180, 6, 0], [290, 10, 0], [400, 15, 1], [510, 22, 2], [620, 22, 2], [740, 26, 3]] },
      { t: 'night', until: 1020, waves: [[160, 8, 0], [260, 14, 0], [360, 20, 1], [460, 28, 2], [570, 36, 4], [690, 46, 6], [820, 60, 9]] }) },
  // To march: an army without a home, villages that join it, and a castle that stands from the start.
  { id: 'march', map: 'realm', chapter: 1, calm: grade(NEVER, NEVER, NEVER), foes: [{ lord: 'baron', skill: grow('easy', 'easy', 'normal') }], rich: [], poor: ['food', 'wood', 'stone', 'iron'],
    army: grade<Role[]>([...men('knight', 5), ...men('spear', 7), ...men('archer', 7), 'medic', 'ram', 'ram'], [...men('knight', 4), ...men('spear', 6), ...men('archer', 6), 'medic', 'ram'], [...men('knight', 3), ...men('spear', 5), ...men('archer', 5), 'medic', 'ram']),
    castle: grade({ steps: 30, stone: false, army: [...men('spear', 6), ...men('archer', 6)], posts: 2 }, { steps: 40, stone: true, army: [...men('spear', 10), ...men('archer', 8), ...men('knight', 4)], posts: 3 }, { steps: 52, stone: true, army: [...men('spear', 11), ...men('archer', 11), ...men('knight', 7), ...men('templar', 1)], posts: 4 }),
    deed: grade<Deed>({ t: 'march', until: 1080, bands: BANDS }, { t: 'march', until: 900, bands: BANDS }, { t: 'march', until: 840, bands: BANDS }) },
  // To trade: nobody may fight, and the fair is always after something else.
  { id: 'fair', map: 'market', chapter: 1, split: true, calm: grade(NEVER, NEVER, NEVER), allies: [{ lord: 'baron', skill: grow('normal', 'normal', 'easy') }],
    foes: [{ lord: 'gromislaw', skill: grow('easy', 'normal', 'hard') }, { lord: 'hrabina', skill: grow('easy', 'normal', 'hard') }], rich: ['iron'], poor: ['stone'],
    mine: { easy: { wood: 240, stone: 80, iron: 30, food: 140, gold: 200 }, normal: { wood: 170, stone: 50, iron: 20, gold: 80 }, hard: { stone: 30, iron: 10 } },
    deed: grade<Deed>({ t: 'fair', purse: 1300, every: 75, times: 3 }, { t: 'fair', purse: 1600, every: 75, times: 3 }, { t: 'fair', purse: 2000, every: 60, times: 3 }) },
  // To hold villages: only what one has at the stroke of the bell counts, so the whole land moves once a minute.
  { id: 'bells', map: 'bells', chapter: 1, armistice: grade(240, 180, 120), calm: grade(900, 600, 480), allies: [{ lord: 'hrabina', skill: grow('normal', 'normal', 'easy') }],
    foes: [{ lord: 'gromislaw', skill: grow('easy', 'normal', 'hard') }, { lord: 'baron', skill: grow('easy', 'easy', 'normal') }], rich: ['stone'], poor: ['wood'],
    mine: { easy: { wood: 320, stone: 160, food: 200, bread: 120, arms: 12 }, normal: { wood: 240, stone: 100, food: 140, bread: 80, arms: 7 }, hard: { wood: 180, stone: 80, food: 100 } },
    deed: grade<Deed>({ t: 'bells', song: 50, every: 60 }, { t: 'bells', song: 60, every: 60 }, { t: 'bells', song: 70, every: 60 }) },
];
export interface Trek { stage: number; grade: Grade }
export const isTrek = (t: unknown): t is Trek => { const q = t as Trek | null; return !!q && Number.isInteger(q.stage) && q.stage >= 0 && q.stage < TRAIL.length && GRADES.includes(q.grade); };

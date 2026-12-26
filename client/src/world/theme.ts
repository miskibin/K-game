import { MAP, OPEN, onMap, type Biome, type Grove, type MapId } from '../../../shared/map.ts';
/** Tree kinds of `nature.ts` by grove, and the look of every region. */
export const GROVE: Record<Grove, { ground: string; trees: number[] }> = {
  oak: { ground: '84,116,62', trees: [3, 4, 5] }, autumn: { ground: '150,104,54', trees: [6, 7, 6, 9] }, birch: { ground: '150,140,70', trees: [8, 9] }, blossom: { ground: '140,120,120', trees: [10, 11] },
  snow: { ground: '190,204,220', trees: [12, 13, 0] }, palm: { ground: '176,140,84', trees: [14] }, dead: { ground: '62,74,58', trees: [16, 17] }, pine: { ground: '74,92,72', trees: [0, 1, 2, 18] },
};
export interface Land { ground: string; spots: [string, string]; tuft: string; tufts: number; trees: number[]; clumps: number; bush: string | null; rock: string; cliff: string; flowers: string[] }
export const LAND: Record<Biome, Land> = {
  meadow: { ground: '#6f8650', spots: ['150,160,96', '78,106,74'], tuft: '#8fa464', tufts: 1, trees: [3, 4, 5, 8], clumps: 1, bush: '#7fae55', rock: '#cfc8bc', cliff: '#ffffff', flowers: ['#f2d45c', '#fff3e0'] },
  autumn: { ground: '#97824c', spots: ['206,160,82', '136,112,66'], tuft: '#d0a64c', tufts: 0.9, trees: [6, 7, 9], clumps: 1, bush: '#c8803a', rock: '#c9b8a4', cliff: '#ffe9d0', flowers: ['#e8685a', '#f6a35c'] },
  blossom: { ground: '#768d56', spots: ['172,172,112', '96,124,84'], tuft: '#8fa966', tufts: 1, trees: [10, 11, 10, 3], clumps: 0.9, bush: '#d38bab', rock: '#d6ccc8', cliff: '#ffffff', flowers: ['#f3b6d2', '#fff3e0'] },
  snow: { ground: '#d3dce6', spots: ['246,250,255', '178,196,218'], tuft: '#b9c8c8', tufts: 0.22, trees: [12, 13], clumps: 1, bush: null, rock: '#e6edf5', cliff: '#dcebff', flowers: [] },
  desert: { ground: '#cbab76', spots: ['238,206,146', '194,146,92'], tuft: '#c9b060', tufts: 0.2, trees: [15, 15, 15, 14], clumps: 0.6, bush: null, rock: '#e8b890', cliff: '#ffcf9c', flowers: [] },
  swamp: { ground: '#5f7050', spots: ['92,112,70', '48,62,54'], tuft: '#7f9450', tufts: 0.9, trees: [16, 17, 17], clumps: 1, bush: '#5c7d4c', rock: '#a9b0a0', cliff: '#c4ccc0', flowers: ['#a98be8', '#8fe0c8'] },
  heath: { ground: '#8d8a5e', spots: ['146,112,140', '104,116,82'], tuft: '#b58aa8', tufts: 1, trees: [0, 1, 2, 18, 8], clumps: 0.8, bush: '#9a6a92', rock: '#bdbac0', cliff: '#dcd6e2', flowers: ['#c58ad0', '#e6b8e0'] },
  ash: { ground: '#57515a', spots: ['122,112,118', '58,52,60'], tuft: '#6f6660', tufts: 0.12, trees: [16, 17], clumps: 0.5, bush: null, rock: '#6a646e', cliff: '#6c5f68', flowers: [] },
};

/** The stronghold lands are bare, so their ground carries the picture: clear colours, and shapes cut as cleanly as the things that stand on them. */
const BRIGHT: Record<Biome, Partial<Land>> = {
  meadow: { ground: '#5f8a4c', spots: ['106,150,82', '76,118,70'], tuft: '#82a65c', bush: '#74a052' },
  autumn: { ground: '#b0894c', spots: ['192,154,90', '158,114,62'], tuft: '#e2ae48', bush: '#d2813a' },
  blossom: { ground: '#6d965c', spots: ['130,166,106', '90,128,80'], tuft: '#92b26e', bush: '#dc8fb2' },
  snow: { ground: '#dde6f1', spots: ['248,251,255', '196,212,232'], tuft: '#c3d2d6' },
  desert: { ground: '#d3ac70', spots: ['228,196,140', '196,152,96'], tuft: '#cfae58' },
  swamp: { ground: '#50724e', spots: ['92,130,84', '60,92,68'], tuft: '#769658', bush: '#628a4c' },
  heath: { ground: '#87935c', spots: ['152,154,102', '138,122,122'], tuft: '#b996b0', bush: '#a5709c' },
  ash: { ground: '#57505a', spots: ['112,101,108', '66,59,68'], tuft: '#7c6c62' },
};
/** Some lands have a palette of their own, so that no two of them look alike. */
const OWN: Partial<Record<MapId, Partial<Record<Biome, Partial<Land>>>>> = {
  wells: { desert: { ground: '#c98a55', spots: ['222,164,106', '178,112,68'], tuft: '#b99a4c', cliff: '#ff9a62', rock: '#d08a5c', trees: [15, 15, 15] }, meadow: { ground: '#6f9444', spots: ['140,168,84', '92,126,66'], trees: [14, 14, 4], flowers: ['#f08a5c', '#fff3e0'] } },
  mire: { swamp: { ground: '#45604e', spots: ['82,116,84', '48,74,66'], tuft: '#7d9c58', bush: '#4f7a52', flowers: ['#a98be8', '#8fe0c8', '#d8f07a'] } },
  market: { blossom: { ground: '#86a066', spots: ['196,178,150', '112,146,92'], tuft: '#d79ab0', bush: '#e58fb0', trees: [10, 11], flowers: ['#f7b8d2', '#fff3e0', '#f08cb0'] } },
  gorge: { heath: { ground: '#8a7f86', spots: ['168,134,160', '112,112,92'], tuft: '#c088b4', bush: '#a8629a', cliff: '#c9b6c6' }, autumn: { ground: '#a8743c', spots: ['204,146,78', '134,92,56'], tuft: '#d98f3c', bush: '#c4562f', cliff: '#e8c0a0' } },
  balk: { meadow: { ground: '#b59c48', spots: ['214,184,90', '138,140,66'], tuft: '#d8b850', bush: '#8a9a40', trees: [8, 9, 8, 5], flowers: ['#d2483c', '#5a78c8', '#fff3e0'] } },
};
const TAME = Object.fromEntries(Object.entries(LAND).map(([k, l]) => [k, { ...l }])) as Record<Biome, Land>;
onMap(() => { for (const k of Object.keys(LAND) as Biome[]) Object.assign(LAND[k], TAME[k], OPEN ? BRIGHT[k] : {}, OWN[MAP]?.[k] ?? {}); });

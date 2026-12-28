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
};

/** The stronghold lands are bare, so their ground carries the picture: clear colours, and shapes cut as cleanly as the things that stand on them. */
const BRIGHT: Record<Biome, Partial<Land>> = {
  meadow: { ground: '#578648', spots: ['120,157,76', '53,106,65'], tuft: '#79a151', bush: '#74a052' },
  autumn: { ground: '#b0894c', spots: ['192,154,90', '158,114,62'], tuft: '#e2ae48', bush: '#d2813a' },
  blossom: { ground: '#6d965c', spots: ['130,166,106', '90,128,80'], tuft: '#92b26e', bush: '#dc8fb2' },
  snow: { ground: '#dde6f1', spots: ['248,251,255', '196,212,232'], tuft: '#c3d2d6' },
  desert: { ground: '#d3ac70', spots: ['228,196,140', '196,152,96'], tuft: '#cfae58' },
  swamp: { ground: '#50724e', spots: ['92,130,84', '60,92,68'], tuft: '#769658', bush: '#628a4c' },
  heath: { ground: '#87935c', spots: ['152,154,102', '138,122,122'], tuft: '#b996b0', bush: '#a5709c' },
};
/** Some lands have a palette of their own, so that no two of them look alike. */
const OWN: Partial<Record<MapId, Partial<Record<Biome, Partial<Land>>>>> = {
  bells: {
    meadow: { ground: '#759358', spots: ['157,168,89', '80,125,94'], trees: [8, 3, 9, 0], bush: '#8fa449', tuft: '#b5b761', flowers: ['#ffedbc', '#ef965a', '#fdfbf1'] },
    heath: { ground: '#737d73', spots: ['137,105,143', '85,110,95'], trees: [1, 18, 8, 0], tuft: '#ab91b1', bush: '#99609a', cliff: '#d3d5e0', flowers: ['#f3d9ff', '#b08add'] },
    autumn: { ground: '#b28947', spots: ['204,152,62', '145,104,57'], trees: [9, 6, 8, 7, 9], tuft: '#dfa94d', bush: '#bc5829', cliff: '#f4e3d1', flowers: ['#db4e28', '#fff1c8'] },
  },
  eagles: {
    meadow: { ground:'#598169', spots:['109,143,109','70,108,102'], trees:[0,1,2], tuft:'#86ae91', bush:'#428472', flowers:['#abc6ed','#f6eed5'] },
    heath: { ground:'#876b64', spots:['148,109,84','105,83,100'], trees:[0,1,18,9], tuft:'#bc7464', bush:'#934650', flowers:['#eeafa6','#ebc796'] },
    autumn: { ground:'#aa753e', spots:['190,123,54','147,80,40'], trees:[6,6,9,8], tuft:'#db9846', bush:'#ae512d' }
  },
  pass: { snow: { ground: '#c4d9e7', spots: ['238,247,252','159,190,219'], tuft:'#b6cadd', trees:[13,12,13,0] }, meadow: {ground:'#548175',spots:['102,151,121','62,110,101'],trees:[0,1,2],bush:'#537461',tuft:'#84a58c'}, autumn: { ground: '#948473', spots: ['206,192,164', '150,118,72'], tuft: '#d6a850', clumps: 1.4, trees: [6, 9, 6], bush: '#c98a3c', cliff: '#e4e0e2', flowers: ['#f6a35c', '#fff3e0'] }, heath: { ground: '#8f9690', spots: ['206,212,218', '136,120,140'], tuft: '#a98cae', trees: [0, 1, 18], bush: '#8f6a90', cliff: '#dcebff' } },
  wells: { heath: { ground: '#a65d50', spots: ['210,150,148', '178,114,82'], tuft: '#e08ab0', tufts: 1, trees: [15], clumps: 0.6, bush: '#c86a9a', cliff: '#ff9560', rock: '#d08a5c', flowers: ['#f0a0c4', '#f6d0dc', '#f2c84c'] }, autumn: { ground: '#b0935a', spots: ['208,180,116', '150,126,76'], tuft: '#d8b860', tufts: 1.2, trees: [15, 4, 15], clumps: 0.7, bush: '#a8964a', cliff: '#ff9560', rock: '#d08a5c', flowers: ['#f2c84c', '#f0785c'] }, desert: { ground: '#ce8951', spots: ['224,162,104', '172,102,62'], tuft: '#c2a04c', cliff: '#ff9560', rock: '#d08a5c', trees: [15, 15, 15] }, meadow: { ground: '#50896c', spots: ['114,167,108', '49,116,97'], tuft: '#8fb654', bush: '#5c9a4a', trees: [14, 14, 4], flowers: ['#f0785c', '#fff3e0', '#f2c84c'] } },
  gorge: { meadow: { ground: '#768a54', spots: ['150,160,96', '100,122,82'], tuft: '#9aac62', trees: [8, 8, 0], bush: '#7f9a58', flowers: ['#fff3e0', '#d88ad8', '#f2d45c'] }, heath: { ground: '#79645f', spots: ['166,120,88', '105,76,71'], tuft: '#c288b8', bush: '#a45c9a', cliff: '#c4b2c8', flowers: ['#d88ad8', '#e6b8e0', '#f3ead8'] }, autumn: { ground: '#967044', spots: ['188,133,67', '111,99,66'], tuft: '#dc923c', clumps: 1.7, bush: '#c4562f', cliff: '#dcb8a8', flowers: ['#e8685a', '#f6a35c'] } },
  mire: { heath: { ground: '#86788a', spots: ['168,132,172', '92,112,86'], tuft: '#b884c0', trees: [16, 0, 8], bush: '#8f5f9c', flowers: ['#c79ae8', '#e6b8e0'] }, swamp: { ground: '#45604e', spots: ['82,116,84', '48,74,66'], tuft: '#7d9c58', bush: '#4f7a52', flowers: ['#a98be8', '#8fe0c8', '#d8f07a'] } },
  market: { heath: { ground: '#857f98', spots: ['164,138,196', '108,122,104'], tuft: '#a98cd0', trees: [10, 8], clumps: 0.6, bush: '#8d74bc', flowers: ['#b79ae6', '#d8c4f2'] }, blossom: { ground: '#86a066', spots: ['196,178,150', '112,146,92'], tuft: '#d79ab0', bush: '#e58fb0', trees: [10, 11], flowers: ['#f7b8d2', '#fff3e0', '#f08cb0'] } },
  cherry: { blossom: { ground: '#8c9c68', spots: ['222,172,186', '122,150,100'], tuft: '#e3a2ba', bush: '#ec9ab8', trees: [10, 11, 10, 11], clumps: 1.35, cliff: '#ffe2dc', flowers: ['#f7b8d2', '#fff3e0', '#f08cb0'] }, meadow: { ground: '#6f9a52', spots: ['150,182,104', '92,134,78'], tuft: '#9cc06a', bush: '#7fae55', trees: [10, 5, 11], flowers: ['#fff3e0', '#f7b8d2'] }, heath: { ground: '#86906e', spots: ['178,150,190', '110,132,90'], tuft: '#b78fd0', trees: [8, 10], bush: '#9a7cc0', cliff: '#e8dcea', flowers: ['#b79ae6', '#e6b8e0'] } },
  // Damp olive, and dry amber heath on the knolls by the bogs. Strong rust, teal and bright green side by side made a patchwork in which nothing stood out.
  fen: { swamp: { ground: '#56664a', spots: ['112,118,76', '72,90,68'], tuft: '#8f9454', bush: '#66743f', trees: [16, 17, 16], flowers: ['#d9d08a', '#d9d08a'] }, heath: { ground: '#8c6a45', spots: ['164,122,72', '116,94,64'], tuft: '#c0914c', trees: [6, 8], clumps: 0.7, bush: '#a8713c', rock: '#a39684', cliff: '#d2b49c', flowers: ['#e0b070', '#e0b070'] }, meadow: { ground: '#6f7f4c', spots: ['136,146,86', '92,112,66'], tuft: '#98a35a', bush: '#76874a', trees: [8, 3, 8], flowers: ['#eadb8c', '#f3ead0'] } },
  balk: { autumn: { ground:'#c68f3c', spots:['220,169,74','161,114,53'], tuft:'#dfb34c', trees:[6,8,9], bush:'#ac6a28' }, heath: { ground: '#8f8788', spots: ['176,140,176', '118,124,84'], tuft: '#bd8cc0' }, blossom: { ground: '#989652', spots: ['220,176,180', '120,144,84'], tuft: '#d8a0b0', bush: '#e58fb0', clumps: 1.3, trees: [10, 11, 10] }, meadow: { ground: '#8c9c50', spots: ['172,168,92', '108,136,72'], tuft: '#b4b45c', bush: '#8a9a40', trees: [8, 9, 8, 5], flowers: ['#d2483c', '#5a78c8', '#fff3e0'] } },
};
const TAME = Object.fromEntries(Object.entries(LAND).map(([k, l]) => [k, { ...l }])) as Record<Biome, Land>;
onMap(() => { for (const k of Object.keys(LAND) as Biome[]) Object.assign(LAND[k], TAME[k], OPEN ? BRIGHT[k] : {}, OWN[MAP]?.[k] ?? {}); });

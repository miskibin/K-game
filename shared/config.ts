import type { VillageWork, Commodity, Bag, Fate, Goods, Role, Stock, Buyable } from './types.ts';

/** Every balance number in the game. Distances in metres, times in seconds. */
export const CFG = {
  tick: 10,
  speed: 6,

  /**
   * Fighting. Every blow has a wind-up that everyone can see, then lands. `strike` is the pause between blows.
   * Knight: each fourth blow sweeps everyone around the target. Witch: fire falls on a spot and burns all who stand there.
   * Spy: double damage to anyone who is busy with somebody else.
   */
  strike: { king: 1.3, knight: 1.3, templar: 1.3, medic: 1.5, thief: 0.95, witch: 2.8, peasant: 1.4, tower: 1, wall: 1, trap: 1, wolf: 1.1, troll: 2.6, gate: 1, barracks: 1, cottage: 1, house: 1, lair: 1, catapult: 5.5, ram: 2.4, hut: 1, farm: 1, quarry: 1, mill: 1, bakery: 1, archer: 1.7, bomber: 2.2, spear: 1.35, rider: 1.35, shaft: 1, smithy: 1, orchard: 1, hopyard: 1, brewery: 1, inn: 1, market: 1, bowyer: 1, shieldmaker: 1, armorer: 1, engineer: 1, barn: 1, depot: 1, armory: 1, well: 1, playground: 1, dogrun: 1, dogpond: 1, dog: 0.9 },
  wind: { king: 0.4, knight: 0.4, templar: 0.4, medic: 0.4, thief: 0.25, witch: 0.9, peasant: 0.4, tower: 0.8, wall: 0, trap: 0, wolf: 0.3, troll: 0.8, gate: 0, barracks: 0, cottage: 0, house: 0, lair: 0, catapult: 1.8, ram: 0.7, hut: 0, farm: 0, quarry: 0, mill: 0, bakery: 0, archer: 0.55, bomber: 0.8, spear: 0.4, rider: 0.42, shaft: 0, smithy: 0, orchard: 0, hopyard: 0, brewery: 0, inn: 0, market: 0, bowyer: 0, shieldmaker: 0, armorer: 0, engineer: 0, barn: 0, depot: 0, armory: 0, well: 0, playground: 0, dogrun: 0, dogpond: 0, dog: 0.25 },
  sweepEvery: 4, sweepRadius: 4.4, sweepPush: 2.2, fireRadius: 3.4, stab: 2,
  hp: { king: 320, knight: 175, templar: 320, medic: 90, thief: 110, witch: 95, peasant: 55, tower: 0, wall: 0, trap: 1, wolf: 65, troll: 620, gate: 0, barracks: 700, cottage: 340, house: 320, lair: 480, catapult: 165, ram: 420, hut: 220, farm: 200, quarry: 380, mill: 300, bakery: 320, archer: 80, bomber: 90, spear: 125, rider: 185, shaft: 340, smithy: 340, orchard: 240, hopyard: 230, brewery: 380, inn: 420, market: 350, bowyer: 310, shieldmaker: 310, armorer: 310, engineer: 310, barn: 460, depot: 420, armory: 420, well: 360, playground: 260, dogrun: 260, dogpond: 260, dog: 60 },
  dmg: { king: 17, knight: 20, templar: 37, medic: 0, thief: 10, witch: 24, peasant: 5, tower: 0, wall: 0, trap: 0, wolf: 8, troll: 34, gate: 0, barracks: 0, cottage: 0, house: 0, lair: 0, catapult: 86, ram: 110, hut: 0, farm: 0, quarry: 0, mill: 0, bakery: 0, archer: 9, bomber: 20, spear: 13, rider: 17, shaft: 0, smithy: 0, orchard: 0, hopyard: 0, brewery: 0, inn: 0, market: 0, bowyer: 0, shieldmaker: 0, armorer: 0, engineer: 0, barn: 0, depot: 0, armory: 0, well: 0, playground: 0, dogrun: 0, dogpond: 0, dog: 6 },
  reach: { king: 3.3, knight: 3.3, templar: 3.3, medic: 3, thief: 3.1, witch: 13, peasant: 3.3, tower: 0, wall: 0, trap: 0, wolf: 3, troll: 4.4, gate: 0, barracks: 0, cottage: 0, house: 0, lair: 0, catapult: 22, ram: 4, hut: 0, farm: 0, quarry: 0, mill: 0, bakery: 0, archer: 15, bomber: 9.5, spear: 4.4, rider: 3.8, shaft: 0, smithy: 0, orchard: 0, hopyard: 0, brewery: 0, inn: 0, market: 0, bowyer: 0, shieldmaker: 0, armorer: 0, engineer: 0, barn: 0, depot: 0, armory: 0, well: 0, playground: 0, dogrun: 0, dogpond: 0, dog: 2.8 },
  /** Idle fighters attack rivals this close, and give up this far from their post. */
  aggro: 12,
  leash: 20,
  /** A king with a fighter this close takes only half of every blow. */
  shieldRadius: 7,
  shield: 0.5,
  towerRange: 24,
  towerDmg: 13,
  /** Watchtowers, level by level. */
  tower: {
    cost: [{ food: 0, wood: 25 }, { food: 15, wood: 25 }, { food: 25, wood: 40 }, { food: 45, wood: 60 }], hp: [220, 330, 460, 640], dmg: [8, 11, 15, 22], range: [17, 19, 22, 24],
    buildTime: 10, upgradeTime: 8, repair: 14, max: 8, spacing: 9, vision: 24, keepOut: 48,
  },
  /** Walls let their owner through and stop everyone else. One piece is `len` metres long. */
  wall: { len: 4, cost: 4, stone: 7, hp: [150, 380], buildTime: 2.5, max: 60, line: 40 },
  /** A pit nobody sees, unless a spy is near. */
  trap: { cost: 8, dmg: 70, max: 8, buildTime: 4, radius: 1.7 },
  /** Castle: every level adds archers, sight, income and room for more people. */
  fort: { cost: [{ food: 35, wood: 45 }, { food: 60, wood: 80 }, { food: 100, wood: 120 }], dmg: [13, 19, 26, 34], range: [24, 26, 28, 31], units: 10, income: 0.5 },
  /** Surprises. */
  wild: { aggro: 10, leash: 19, packBack: 130, trollBack: 260, packGift: 10, trollGift: 25 },
  chest: { first: 35, every: 50, max: 8, goods: 14 },
  shrine: { radius: 7.5, time: 5, rest: 150 },
  boon: { might: 70, swift: 70, sight: 14, dmg: 1.4, speed: 1.3 },
  /** Three wins make a veteran, who strikes harder. */
  vetKills: 3, vetDmg: 1.3,
  /** Wounds close at home, a few seconds after the last blow. */
  heal: 4,
  healAfter: 5,
  rehood: 10,

  visionUnit: 28,
  visionHome: 36,
  visionHamlet: 26,
  /** The spy looks under hoods from this close. */
  spy: 9,
  /** Rival footprints show from this close. */
  inspect: 19,
  ambushStill: 3,
  ambushReveal: 5,

  startStock: { food: 15, wood: 10 },
  /**
   * How hard each side has it, chosen by the players and known to both. `gain` scales income and the speed of work,
   * `deal` and `take` the blows given and received, `stock` is added to the goods at the start.
   * Never touch speed, sight or anything that differs by role: hoods must stay alike.
   */
  handicap: {
    light: { gain: 1.7, deal: 1.3, take: 0.7, stock: 60 },
    even: { gain: 1, deal: 1, take: 1, stock: 0 },
    heavy: { gain: 0.75, deal: 0.9, take: 1.15, stock: 0 },
  },
  castleEvery: 10,
  hamletEvery: 8,
  maxUnits: 40,
  gatherTime: 5,
  load: 2,
  /** A peasant carries this many times more. */
  peasantLoad: 2,
  dropRadius: 8,
  trees: 14,
  regrow: 40,
  spawnTime: 5,
  /** Weather changes every so often. Fog shortens sight, rain washes footprints away. */
  weatherEvery: [170, 260],
  /** Bad weather is a short change of scene: this part of the time above. */
  weatherShare: 0.27,
  fogSight: 0.7,
  cost: {
    peasant: { food: 10, wood: 0 }, thief: { food: 15, wood: 5 }, witch: { food: 15, wood: 15 }, knight: { food: 20, wood: 15 }, ram: { food: 0, wood: 45 }, archer: { food: 12, wood: 12 },
  },
  start: ['king', 'knight', 'knight', 'thief', 'witch', 'peasant', 'peasant', 'peasant'],

  /** The stronghold mode, where it differs. */
  siege: {
    logistics: {
      /** Prices of one square of the building grid, and the most squares in one stretch and in one yard. */ wood: 1, stone: 2, max: 18, yard: 64, range: 120, village: 80, roads: 40, width: 2.4,
      dirt: 1.18, paved: 1.38,
      /** Route choice only. A road feels slightly cheaper than its actual travel time. */
      roadPreference: 0.87, wagon: 1.14, seasoned: 1, elite: 6, skill: [1,1.08,1.18,1.28],
      industry: 1.15, specialty: 1.1, campDistance: 86, campRadius: 10, party: 2, wait: 8, rewards: {
        guard: { gold: 30, arms: 3 }, trade: { gold: 45, bread: 20 }, wood: { wood: 55, stone: 18 },
      },
      /** A lord lays a road only towards places at most this far to the side of it, for every metre ahead. */ slant: 0.55, roadReserve: 85, pavingReserve: 70, survey: 25, expedition: 7, retry: 100,
    },
    /** Seconds. Weather rolls independently of the light cycle. */
    daylight: { cycle: 360, transition: 24, night: 24 },
    /** Beasts of a night of the trail: they howl `howl` seconds before they come, `far` metres from the castle, turn from the ruler to whoever is within `scent`, to buildings as if these stood `shy` metres farther, and from a wall only to somebody within `bite`. */
    horde: { howl: 20, far: 128, scent: 13, shy: 8, bite: 4.5, /** An army without a home heals this close to a village it has freed. */ rest: 14 },
    clearSeconds: [190, 290], badWeatherSeconds: [25, 40],
    village: {
      slots: 2, seconds: 22, grain: 3, timber: 3, gold: 1, transport: 1.45,
      reach: 19, arrow: 9, shelter: 0.75, defenders: 3,
      costs: {
        granary: { wood: 45, stone: 5 }, sawmill: { wood: 50, stone: 5 }, stable: { wood: 65, stone: 10 },
        fair: { wood: 60, stone: 15 }, watch: { wood: 60, stone: 30 }, post: { wood: 50, stone: 20 },
      } as Record<VillageWork, Bag>,
    },
    extensions: {
      bowyer: { wood: 55, stone: 10 },
      mill: { wood: 50, stone: 15 }, bakery: { wood: 55, stone: 15 }, smithy: { wood: 65, stone: 15 },
      barracks: { wood: 75, stone: 20 }, cottage: { wood: 30, stone: 8 },
    },
    extraBeds: 5, extraFlour: 4, extraBakers: 1, tempered: 1.15,
    investment: { distant: 145, first: 220, interval: 35, reserve: 35, stone: 5, crowd: 6, ready: 4 },
    civic: {
      bot: { review: 8, first: 210, second: 480, start: 160, wood: 380, reserve: 35,
        low: 55, high: 180, target: 110, bread: 15,
        /** From `save` seconds on, timber for the first extension comes before rams and spears. When trading: timber below `timber`, bread below `loaves` while somebody waits for arms; stone above `rubble` and arms above `spare` are for sale. */
        save: 420, /** Workshops of the army come before beer: that waits for so much timber. */ brew: 90, timber: 70, loaves: 30, rubble: 220, spare: 18 },
      gold: 35, tax: [0, 0.25, 0.5, 0.75, 1], rations: [0.6, 0.8, 1, 1.25, 1.5], fruitShare: 0.4,
      base: 55, taxMood: [12, 6, 0, -12, -23], foodMood: [-25, -13, 0, 8, 15], variety: 10, tavern: 15,
      serve: 32, adjust: 1, minArrival: 0.25, maxArrival: 1.5, /** A market trades one lot by itself this often, in seconds. */ pace: 1,
      upgrades: [{ wood: 115, stone: 30, gold: 40 }, { wood: 220, stone: 120, gold: 120 }] as Bag[],
      finalTower: 2,
      requires: { armorer:1, engineer:1, hopyard:1, brewery:1, inn:1, market:1, rider:1, catapult:2, templar:2 } as Partial<Record<Role,number>>,
      /** The highest amount one may tell a market to keep. */ standing: 900,
      small: { food:10, wood:10, stone:10, flour:5, bread:5, iron:5, arms:1, apples:5, hops:3, ale:3 } as Record<Commodity,number>,
      // Units in one lot, price to buy, proceeds when sold. Buying costs several times what selling brings, so that work beats the market.
      prices: { food:[30,26,7], wood:[40,60,6], stone:[20,36,8], flour:[16,30,8],
        bread:[22,50,13], iron:[10,34,8], arms:[3,52,13], apples:[20,20,5],
        hops:[9,20,5], ale:[12,38,9] } as Record<Commodity,[number,number,number]>,
    },
    start: ['king', 'knight', 'knight', 'bomber', 'peasant', 'peasant', 'peasant', 'peasant', 'peasant'], stock: { food: 60, wood: 110, stone: 20, bread: 50, arms: 3 },
    /** Everything is built on a grid of this many metres. */
    cell: 4,
    cost: { wall: { wood: 4 }, gate: { wood: 12 }, tower: { wood: 25 }, barracks: { wood: 30 }, cottage: { wood: 15 }, trap: { wood: 8 }, hut: { wood: 6 }, farm: { wood: 18 }, quarry: { wood: 20 }, mill: { wood: 20 }, bakery: { wood: 20 }, shaft: { wood: 20 }, smithy: { wood: 25 }, orchard: { wood: 32 }, hopyard: { wood: 38 }, brewery: { wood: 65 }, inn: { wood: 75 }, market: { wood: 90 }, bowyer: { wood: 36 }, shieldmaker: { wood: 32 }, armorer: { wood: 48 }, engineer: { wood: 55 }, barn: { wood: 0 }, depot: { wood: 0 }, armory: { wood: 40 }, well: { wood: 25 }, playground: { wood: 45 }, dogrun: { wood: 30 }, dogpond: { wood: 30 } },
    /** Whoever has none of these gets one for nothing, so nobody runs out of wood for good. */ gift: ['hut'] as readonly string[],
    /** Every further building of a kind costs this much more wood. */ dearer: { hut: 2 } as Partial<Record<string, number>>,
    /** Soldiers march on bread; siege gear takes timber or timber and stone. Riders and templars are paid in gold, which gives a full treasury a purpose. Both, like knights, also need arms from the smithy. */
    arsenal: {
      training: .75, arrow: 1.2, protection: .84, block: .65, siege: 1.25,
      // Reserve supplies when the order is placed, including in the second training slot.
      classes: { archer: 'bows', spear: 'shields', knight: 'armor', templar: 'armor', rider: 'armor', ram: 'gears', catapult: 'gears' } as Partial<Record<Role,import('./types.ts').Equipment>>,
      storage: { bows: 6, shields: 6, armor: 4, gears: 2 },
      /** With an armoury this many times more of each kind fits in store. */
      armory: 2,
      partsSaving: 25,
      bot: { first: 155, review: 12, interval: 90, reserve: 16, iron: 4, siege: 340, preference: 1.35 },
    },
    /** Three kinds of goods at most, together with the equipment, so that a price fits on its card. */
    hire: { knight: { bread: 14, arms: 1 }, templar: { gold: 45, arms: 4 }, medic: { bread: 12, gold: 5 }, spear: { bread: 7, wood: 6 }, rider: { gold: 12, arms: 1 }, bomber: { bread: 10, wood: 15 }, archer: { bread: 7, wood: 12 }, catapult: { wood: 85, stone: 70 }, ram: { wood: 45 } } as Record<Exclude<Buyable, 'peasant' | 'witch' | 'thief'>, Partial<Stock>>,
    /**
     * Everything a town does takes this many times as long: building, training, newcomers and new trees, but also meals and taxes, so that nothing gets scarcer.
     * The times below are for 1. Walking stays as fast as ever, so a worker
     * makes up for his ways at his place: a whole round takes this much longer, whether he walks a lot or not. Marches, fights, repairs and prices know nothing about it.
     */
    slow: 1,
    /** On top of that, one round of work takes this many times as long and brings as many times more, so people move calmly and a town gets no less. Whole goods only: the rest waits for a later load. */
    toil: 1.1,
    /** Peasants walk to a site and build it. Seconds of work for one of them. */
    sec: { wall: 1.2, gate: 4, tower: 9, barracks: 9, cottage: 6, trap: 3, hut: 5, farm: 6, quarry: 8, mill: 8, bakery: 7, shaft: 9, smithy: 8, orchard: 9, hopyard: 9, brewery: 13, inn: 14, market: 14, bowyer: 8, shieldmaker: 8, armorer: 11, engineer: 13, barn: 5, depot: 4, armory: 9, well: 6, playground: 8, dogrun: 8, dogpond: 8 }, max: { wall: 160, gate: 12, tower: 14, barracks: 1, cottage: 18, trap: 10, hut: 20, farm: 10, quarry: 6, mill: 6, bakery: 6, shaft: 6, smithy: 4, orchard: 4, hopyard: 3, brewery: 3, inn: 1, market: 1, bowyer: 1, shieldmaker: 1, armorer: 1, engineer: 1, barn: 1, depot: 1, armory: 1, well: 3, playground: 1, dogrun: 1, dogpond: 1 },
    /** The ground under a building may differ by `base` metres and `size` more for each metre of its longer side; under a piece of wall by `wall`. */
    /** A wall that ends this close to a rock or to water, where no further piece fits, is closed up to it. */ seam: 5.7,
    slope: { base: 0.5, size: 0.08, wall: 1.3 },
    /** High ground: from `least` metres up to `full` metres the higher one deals up to `deal` more and the lower one as much less, and archers and bombers above shoot up to `reach` metres farther. */
    hill: { heavyClimb: 0.22, least: 0.7, full: 3, deal: 0.25, reach: 4 },
    /** On a poor deposit a mine needs this many times longer for a load. */ lean: 2.2,
    /** Stone for one piece of wall, and the price of a better tower. */
    wallStone: 10, towerUp: [{ wood: 10, stone: 15 }, { wood: 15, stone: 30 }, { wood: 30, stone: 55 }],
    /**
     * Workplaces: how many work there, seconds of work for a load, what it is and how much. The hut also saws for a while.
     * The mill and the bakery take `take` of `from` out of the granary first: wheat becomes flour, flour becomes bread. The smith takes iron and, `also`, wood for hafts and coal.
     */
    jobs: {
      bowyer: { crew: 1, sec: 13, load: 2, makes: 'bows', from: 'wood', take: 16 },
      shieldmaker: { crew: 1, sec: 11, load: 2, makes: 'shields', from: 'wood', take: 10 },
      armorer: { crew: 1, sec: 15, load: 1, makes: 'armor', from: 'iron', take: 4, also: { wood: 3 } },
      engineer: { crew: 1, sec: 20, load: 1, makes: 'gears', from: 'wood', take: 20, also: { iron: 3 } },
      orchard: { crew: 1, sec: 8, load: 7, makes: 'apples', from: null, take: 0 },
      hopyard: { crew: 1, sec: 11, load: 3, makes: 'hops', from: null, take: 0 },
      brewery: { crew: 1, sec: 14, load: 4, makes: 'ale', from: 'hops', take: 3, also: { wood: 4 } },
      inn: { crew: 1, sec: 15, load: 0, makes: 'ale', from: 'ale', take: 3 },
      hut: { crew: 1, sec: 4, load: 12, makes: 'wood', from: null, take: 0 }, farm: { crew: 2, sec: 8, load: 5, makes: 'food', from: null, take: 0 }, quarry: { crew: 2, sec: 10, load: 5, makes: 'stone', from: null, take: 0 },
      mill: { crew: 1, sec: 9.5, load: 8, makes: 'flour', from: 'food', take: 16 }, bakery: { crew: 1, sec: 11.5, load: 11, makes: 'bread', from: 'flour', take: 8 },
      shaft: { crew: 2, sec: 10, load: 4, makes: 'iron', from: null, take: 0 }, smithy: { crew: 1, sec: 13, load: 1, makes: 'arms', from: 'iron', take: 3, also: { wood: 5 } },
    } as Record<import('./types.ts').ArsenalShop | 'hut' | 'farm' | 'quarry' | 'mill' | 'bakery' | 'shaft' | 'smithy' | 'orchard' | 'hopyard' | 'brewery' | 'inn', { crew: number; sec: number; load: number; makes: Goods; from: 'wood' | 'food' | 'flour' | 'iron' | 'hops' | 'ale' | null; take: number; also?: Bag }>, saw: 7, /** Income is averaged over about this many seconds. */ flowOver: 40, /** The mill leaves this much wheat for the people to eat. */ spare: 40,
    /** Grain above the minimum in batches, emergency food horizon in seconds and a timber surplus. */
    reserveBatches: 3, foodHorizon: 40, timberSurplus: 400, /** With so many arms in store the smith rests and burns no more timber. */ plenty: 30,
    /** Somebody new comes to the castle this often while there is room and food. Everybody eats one measure in `eat` seconds; when there is nothing left, people leave. */
    arrive: 9, /** Nobody new comes while this many already wait for something to do. */ waiting: 10, /** So many build at one site, the second one adds `hand` of the first. When everybody has a place, up to `draft` workers leave theirs to build. */ hands: 2, hand: 0.5, draft: 2, eat: 60, starve: 12,
    /** Seconds until one felled tree of a forest comes back. Busy huts gradually exhaust nearby groves. */
    regrow: 36,
    /** Buildings mend themselves some time after the last blow: share of full strength a second. Nobody builds this close to rival soldiers. */
    mendAfter: 15, mend: 0.012, /** Walls, gates and towers cost this part of their whole price for a full repair, and wait while there is nothing to pay with. */ mendPrice: 1, foeGap: 18,
    /** A share of the price comes back when an own building is taken down. */
    back: 0.5,
    /** Walls are this many times as strong as in the valley. */
    wallTough: 2, /** And so many times once they are of stone. */ stoneTough: 3.2,
    /** How much of a blow a building feels: from a ram, from a bomb, from everyone else. */
    /** Its reach goes from the edge of a building, so on a tower it comes to just under the range of one of the third level. */
    catapult: { min: 12, limit: 2 },
    /** How far a tower shoots here, by level. The hoods keep `tower.range`. A catapult still outranges the first two levels only. */
    towerReach: [21, 24, 28, 31],
    loot: { seconds: 10, reach: 2.5 },
    fire: { threshold: 0.55, seconds: 6, damage: 4, spreadAt: 4, gap: 3, protection: 20, range: 42, speed: 8 },
    onWall: { ram: 1, bomb: 0.45, other: 0.35 }, onTower: { ram: 1, bomb: 0.45, other: 0.2 }, onHouse: { ram: 1, bomb: 1.2, other: 0.7 }, /** A scaffold feels this many times as much. */ frail: 2.5,
    /** A bomb hurts everybody this close. When whoever carried them falls, the rest go off after `fuse` seconds and reach `last` metres. */
    bomb: { radius: 2.7, last: 3.8, fuse: 0.9 },
    /** A medic walks up to a wounded friend within `seek` metres and heals one at a time: `heal` health a second, or `rush` while the wounds are fresher than `fresh` seconds. He stays `behind` whomever the army attacks. */
    medic: { reach: 3.2, seek: 16, heal: 11, rush: 6, fresh: 3, behind: 13, bot: { per: 9, most: 2, stray: 14 } },
    /** People this close to a friendly templar feel only `take` of every blow. Several templars give no more than one, and rulers, templars and engines get nothing. */
    ward: { radius: 6, take: 0.8 },
    /** A damaging hit briefly checks a soldier's stride. Further hits refresh the same penalty. */
    stagger: { pace: 0.8, seconds: 0.6 },
    /** Fraction of the estimated path during a fire pot's flight. A change of course can dodge it. */
    towerLead: 0.7,
    /** How fast each one walks, as a part of the usual pace. */
    pace: { king: 0.96, knight: 0.92, templar: 0.92, medic: 1.05, thief: 1.2, bomber: 0.96, archer: 1.02, catapult: 0.52, ram: 0.62, spear: 1, rider: 1.55 } as Partial<Record<Role, number>>,
    /** Who is good against whom, as a part of the usual harm: spears stop horses, horses ride down everybody who shoots, arrows find those without a large shield. Riders also carry torches for the farms. */
    versus: { spear: { rider: 2.2 }, rider: { archer: 1.5, bomber: 1.5, peasant: 1.5, spear: 0.75, farm: 2 }, archer: { spear: 1.25 } } as Partial<Record<Role, Partial<Record<Role, number>>>>,
    /** A rider who has covered `run` metres strikes so much harder once and pushes his rival back. Spears do not give way. */
    charge: { run: 9, dmg: 1.9, push: 2.4 },
    /** Arrows bounce off the roof of a ram, and it strikes buildings only. */
    arrowOnRam: 0.2,
    /** Up on a wall one shoots farther, and arrows from below do half the harm. Climbing takes a moment; a falling wall hurts. */
    highReach: 6, highShield: 0.65, /** Archers on the ground reach so much farther at people on a wall. */ upReach: 4, climb: 0.55, drop: 35, stand: 2,
    room: 16, housing: { inner: 22, outer: 40, beds: [6, 8, 10] as const }, roomMax: 100, /** With two kingdoms left there is room for bigger armies. */ roomDuel: 150, /** The largest matches keep a separate ceiling. */ roomCrowd: 88, keepOut: 52, /** On his own land, so many metres around his keep, a king is not given away by the ship. */ land: 72,
    /** The border is a square around the keep: so many metres to each side. It covers as much ground as the circle of 72 m it replaced. Its sides lie on the grid. */ border: 64,
    /** Workers of a village: how much each carries, and how long until a lost one is replaced. */
    haul: 6, /** Fewer villages for each when there are three or four kingdoms, so each gives more. */ haulCrowd: 11, folkBack: 25,
    lairGift: 25,
    /** Once only friends by pact are left, a bot ends the pact after this many seconds. */
    truce: [30, 75],
    /** Diplomacy: an offer stands this long. Whoever betrays an ally loses his soldiers, who hesitate for `shock` seconds before the first blow. */
    offer: 45, shock: 4,
    diplomacy: { pressure: 3, vicinity: 30, answer: 18, tribute: 30, protection: 90, cooldown: 180, march: 20, campaign: 150 },
    /**
     * Questions of the advisor. The first comes after `first` seconds, the next ones every `every`; each stands for `stand` seconds, and never during a fight.
     * For both answers: what it costs and what it brings at once. The rest of what they do is in `Siege.settle`.
     */
    fate: {
      first: [280, 380], every: [420, 540], stand: 30, /** The debt comes due. */ due: 240, /** Merchants stay away. */ shun: 300, rest: 45, haste: [1.5, 180], cheer: 120, folk: 6,
      cards: {
        merchant: [{ cost: { food: 40 }, gain: { stone: 60 } }, { cost: {}, gain: { stone: 30 } }], refugees: [{ cost: { food: 50 }, gain: {} }, { cost: {}, gain: {} }], loggers: [{ cost: {}, gain: {} }, { cost: {}, gain: {} }], cake: [{ cost: { bread: 20 }, gain: {} }, { cost: { bread: 20 }, gain: {} }],
        birthday: [{ cost: { bread: 30 }, gain: {} }, { cost: {}, gain: {} }], granary: [{ cost: {}, gain: { food: 60 } }, { cost: {}, gain: { stone: 20 } }], bet: [{ cost: { wood: 80 }, gain: { wood: 160 } }, { cost: {}, gain: {} }], auction: [{ cost: { food: 80 }, gain: { stone: 80 } }, { cost: { food: 20 }, gain: { stone: 80 } }],
        cook: [{ cost: { bread: 30 }, gain: {} }, { cost: {}, gain: {} }], loan: [{ cost: { wood: 50 }, gain: {} }, { cost: {}, gain: {} }], goat: [{ cost: {}, gain: { food: 25 } }, { cost: {}, gain: { food: 30 } }], letter: [{ cost: {}, gain: { bread: 20 } }, { cost: {}, gain: {} }],
        debt: [{ cost: { wood: 70 }, gain: {} }, { cost: {}, gain: {} }], bill: [{ cost: { food: 30 }, gain: {} }, { cost: {}, gain: {} }],
      } as Record<Fate, [{ cost: Bag; gain: Bag }, { cost: Bag; gain: Bag }]>,
    },
    /** The keep: so many archers, their damage and range. The king of a stronghold is this many times tougher. */
    archers: 4, arrow: 10, range: 34, kingTough: 3.4, kingToughCrowd: 1.6,
    /** Soldiers and medics of a stronghold have this many times the health they have in the valley, or a fight in the field is over before anybody can react. */
    soldierTough: 1.25,
    /**
     * The playground and its small dachshunds. Whoever strikes at the ruler calls all of them out, and until the last one is beaten a blow meant for him lands on a dog.
     * They bite rivals within `bite` metres of him and throw themselves in the way from `near`. One that is not beside him after `run` seconds digs a tunnel, `dig` seconds each way.
     * After `calm` quiet seconds they go home. A beaten one needs `heal` seconds in bed, new ones settle in for `fresh`, and only peace counts: nobody comes back during a siege.
     */
    pack: { dogs: 4, bite: 16, near: 9, run: 5, dig: 0.8, calm: 12, heal: 300, secondsPerSection: 30, fresh: 6, speed: 1.35 },
    /** How far one sees: from the keep, a person, a village, a tower, any other building. */
    eyes: { home: 95, unit: 42, hamlet: 40, tower: 50, house: 18 },
    /** Buildings are seen from this much farther away than people. */ sightHouse: 26,
    /**
     * Marching together: at least `men` people going `far` metres form ranks of up to `files`, `apart` and `deep` metres from each other.
     * Paces are parts of the usual one: of those who are ahead (`slow`), of those who are late (`hurry`), and of all while they wait (`wait`).
     * Whoever is more than `join` metres from his place walks alone until he catches up. All go at the pace of the slowest, so rams are never left alone;
     * they roll behind the ranks, `gear` metres from each other. While a third of the people fight, the others nearly stop (`busy`), until the last `press` metres. On the way home nobody waits for anybody: that is where the column is `home` metres or closer to the castle.
     */
    /**
     * A merchant ship sails around the land, one round in `lap` seconds, from `start` on, `off` metres beyond the edge, and then lies at anchor for `pause`. It rings its bell for a king closer than `shore` metres
     * to the edge and `sight` metres to the ship, unless he is on his own land or `escort` soldiers of his team stand within `cover` metres of him: it gives away who runs, not who leads an army. One king is rung for once in `rest` seconds, and the mark stays on the map for `mark`.
     */
    ship: { start: 300, lap: 240, pause: 300, escort: 5, cover: 22, off: 72, sight: 125, shore: 45, rest: 120, mark: 20 },
    defence: { radius: 15, follow: 8, /** Whoever is already at a rival goes so many metres past the edge of his area for him. */ after: 8, /** Bodyguards stand in rings: how far the first one is, the next ones from it, and people from each other. */ ring: 2.6, rings: 2, elbow: 2.2, /** The pace of a bodyguard who fell behind. */ hurry: 1.3, aid: 13, breach: 24, refuge: 10, panic: 3, town: 33, stepBack: 7 },
    commands: { sites: 200, waypoints: 8, pingEvery: 3, minPatrol: 6, stopSeconds: 1.5, repeatSeconds: 0.4, repeatRadius: 1.5 },
    march: { men: 5, far: 30, files: 9, maxFiles: 36, apart: 2, deep: 2.2, slow: 0.35, hurry: 1.25, wait: 0.7, join: 30, gear: 4.4, busy: 0.12, press: 40, home: 45 },
    /** What people do on their own at the sight of a rival: how close he has to be, and how far from their place they follow him. Archers who hold their place shoot as far as they can. With `crowd` a rival who has enough people on him is left to them: when everybody ran to every fight, no castle ever fell. */
    stance: { calm: { aggro: 12, leash: 20, crowd: true }, fury: { aggro: 28, leash: Infinity, crowd: false }, hold: { aggro: 6, leash: 5, crowd: false } },
    /**
     * The thick of a fight. So many blades (`ring`) go at one rival and stand `gap` metres from each other around him; whoever finds no place looks
     * for another rival, and with nobody else about he waits. Whoever strikes stands firm and gives way by only `firm` of a push; friends keep `gap` and rivals `foe` metres,
     * next to a horse `horse` and between two of them `horses`. In one step each gives way by up to `press` metres.
     * Somebody on the way to a rival turns to another one only if that one is `stick` metres closer or within reach. Soldiers whose friends fight within
     * `call` metres, or who have fought within `calm` seconds, look for rivals up to `join` metres away. On the way back to his place he turns only on somebody closer than `back`, and he does not leave
     * a rival who is within `near` metres because of his leash, up to `far` times its length. Workers are hunted only within `hunt` metres, or a village would stand without its guard. `sweep` is how far the fourth blow of a knight pushes people.
     */
    fray: { passing: 0.5, ring: 6, gap: 2.4, horse: 2.7, horses: 3.4, press: 0.4, foe: 2.8, firm: 0.7, stick: 3.5, call: 8, join: 21, calm: 6, back: 7, near: 7, far: 1.6, hunt: 7, sweep: 1 },
    /**
     * The line of battle. People sent at the same target within `mates` metres go together, and whoever shoots lets the swords pass (`yield` is his pace until then).
     * Those who shoot stop at the end of their range. With own swords within `shelter` metres and a rival sword closer than `safe`, they step back between two shots
     * at `retreat` of their pace until nobody is closer than `clear`, but never so far that the target gets out of range.
     */
    line: { mates: 22, yield: 0.5, safe: 9.5, clear: 12.5, shelter: 16, retreat: 0.7 },
    /**
     * How the lords wage war on normal: seconds before the first march, soldiers for it (`base`, one more every `per` seconds, `top` at most),
     * the time before which they march without a ram, the share of losses that sends them home, the rest after that, and the part that stays to guard.
     * `bows` archers keep the walls and all but six of them march too, one for every `mix` other soldiers, `rams` is the most they build, and `lands` is how many villages are enough.
     * Soldiers run out to meet guests this close to the keep (`meet`); with a short one they let pits and archers work first.
     * `riposte`: a troop of this size that breaks under the walls is followed home; 0 for never.
     */
    /** Castles closer than `apart` metres go to war sooner: the first march comes after this part of the usual time, with `base` soldiers, and until `bare` seconds without a ram. Their kings are as tough as in a crowd. */
    close: { apart: 220, first: 0.4, base: 6, bare: 480 },
    /** Recruit an elite only with a core of knights and supplies to replace a regular afterwards. */
    knightsPerTemplar: 5,
    lords: {
      /** `crowd` is the same for three or four kingdoms. */
      baron: { crowd: { first: 400, base: 6, per: 70, top: 24 }, first: 500, base: 8, per: 52, top: 30, bare: 0, quit: 0.3, rest: 60, guard: 0.25, bows: 6, mix: 3, lands: 99, meet: 66, rams: 7, riposte: 0 },
      gromislaw: { crowd: { first: 270, base: 5, per: 85, top: 18 }, first: 300, base: 5, per: 75, top: 20, bare: 600, quit: 0.5, rest: 25, guard: 0.12, bows: 6, mix: 3, lands: 99, meet: 66, rams: 7, riposte: 0 },
      hrabina: { crowd: { first: 600, base: 8, per: 80, top: 24 }, first: 840, base: 12, per: 90, top: 28, bare: 0, quit: 0.3, rest: 90, guard: 0.1, bows: 14, mix: 1.2, lands: 5, meet: 44, rams: 6, riposte: 12 },
    },
  },

  /**
   * How bots play. Nobody cheats: every level sees what a person would see and pays what a person would pay. `think` is the pause between
   * two looks at the land, in seconds, and `army` the most soldiers he cares to lead in the stronghold mode, `towers` how many he builds, and `stone` whether he turns to stone walls and higher towers. `clever` bots fight by the rules of
   * `tactics.ts` and keep two groups busy.
   */
  bots: {
    skill: { easy: { think: 3, army: 14, towers: 2, stone: false, clever: false }, normal: { think: 1.15, army: 99, towers: 99, stone: true, clever: false }, hard: { think: 0.6, army: 99, towers: 99, stone: true, clever: true } },
    /** The ship has rung for a rival king: so many riders and others look for him, for `search` seconds, and for `chase` more after they last saw him. */
    hunt: { least: 3, most: 6, search: 90, chase: 25, arrive: 9 },
    /** A castle that has lost `fell` soldiers more than its rival within `over` seconds is worth a visit at once, with this part of the usual army. The same part is enough when there is no room for more people. */
    masonry: { batch: 4 },
    // Review one workshop at a time. Leave a buffer between standing down and reopening.
    workforce: { share: 0.3, review: 15, stone: 120, iron: 30, reopen: 0.5 },
    prospect: { range: 215, guard: 30, force: 3, revisit: 240, stay: 85 },
    /** An ally with something to spare asks for what he lacks: every `every` seconds, `lot` at a time, keeping `keep` for himself, until he has `enough`. */
    /** A lord at the fair: he keeps `keep` of each good and sells the rest, one lot at a time, and he leads no more than `army` soldiers. */
    fair: { keep: 60, army: 5 },
    swap: { every: 90, lot: 40, keep: 20, enough: 120 },
    relations: {
      goodwill: 180, grudge: 240, pause: 75, gift: 35, trade: 30,
      // Price in units of wheat. Honoured trades help, but never buy goods below cost.
      value: { gold: 3, apples: 1, hops: 2, ale: 3, food: 1, wood: 1.4, stone: 1.7, flour: 1.6, bread: 2.2, iron: 2, arms: 5, bows: 10, armor: 14, shields: 7, gears: 34 },
      price: { ally: 1, rival: 1.25, partner: 1.1, offended: 1.55, traitor: 1.8 },
      stance: { baron: { wait: 150, memory: 1 }, gromislaw: { wait: 90, memory: 0.75 }, hrabina: { wait: 240, memory: 1.5 } },
    },
    // Decisions use map geometry and recent reports from this kingdom's own view.
    strategy: {
      memory: 210, patrolMemory: 40, radius: 32, reports: 36, losses: 3, danger: 68, tower: 85,
      guard: 3, climb: 2, bridge: 14, margin: 8, scoutTime: 50, scoutRange: 54, interval: 120,
      commit: 110, relief: 150, invasion: 8, detachment: 4, minimum: 7, safe: 0.65, observe: 26, watch: 40,
      food: 30, reserve: 100, surplus: 230, opening: 100, hold: 6,
      style: {
        gromislaw: { bodyguards: 1, scout: 140, raid: 175, risk: 0.65, blockade: 0, prize: 42, window: 50 },
        hrabina: { bodyguards: 2, scout: 320, raid: 700, risk: 1.4, blockade: 180, prize: 0, window: 35 },
        baron: { bodyguards: 2, scout: 240, raid: 390, risk: 1, blockade: 85, prize: 15, window: 40 },
      },
    },
    negotiation: { first: 180, reserve: 65, force: 8, ratio: 2, recover: 0.6, nearby: 70, decide: 3 },
    fronts: { review: 45, lead: 2, pressure: 36, switchCost: 12, nearer: 20 },
    artillery: { walls: 8, towerWeight: 4, minimum: 6, second: 18, memory: 240, column: 14, surplus: 85 },
    siegePlan: { setbacks: 2, stand: 66, barrage: 60, approach: 5, /** From the meeting point the guns roll this much farther to get a wall in range. */ roll: 18, ramReach: 46, breach: 13, damaged: 16, gate: 6, escort: 2, screen: 9, danger: 29, hold: 4, supply: 10, tower: 18, economy: 12 },
    // Detachments for flags, regrouping after a failed assault and avoiding decoys.
    campaign: { flank: 1.15, escort: 6, commit: 6, raid: 6, sortie: 4, search: 23, relief: 90, muster: 600, reserve: 0.4, stalled: 330, siege: 840, force: 35, campaignGuard: 0.08, regroup: 50, bait: 2, outer: 36, recruits: 20, near: 110 },
    /** The answer to a village taken away: `step` more people after every loss, `odds` times those seen within `near` metres of it, never over `most` or this `share` of the army. The winners stay for `stay` seconds, and after `forget` seconds all is forgotten. */
    grudge: { step: 4, odds: 1.4, near: 30, most: 14, share: 0.5, stay: 30, forget: 480 },
    /** At the side of a rival king `unguard` people go for each fighter who shields him, then `most` for him and the others for guards within `cover` metres of him. Each man already sent at a guard makes him look `spread` metres farther away; the present rival counts as `stick` metres closer. */
    storm: { unguard: 2, most: 8, cover: 26, spread: 4, stick: 6 },
    counter: { fell: 8, over: 80, part: 0.6 },
    /** Wounded people leave below `weak` and come back above `well`. A fight is lost when the rival is `nerve` times stronger within `near` metres; then everybody runs for `run` seconds. A tower counts as `tower` knights. In the last circle the king keeps this `shield` of the army. In the stronghold mode a march that failed teaches: the next one waits for `lesson` more soldiers and at least `pause` seconds. There, whoever has a rival within reach turns to a weaker one only below `swap` of the strength of the first. */
    tactics: { swap: 0.7, weak: 0.3, well: 0.85, nerve: 1.6, near: 26, run: 12, tower: 1.5, shield: 0.4, lesson: 5, pause: 75 },
    /**
     * The lords in the hooded mode: soldiers for a raid on the rival castle, most towers, guards of the king, peasants, seconds before
     * the first false crown and between two of them, the part of witches among soldiers, and how fresh a trail has to be.
     */
    hoods: {
      baron: { raid: 14, towers: 5, walls: 7, guards: 0, hands: 12, crown: 90, crowns: 100, witch: 0.5, trail: 28 },
      gromislaw: { raid: 8, towers: 1, walls: 0, guards: -1, hands: 10, crown: 260, crowns: 260, witch: 0.34, trail: 45 },
      hrabina: { raid: 18, towers: 5, walls: 7, guards: 2, hands: 12, crown: 150, crowns: 140, witch: 0.5, trail: 20 },
    },
  },

  captureTime: 8,
  captureRadius: 8,
  /** Seconds between two entries in the books that the last screen shows. */
  tally: 15,

  printEvery: 2.6,
  printLife: 60,
  /** A false crown: this unit leaves golden footprints, just like the king. */
  crownCost: 10,
  crownTime: 60,

  zoneWarn: 570,
  zoneStart: 600,
  zoneEnd: 900,
  zoneFrom: 226,
  zoneTo: 34,
  zoneGrace: 10,
  allUnmasked: 960,
  hardEnd: 1080,
} as const;

/** Round small purchases up to a whole coin so splitting a lot never gives a discount. */
export function smallPurchase(good: Commodity) {
  const { prices, small } = CFG.siege.civic;
  const [lot, price] = prices[good], amount = small[good];
  return { amount, gold: Math.ceil(price * amount / lot) };
}

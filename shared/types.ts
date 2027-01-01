import type { Trek } from './trail.ts';
import type { DeedView, Way } from './deeds.ts';
import type { MapId } from './map.ts';
/** A kingdom: its corner of the map, up to four of them. Who plays with whom is a matter of teams. */
export type Side = 0 | 1 | 2 | 3;
/** How a player dresses his people. Looks only. `queen` puts a queen in the place of the king. */
export interface Look { skin: number; trim: number; hair: number; extra: number; queen: boolean }
export const ARSENAL = ['bowyer','shieldmaker','armorer','engineer'] as const;
export type ArsenalShop = typeof ARSENAL[number];
/** Where goods are kept. Each kingdom puts up its own, where it likes. */
export const STORES = ['barn','depot','armory'] as const;
export type Storehouse = typeof STORES[number];
export const EQUIPMENT = ['bows','shields','armor','gears'] as const;
export type Equipment = typeof EQUIPMENT[number];
export const YARD_SECTIONS = ['dogrun', 'dogpond'] as const;
export type YardSection = typeof YARD_SECTIONS[number];
export const isYardSection = (kind: string): kind is YardSection => kind === 'dogrun' || kind === 'dogpond';
export type Role = 'king' | 'knight' | 'templar' | 'medic' | 'thief' | 'witch' | 'peasant' | 'tower' | 'wall' | 'trap' | 'wolf' | 'troll' | 'gate' | 'barracks' | 'cottage' | 'house' | 'lair' | 'ram' | 'catapult' | 'hut' | 'farm' | 'quarry' | 'mill' | 'bakery' | 'archer' | 'bomber' | 'spear' | 'rider' | 'shaft' | 'smithy' | 'orchard' | 'hopyard' | 'brewery' | 'inn' | 'market' | ArsenalShop | Storehouse | YardSection | 'well' | 'playground' | 'dog';
export type Boon = 'might' | 'swift' | 'sight';
export type Buyable = 'peasant' | 'knight' | 'templar' | 'medic' | 'thief' | 'witch' | 'ram' | 'catapult' | 'archer' | 'bomber' | 'spear' | 'rider';
/** What a fighter does when he sees a rival: goes after him wherever he runs, or keeps his place. Without either he fights whoever comes close and returns. */
export type Stance = 'fury' | 'hold';
/** What can be put up in one place. `shaft` is an iron mine. */
export type Build = 'tower' | 'trap' | 'gate' | 'barracks' | 'cottage' | 'hut' | 'farm' | 'quarry' | 'mill' | 'bakery' | 'shaft' | 'smithy' | 'orchard' | 'hopyard' | 'brewery' | 'inn' | 'market' | ArsenalShop | Storehouse | YardSection | 'well' | 'playground';
/** `hoods`: find the hidden king. `siege`: build a stronghold and take the other one. */
export type GameMode = 'hoods' | 'siege';
/** Whose manners a bot has, in both modes: patient and tricky, bold and hasty, or waiting for guests. */
export type Lord = 'baron' | 'gromislaw' | 'hrabina';
/** How well a bot plays. */
export type Skill = 'easy' | 'normal' | 'hard';
/** `food` is grain, `arms` are swords and lances from the smithy. */
export const GARDEN_CROPS = ['apples', 'vegetables', 'pears', 'pumpkins'] as const;
export type GardenCrop = typeof GARDEN_CROPS[number];
export type Goods = 'food' | 'wood' | 'stone' | 'flour' | 'bread' | 'iron' | 'arms' | 'apples' | 'hops' | 'ale' | 'gold' | Equipment;
/** New kinds go to the end: the books of a match keep them by their place here. */
export const KINDS_OF_GOODS: readonly Goods[] = ['food', 'wood', 'stone', 'flour', 'bread', 'iron', 'arms', 'apples', 'hops', 'ale', 'gold', ...EQUIPMENT];
/** All but grain and timber exist only in the stronghold mode. */
export type Stock = Record<'food' | 'wood', number> & { stone?: number; flour?: number; bread?: number; iron?: number; arms?: number; apples?: number; hops?: number; ale?: number; gold?: number } & Partial<Record<Equipment,number>>;
/** An amount of each kind of goods. */
export type Bag = Partial<Record<Goods, number>>;

/** Only resources still needed for a purchase. Stock may accrue fractionally. */
export function shortfall(stock: Stock, cost: Bag): Bag | null {
  let missing: Bag | null = null;
  for (const key in cost) {
    const k = key as Goods, n = Math.ceil((cost[k] ?? 0) - (stock[k] ?? 0));
    if (n > 0) (missing ??= {})[k] = n;
  }
  return missing;
}

/** Something one kingdom proposed to another. Only the two of them know about it. */
export type Terms = { kind: 'demand'; hamlet: number } | { kind: 'joint'; target: Side };
export interface Accord { from: Side; to: Side; left: number; terms: Terms; protected: number[]; marchIn: number }
export interface Offer { id: number; from: Side; to: Side; kind: 'trade' | 'pact' | Terms['kind']; terms?: Terms; give: Bag; want: Bag; /** Seconds until it is withdrawn. */ left: number }
/** A question the advisor asks. `debt` and `bill` only ever follow an answer of somebody else. */
export type Fate = 'merchant' | 'refugees' | 'loggers' | 'cake' | 'birthday' | 'granary' | 'bet' | 'auction' | 'cook' | 'loan' | 'goat' | 'letter' | 'debt' | 'bill';
export interface Card { id: number; kind: Fate; /** The kingdom it is about. */ who: Side; left: number }
/** What came of an answer, one's own or somebody else's. */
export type FateNews = 'guests' | 'gift' | 'empty' | 'robbed' | 'loot' | 'caught' | 'captives' | 'warned' | 'thanks' | 'betOn' | 'betOff' | 'betWon' | 'betLost' | 'bidWon' | 'bidLost' | 'bidTie' | 'cook' | 'lent' | 'noLoan' | 'repaid' | 'unpaid' | 'goat' | 'paid' | 'unpaidBill' | 'letter' | 'readout' | 'quit' | 'shunned' | 'alone';
export type Mode = 'idle' | 'walk' | 'fight' | 'work';
/** How hard a side has it: easier, even or harder. See `CFG.handicap`. */
export type Level = 'light' | 'even' | 'heavy';
export type Weather = 'sun' | 'rain' | 'fog' | 'storm';
export interface P { x: number; z: number }

/** Intentions a client may send. Everything is validated on the server. */
export type Rate = 0 | 1 | 2 | 3 | 4;
export type Commodity = Exclude<Goods,'gold' | Equipment>;
/** What a market does on its own: it buys while there is less than `buy` and sells what lies above `sell`. */
export type Standing = Partial<Record<Commodity, { buy: number; sell: number | null }>>;
export interface Council { tax: Rate; ration: Rate; mood: number; target: number; served: boolean; varied: boolean }
export const VILLAGE_WORKS = ['granary', 'sawmill', 'stable', 'fair', 'watch', 'post'] as const;
export type VillageWork = typeof VILLAGE_WORKS[number];
export interface Improvement { kind: VillageWork; left: number }
export type Kingdom = 'march' | 'forge' | 'grove';
/** `yard` is a rectangle between two corners, which may lie under houses as well. */
export interface Road extends P { bx:number; bz:number; paved:boolean; yard?:true }
export type CampKind = 'guard' | 'trade' | 'wood';
export interface Camp extends P { kind:CampKind; taken?:true; progress?:number }
export type Order =
  | { t:'charter'; kind:Kingdom }
  | ({ t:'road' } & P & { bx:number; bz:number; yard?:true; paved?:boolean })
  | { t:'pave' | 'unroad'; index:number; x:number; z:number; bx:number; bz:number }
  | { t: 'policy'; key: 'tax' | 'ration'; value: Rate }
  | { t: 'trade'; good: Commodity; buy: boolean; small?: true }
  | { t: 'standing'; good: Commodity; buy: number; sell: number | null }
  | { t: 'move'; ids: number[]; x: number; z: number; append?: boolean; formation?: { angle: number; files: number } }
  | { t: 'escort'; ids: number[]; id: number }
  | { t: 'defend'; ids: number[]; x: number; z: number }
  | { t: 'patrol'; ids: number[]; x: number; z: number }
  | { t: 'rally'; point: P | null }
  | { t: 'ping'; x: number; z: number }
  | { t: 'attack'; ids: number[]; target: string }
  | { t: 'gather'; ids: number[]; site: number }
  | { t: 'guard'; ids: number[] }
  | { t: 'stance'; ids: number[]; stance: Stance | null }
  | { t: 'stop'; ids: number[] }
  | { t: 'buy'; role: Buyable }
  | { t: 'crown'; id: number }
  | { t: 'build'; ids: number[]; x: number; z: number; what: Build; plan?: true; /** Quarter turns to the left. Without it the front faces south. */ turn?: 1 | 2 | 3 }
  /** A line of wall from a to b. */
  | { t: 'wall'; ids: number[]; ax: number; az: number; bx: number; bz: number; diagonal?: boolean; plan?: true }
  /** Strengthen the castle. */
  | { t: 'fort' }
  | { t: 'develop'; hamlet: number; work: VillageWork }
  /** Finish or repair an own building. */
  | { t: 'help'; ids: number[]; id: number }
  | { t: 'upgrade'; id: number }
  | { t: 'production'; id: number; paused: boolean; all: boolean }
  | { t: 'undo' }
  | { t: 'unqueue'; id: number }
  | { t: 'rebuild'; id?: number }
  | { t: 'dismiss'; id: number }
  /** Take down an own building. */
  | { t: 'raze'; id: number }
  /** Climb an own wall, gate or tower. */
  | { t: 'man'; ids: number[]; id: number }
  /** Offer goods for goods. With nothing in return it is a gift, and it arrives at once. */
  | { t: 'offer'; to: Side; give: Bag; want: Bag }
  /** Propose an alliance. */
  | { t: 'pact'; to: Side }
  | { t: 'propose'; to: Side; terms: Terms }
  | { t: 'answer'; id: number; yes: boolean; tribute?: true }
  /** Answer the advisor: the first or the second way. */
  | { t: 'choose'; id: number; pick: 0 | 1 }
  /** Leave the own allies. */
  | { t: 'betray' };

export interface MyUnit extends P {
  facing?: number;
  kit?: Equipment;
  id: number; role: Role; mode: Mode; hp: number; masked: boolean; guard: boolean; shield: boolean; vet: boolean; victories?: number;
  crown: number; hidden: boolean; outside: number; seen: boolean; site: number | null; load: Goods | null;
  /** Where this unit is heading, or whom it fights. */
  aim: { x: number; z: number; foe: boolean } | null;
  /** Stands on a wall. */
  high?: boolean;
  /** A templar nearby takes the edge off every blow. */
  ward?: boolean;
  /** Only his own player knows. */
  stance?: Stance;
  route?: P[];
  patrol?: boolean;
  duty?: P & { escort?: number };
}
/** What a player may know about a rival unit. `role` and `hp` exist only while it is unmasked. */
export interface Foe extends P { wagon?: true; id: string; side: Side; mode: Mode; masked: boolean; load: Goods | null; role?: Role; hp?: number; vet?: boolean; high?: boolean }
/** `key` is what an attack order names. `built` and `up` run from 0 to 1; `up` is null unless an upgrade is under way. */
export interface TowerView extends P { crop?: GardenCrop; burning?: boolean; kind: Build | 'wall'; rot: number; key: string; id: number | null; side: Side; level: number; hp: number; built: number; up: number | null; /** Own workplaces: how many work there, and how many could. */ crew?: [number, number]; shift?: { seconds: number; work: number; travel: number; output: number }; /** Own shop only. Existing paid batches may still be delivered. */ paused?: boolean; /** Own workplaces: what the people there wait for. For woodcutters that is `wood`: no tree is left. */ lack?: Goods; /** Playgrounds: how many small dachshunds are at play, and how many are in bed with their wounds. */ pups?: [number, number]; /** Own smithy: enough arms in store, so the smith rests. */ full?: boolean }
/** A rival footprint. Golden ones belong to a king, or to someone who pretends. */
export interface Print extends P { a: number; king: boolean; age: number }

export type Blow = 'stone' | 'fire' | 'blade' | 'sweep' | 'stab' | 'magic' | 'arrow' | 'bomb' | /** With a long spear. */ 'thrust' | /** Of a rider who has gathered speed. */ 'charge';
export type GameEvent =
  /** A blow begins at (fx, fz), aimed at (x, z), and lands `t` seconds later. */
  /** Fire lands on a spot this player sees. */
  | { e: 'blast'; x: number; z: number; /** A bomb, not a whole fire. */ small?: boolean }
  | { e: 'wind'; x: number; z: number; fx: number; fz: number; kind: Blow; t: number; side: Side }
  /** Someone of `side` is hurt by `n`. */
  | { e: 'hit'; flaming?: true; x: number; z: number; fx: number; fz: number; kind: Blow; n: number; side: Side; king: boolean }
  /** A medic has closed some of the wounds of whoever stands here. */
  | { e: 'cure'; x: number; z: number }
  | { e: 'slain'; x: number; z: number; mine: boolean; role: Role; side: Side }
  | { e: 'found'; x: number; z: number }
  | { e: 'alarm'; x: number; z: number; king: boolean }
  | { e: 'gain'; x: number; z: number; n: number; kind: Goods; loot: boolean }
  /** A king fell, and his kingdom with him. The others play on. */
  | { e: 'fallen'; side: Side }
  | { e: 'tree'; x: number; z: number; forest: number }
  | { e: 'ping'; side: Side; x: number; z: number }
  /** The ship has seen the king of `side` hiding by the sea. Everybody hears its bell. */
  | { e: 'bell'; side: Side; x: number; z: number }
  | { e: 'raid'; hamlet: number }
  | { e: 'captured'; hamlet: number; side: Side }
  | { e: 'spawn'; role: Role }
  | { e: 'zone'; stage: 'warn' | 'start' | 'unmask' }
  | { e: 'zoneLoss'; role: Role }
  | { e: 'built'; x: number; z: number; level: number; kind: Build | 'wall' }
  | { e: 'fort'; level: number }
  | { e: 'trap'; x: number; z: number }
  | { e: 'chest'; x: number; z: number; gift: Goods | 'knight' | 'wolves' | 'boon'; n: number }
  | { e: 'boon'; kind: Boon; mine: boolean; side: Side }
  | { e: 'vet'; x: number; z: number; role: Role }
  | { e: 'weather'; kind: Weather }
  | { e: 'offer'; from: Side; kind: Offer['kind'] }
  /** Goods changed hands with `with`. `asked` is true for the side that proposed it. */
  | { e: 'deal'; with: Side; gave: Bag; got: Bag; asked: boolean }
  | { e: 'fate'; news: FateNews; who: Side }
  /** The dachshunds of `side` ran out to defend their ruler, were all beaten, or went back to play. */
  | { e: 'pack'; side: Side; now: 'out' | 'down' | 'home' }
  | { e: 'refused'; by: Side; kind: Offer['kind'] }
  | { e: 'agreed'; with: Side; result: 'tribute' | 'cession' | 'joint' }
  | { e: 'pact'; a: Side; b: Side }
  /** `by` left his allies, and `n` of his soldiers went over to `heir`. */
  | { e: 'betrayed'; by: Side; heir: Side; n: number; was: Side[]; /** The pact had no rival left, so nobody was betrayed. */ fair?: boolean }
  /** Beasts of a wave howl by a road to the first castle, and a while later they `come`. */
  | { e: 'horde'; x: number; z: number; road: Way; wave: number; come: boolean }
  /** A freed village gives `n` volunteers. */
  | { e: 'band'; x: number; z: number; n: number }
  /** The fair is after another good. */
  | { e: 'craze'; good: Commodity }
  /** The bell has tolled: points by team. */
  | { e: 'toll'; gain: number[] }
  /** The last common rival has fallen, and friends by pact are left. */
  | { e: 'truce' }
  | { e: 'denied'; missing?: Bag; why: Goods | 'yard' | 'keep' | 'citadel' | 'market' | 'limit' | 'place' | 'ground' | 'steep' | 'far' | 'close' | 'castle' | 'taken' | 'many' | 'full' | 'barracks' | 'hands' | 'shunned' | 'ore' | 'rock' | 'ally' | 'march' };

/** A villager who works for the player on his own. */
export interface Folk extends P { wagon?: true; id: number; mode: Mode; hp: number; load: Goods | null }
export interface HamletView { works?: Improvement[]; owner: Side | null; flag: { side: Side; k: number; paused: boolean } | null; visible: boolean }

export interface SitePlan extends P {
  id: number; kind: Build | 'wall'; rot: number; wood: number; ruin?: true;
}
export interface Spoils extends P { kind: Goods; amount: number; left: number }
export interface Snapshot {
  /** Seconds left in which no kingdom may harm another. */
  armistice?: number;
  /** The goal of a skirmish that has one of its own. Everybody knows all of it. */
  deed?: DeedView;
  /** What this side may never build in this match. */
  banned?: Build[];
  spoils?: Spoils[];
  buckets?: (P & { id: number; full: boolean })[];
  sites?: SitePlan[];
  /** The owner's next isolated garden, for the placement preview. */
  nextCrop?: GardenCrop;
  rally?: P;
  time: number; side: Side;
  stock: Stock; queue: { id?: number; role: Role; left: number; kit?: Equipment }[];
  units: MyUnit[]; foes: Foe[]; /** People of allies. */ mates: Foe[]; towers: TowerView[]; weather: Weather;
  /** Chests in sight. */
  chests: P[];
  /** Shrines: seconds until ready (0 means now) and, in sight, how far someone has prayed. */
  shrines: { rest: number; k: number }[];
  boon: { kind: Boon; left: number } | null;
  /** Level of the own castle, and of the others by side while they are in sight. */
  castle: number; castles: (number | null)[]; limit: number;
  /** By side: whose king has fallen. */
  out: boolean[];
  kingdom?: Kingdom;
  roads?: Road[];
  camps?: Camp[];
  hamlets: HamletView[];
  /** Forests in sight only: [index, trees felled]. */
  forests: [number, number][];
  prints: Print[];
  events: GameEvent[];
  zone: number | null;
  /** Siege only. Villagers at work, and damaged houses and lairs in sight: [index in `STANDING`, health], 0 for a ruin. */
  folk: Folk[]; standing: [number, number][];
  /** Everyone in the castle, soldiers included, and how many are free for work or for the army. */
  people: number; free: number;
  /** Siege only: the team of every side right now, who has ever broken an alliance, and offers from and to this side. */
  teams?: number[]; traitors?: Side[]; offers?: Offer[];
  accords?: Accord[]; proposalWait?: number;
  /** Siege only: how much of each kind of goods comes in or goes out in a minute, without purchases. */
  council?: Council; /** What his own market was told. */ deals?: Standing;
  flow?: Record<Goods, number>;
  /** Siege only: own and allied dachshunds that are out defending their ruler. Those of rivals are among `foes`. */
  dogs?: Foe[];
  /** Siege only: the question the advisor asks this side right now. */
  card?: Card | null;
}

export type EndReason = 'king' | 'zone' | 'hamlets' | 'goods' | 'draw' | 'left' | 'surrender' | /** Skirmishes of the trail with a goal of their own. */ 'dawn' | 'dusk' | 'rout' | 'purse' | 'toll';
export interface Summary {
  /** The team that won, and the team of every side. */
  winner: number | null; teams: number[]; reason: EndReason; time: number;
  units: { side: Side; role: Role; lostAt: number | null; victories?:number }[];
  kingdoms?: (Kingdom|null)[];
  spoils?: number[];
  paved?: number[];
  paths: P[][];
  crowns: { side: Side; time: number; x: number; z: number }[];
  captures: { side: Side; time: number; hamlet: number }[];
  earned: number[];
  kills: number[];
  /** What every side has gathered of each kind so far, in the order of `KINDS_OF_GOODS`, once every `CFG.tally` seconds and at the end. */
  goods: number[][][];
}

/** A land of the stronghold mode, or whichever comes. */
export type Land = MapId | 'any';
/** One of the four chairs at the table. Bots and people sit alike. */
export interface Chair { kind: 'open' | 'closed' | 'human' | Skill; /** For bots: whose manners. */ lord: Lord; name: string; look: Look; ready: boolean; online: boolean; level: Level; team: number }
/** One kingdom of a match, listed by side. */
export interface Realm { name: string; look: Look; level: Level; team: number; bot: boolean; lord: Lord }

/** Who runs a match of the stronghold mode: the server, or the computer of the host. */
export type Reckon = 'server' | 'host';
/** Everything needed to run a match away from the server. `people` are the sides that want to see it, `mine` the one at that computer. */
export interface Plan { seed: number; map: MapId; levels: Level[]; teams: number[]; bots: { side: Side; skill: Skill; lord: Lord }[]; people: Side[]; mine: Side }

export type ServerMsg =
  | { m: 'room'; code: string; seat: number; token: string; chairs: Chair[]; game: GameMode; /** The land the host has picked, or `any`. */ land: Land; /** Whose computer runs the match. */ reckon: Reckon; phase: 'lobby' | 'play' | 'end'; /** A skirmish of the trail, whose terms are fixed. */ trek?: Trek }
  | { m: 'start'; game: GameMode; map: MapId; side: Side; realms: Realm[] }
  | { m: 'snap'; s: Snapshot }
  /** For the player whose computer is to run the match. Without a plan: the one that should be running there already. */
  | { m: 'engine'; key: string; plan: Plan | null }
  /** The computer that ran the match is gone, and the match with it. */
  | { m: 'off' }
  | { m: 'pause'; left: number | null }
  | { m: 'end'; summary: Summary; side: Side }
  | { m: 'error'; code: 'noroom' | 'full' | 'bad' | /** Another version of the rules. */ 'old' };

export type ClientMsg =
  | { m: 'create'; name: string; /** Version of the rules. */ v?: string }
  | { m: 'join'; code: string; name: string; token?: string; v?: string }
  | { m: 'ready'; on: boolean }
  | { m: 'look'; look: Look }
  /** Sets how hard a seat has it, or its team. Guests may change their own, the host all. */
  | { m: 'level'; seat: number; level: Level }
  | { m: 'team'; seat: number; team: number }
  /** The host opens or closes a chair, or puts a bot there. */
  | { m: 'chair'; seat: number; kind: 'open' | 'closed' | Skill }
  /** The host chooses whose manners a bot has. */
  | { m: 'lord'; seat: number; lord: Lord }
  /** The host chooses the mode. */
  | { m: 'game'; game: GameMode }
  /** The host chooses the land of the stronghold mode. */
  | { m: 'land'; land: Land }
  /** The host chooses whose computer runs the match. */
  | { m: 'reckon'; by: Reckon }
  /** The page that ran the match has started anew and has nothing to go on with. */
  | { m: 'lost' }
  | { m: 'order'; o: Order }
  | { m: 'surrender' }
  | { m: 'leave' };

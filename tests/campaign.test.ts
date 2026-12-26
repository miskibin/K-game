import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CFG } from '../shared/config.ts';
import { CASTLES, HAMLETS, dist } from '../shared/map.ts';
import { Siege } from '../shared/siege.ts';
import { Warlord } from '../shared/warlord.ts';

function front() {
  const s = new Siege(17), bot = new Warlord(0, 'normal', () => 0.5);
  for (let i = 0; i < 23; i++) s.add(0, 'knight', CASTLES[0]);
  const v = s.view(0);
  v.time = 700;
  const near = HAMLETS.map((h, i) => ({ i, d: dist(h, CASTLES[0]) })).sort((a,b) => a.d - b.d)[0].i;
  v.hamlets.forEach((h,i) => h.owner = i === near ? 1 : null);
  return { s, v, bot, near };
}

test('a lost village gets a respite even across a reload, then a small party returns', () => {
  const { v, bot, near } = front();
  v.events = [{ e: 'captured', side: 1, hamlet: near }];
  const raid = (b: Warlord) => b.think(v).flatMap(o => o.t === 'move' && dist(o, HAMLETS[near]) < 1 ? o.ids : []);
  assert.equal(raid(bot).length, 0);
  const loaded = new Warlord(0, 'normal', () => 0.5);
  loaded.restore(structuredClone(bot.checkpoint()));
  v.events = []; v.time += 15;
  assert.equal(raid(loaded).length, 0);
  v.time += CFG.bots.campaign.relief;
  const party = raid(loaded);
  assert.ok(party.length > 0 && party.length <= CFG.bots.campaign.raid);
});

test('one visible scout outside the keep cannot repeatedly cancel a ready assault', () => {
  const { s, v, bot } = front();
  s.add(0, 'ram', CASTLES[0]); v.units = s.view(0).units;
  v.foes = [{ x: CASTLES[0].x + 48, z: CASTLES[0].z, role: 'thief', side: 1, id: 'scout', hp: 1, mode: 'walk', masked: false, load: null }];
  for (const t of [700, 710, 720]) {
    v.time = t;
    const orders = bot.think(v);
    assert.ok(orders.some(o => o.t === 'move' && dist(o, CASTLES[1]) < 100));
    assert.ok(orders.every(o => o.t !== 'attack' || o.ids.length <= 2));
  }
});

test('artillery in fog draws scouts to the struck wall, a visible gun can be targeted directly', () => {
  const {v,bot}=front(), yard=CASTLES[0], x=yard.x+24, z=yard.z;
  v.events=[{e:'hit',x,z,fx:x,fz:z,kind:'stone',side:0,n:86,king:false}];
  const orders=bot.think(v);
  assert.ok(!orders.some(o=>o.t==='attack'));
  assert.ok(orders.some(o=>o.t==='move' && o.x>x && o.ids.length===CFG.bots.campaign.bait));
  v.events=[]; v.time+=15;
  v.foes=[{x:x+41,z,role:'catapult',side:1,id:'gun',hp:1,mode:'fight',masked:false,load:null}];
  const strike=bot.think(v).filter(o=>o.t==='attack');
  assert.ok(strike.some(o=>o.target==='gun' && o.ids.length===CFG.bots.campaign.sortie));
});

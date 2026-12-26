import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Warlord } from '../shared/warlord.ts';
import { Siege } from '../shared/siege.ts';
import { CFG } from '../shared/config.ts';
import type { Offer, Side, Snapshot } from '../shared/types.ts';

const teams = [0, 1, 2, 3];
const setup = () => new Siege(17, CFG.siege.start, ['even','even','even','even'], teams).view(0);
const lord = () => new Warlord(0, 'normal', () => 0, teams, 'hrabina');
const pact = (from: Side, id = from + 10): Offer => ({ from, id, to: 0, kind: 'pact', give: {}, want: {}, left: 30 });
function answers(b: Warlord, s: Snapshot, time: number, offers: Offer[], events: Snapshot['events'] = []) {
  return b.think({ ...s, time, offers, events }).flatMap(o => o.t === 'answer' ? [o.yes] : []);
}

test('the countess remembers who robbed her across a reload, without blaming another kingdom', () => {
  const b = lord(), s = setup();
  answers(b, s, 250, [], [{ e: 'fate', news: 'robbed', who: 1 }]);
  const next = lord(); next.restore(structuredClone(b.checkpoint()));
  assert.deepEqual(answers(next, s, 300, [pact(1),pact(2)]), [false,true]);
  assert.deepEqual(answers(next, s, 500, [pact(1,21)], [{ e: 'deal', with: 1, got: { wood: 80 }, gave: {}, asked: false }]), [false]);
  assert.deepEqual(answers(next, s, 620, [pact(1,22)]), [true]);
  s.traitors = [1];
  assert.deepEqual(answers(next, s, 800, [pact(1,23)]), [false]);
});

test('penny gifts and rerolling offers do not buy a pact, genuine help can', () => {
  const b = lord(), s = setup();
  const gifts = Array.from({length: 50}, () => ({e:'deal' as const, with:1 as const, got:{food:1}, gave:{}, asked:false}));
  assert.deepEqual(answers(b,s,20,[pact(1),pact(2)], [...gifts, {e:'fate', news:'repaid', who:2}]), [false,true]);
  assert.deepEqual(answers(b,s,28,[pact(1,40)], [{e:'fate', news:'repaid', who:1}]), [false]);
  assert.deepEqual(answers(b,s,110,[pact(1,41)]), [true]);
});

test('simultaneous trades cannot collectively strip the reserve or wash the same resource', () => {
  const s = setup(); s.stock.stone = 50;
  const trade = (from: Side): Offer => ({ ...pact(from), kind:'trade', give:{ wood:100 }, want:{ stone:30 } });
  assert.deepEqual(answers(lord(),s,50,[trade(1),trade(2),{...trade(3),give:{stone:100},want:{stone:5}}]), [true,false,false]);
});

test('a ruler making the offer never rounds a rate down to a resale discount', () => {
  const b = lord(), s = setup();
  b.think({ ...s, time:2 });
  // 60 wood used to cost 80 food while the reverse transaction valued it at 84.
  s.stock = { wood:300, food:5, bread:80, stone:70, iron:65 };
  b.kin = [0,2,3];
  s.teams = [0,0,1,1];
  const offer = b.think({ ...s, time:450 }).find(o => o.t === 'offer');
  assert.ok(offer);
  assert.equal(offer.to,1);
  assert.equal(offer.give.wood,60);
  assert.equal(offer.want.food,84);
});

test('iron and weapons have a trade value and the armoury cannot be drained below reserve', () => {
  const s = setup();
  s.stock.arms = 15;
  const trade = (from: Side, iron:number): Offer => ({ ...pact(from), kind:'trade', give:{ iron }, want:{ arms:5 } });
  assert.deepEqual(answers(lord(),s,50,[trade(1,10),trade(2,80),trade(3,80)]), [false,true,false]);
});

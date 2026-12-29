import test from 'node:test';
import assert from 'node:assert/strict';
import { Spacing } from '../client/src/world/spacing.ts';
import { OPEN, useMap } from '../shared/map.ts';
import { dress } from '../client/src/skins.ts';
import { mannequin, walkingTurn, type PreviewRole } from '../client/src/world/figure.ts';

const floor = (x:number) => .04*x;
function person(key:string,x:number,z:number,wx=0) {
  const pos={x,y:floor(x),z};
  return {key,x,z,ground:pos.y,wx,wz:0,pos,fig:{root:{position:pos}}};
}
test('a porter passes the royal mantle without changing his simulation position',()=>{
  const king=person('m1',-140.18,-87.56), porter=person('w118',-139.11,-88.11);
  const spacing=new Spacing();
  spacing.add(king,true,false,false);
  spacing.add(porter,false,false,false);
  spacing.resolve(floor);
  assert.ok(Math.hypot(king.pos.x-porter.pos.x,king.pos.z-porter.pos.z)>=2.049);
  assert.ok(Math.abs(king.x-king.pos.x)<.16);
  assert.equal(porter.x,-139.11);
  assert.equal(porter.z,-88.11);
  assert.ok(Math.abs(porter.pos.y-floor(porter.pos.x))<1e-6);
});
test('opposing walkers keep their passing sides before, during and after a crossing',()=>{
  const spacing=new Spacing();
  for(const x of [-.8,-.4,0,.4,.8]){
    const a=person('w2',x,0,3), b=person('w5',-x,0,-3);
    spacing.add(a,false,false,false);
    spacing.add(b,false,false,false);
    spacing.resolve(floor);
    assert.ok(a.pos.z>0 && b.pos.z<0);
    assert.ok(Math.hypot(a.pos.x-b.pos.x,a.pos.z-b.pos.z)>1.719);
  }
});
test('station anchors, empty frames and the edge of a bridge',()=>{
  const spacing=new Spacing();
  const baker=person('w7',0,0),visitor=person('w8',1,0);
  spacing.add(baker,false,true,false);
  spacing.add(visitor,false,false,false);
  spacing.resolve(floor);
  assert.equal(baker.pos.x,0);
  assert.equal(visitor.pos.x,1.72);
  spacing.resolve(floor);
  assert.equal(visitor.pos.x,1.72);
  visitor.pos.x=1;
  spacing.add(baker,false,true,false);
  spacing.add(visitor,false,false,false);
  spacing.resolve(()=>-3);
  assert.equal(visitor.pos.x,1);
});
test('the wardrobe builds the chosen game mode without changing the map',()=>{
  useMap('valley');
  const roles:PreviewRole[]=['king','knight','thief','peasant','templar'];
  for(const role of roles)for(const queen of [false,true]){
    const skin=dress({queen,skin:0,trim:1,hair:2,extra:4});
    for(const g of mannequin(skin,role,true)){
      assert.ok(g.attributes.position.count>0);
      assert.equal(g.attributes.color.count,g.attributes.position.count);
      assert.ok(g.attributes.position.array.every(Number.isFinite));
      g.dispose();
    }
    assert.equal(OPEN,false);
  }
});

test('a porter starts going around cattle before contact and returns to his path',()=>{
  const s=new Spacing(), a=person('w7',-6,0,4);
  const cow={x:0,y:0,z:0};
  let last=0;
  for(let i=0;i<=180;i++){
    a.x=a.pos.x=-6+i/15; a.pos.z=0; a.ground=a.pos.y=floor(a.x);
    s.add(a,false,false,false); s.obstacle(cow,1.3); s.resolve(floor,1/60);
    assert.ok(Math.abs(a.pos.z-last)<=.151);
    if (i===55) assert.ok(Math.abs(a.pos.z)>.1);
    if (i===90) assert.ok(Math.abs(a.pos.z)>2.1);
    last=a.pos.z;
  }
  assert.equal(cow.z,0);
  assert.equal(a.pos.z,0);
});

test('a villager turning back does not spin as heading crosses the angle seam',()=>{
  let yaw=0,rate=0,travel=0;
  for(let i=0;i<100;i++){
    const target=Math.PI+(i%2?.025:-.025);
    rate=walkingTurn(target-yaw,rate,1/60);
    assert.ok(Math.abs(rate)<=5.8);
    yaw+=rate/60;
    travel+=Math.abs(rate)/60;
  }
  assert.ok(Math.abs(yaw-Math.PI)<.04);
  assert.ok(travel<3.6);
});

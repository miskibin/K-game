import * as THREE from 'three';
import { boat } from './boats.ts';
import { belfry } from './belfry.ts';
import { Geo, duskify, rng, stoneMat } from './geo.ts';

const cream = '#dbc6a4', tawny = '#af977c', shade = '#85766a', green = '#45766a';

/** The two remaining galleries of the drowned cloister. Count stones from either springer
 * so that a broken bay ends at a joint and the surviving keystone is always centred. */
export function cloister() {
  const g = new Geo(236), rand = rng(119);
  function bay(x: number, left: number, right = 0) {
    for (let i = 0; i < 13; i++) {
      if (i >= left && i < 13 - right) continue;
      const key = i === 6, depth = key ? .69 : .55 + rand() * .04;
      const edge = (j: number, out: boolean, z: number) => {
        const a = (j / 13 - .5) * Math.PI;
        return [x + (out ? 3.96 : 3.13) * Math.sin(a), 1.86 + (out ? (key ? 5.19 : 4.93) : 4.01) * Math.cos(a) * (1 - .25 * Math.abs(a)), z];
      };
      const a = edge(i, false, depth), b = edge(i+1, false, depth), c = edge(i+1, true, depth), d = edge(i, true, depth);
      const e = edge(i, false, -depth), f = edge(i+1, false, -depth), h = edge(i+1, true, -depth), k = edge(i, true, -depth);
      const face = key || i % 3 ? cream : '#c5ad8b';
      g.quad(a,b,c,d,face); g.quad(k,h,f,e,face); g.quad(a,e,f,b,shade); g.quad(c,h,k,d,cream);
      g.quad(b,f,h,c,tawny); g.quad(d,k,e,a,tawny);
      if (key) for (const s of [-1,1]) {
        g.box(.62,.62,.09,green,x,6.27,.71*s,[0,0,Math.PI/4]);
        g.box(.3,.3,.11,'#ebac50',x,6.27,.76*s,[0,0,Math.PI/4]);
      }
    }
  }
  function pillar(x: number, intact = true) {
    const top = intact ? 1.86 : .3+rand()*.63;
    g.box(2.07, 1.27, 2.18, '#7f8974', x, -.39, 0);
    g.box(1.58, top, 1.52, tawny, x, top/2, 0);
    for (const s of [-1,1]) {
      g.cyl(.34,.41,top+.32,8,cream,x,top*.5-.16,s*.68);
      g.cyl(.44,.47,.19,8,shade,x,.28,s*.68);
    }
    if (intact) {
      g.box(1.97,.29,2.24,cream,x,1.76,0);
      g.box(1.74,.17,2,green,x,1.53,0);
    } else for(let j=0;j<3;j++) g.lump(.39+rand()*.19,tawny,x+rand()-.5,top,rand()-.5,.16,0,.68);
    // Sedum rooting in the cracks, little trails of red vine over the capitals.
    for (const s of [-1,1]) if (rand()<.76) {
      const col = rand()>.5 ? '#b54f2a' : '#899438', side = rand()>.5 ? .66 : -.66;
      for(let j=0;j<7;j++) g.ball(.12+.26*(1-j/8),col,x+side+rand()*.27-.13,top-.12*j,s*(intact ? 1.08-.04*j : .8),0,.76);
    }
    for (let j=0;j<6;j++) {
      const a = j * 2.4, r = 1.1 + rand()*.59;
      g.lump(.32+rand()*.57, j%2 ? shade : '#929883',x+Math.cos(a)*r,-.06,Math.sin(a)*r,.17,0,.58);
    }
  }
  g.at(-5,0,-12,0,()=>{
    for (let x=-16;x<=16;x+=8) pillar(x,x!==-16);
    bay(-4,13); bay(4,13); bay(12,3,2); bay(-12,0,3);
  });
  g.at(14,0,4,Math.PI/2,()=>{
    for (let x=-16;x<=8;x+=8) pillar(x,x!==-16);
    bay(-4,13); bay(4,4,2); bay(-12,0,2);
  });
  g.at(-13,-.56,6,-Math.PI/2,()=>{pillar(0);pillar(8);bay(4,3,1);});
  return g.ground(.55, 2.8).build();
}

/** Floating memorial lights. Each has a shallow wooden bowl, folded brass petals and a wick. */
export function votive() {
  const g = new Geo(42);
  g.cyl(.58,.34,.28,10,'#623b2a',0,.024,0);
  g.cyl(.59,.57,.062,10,'#cc8d3c',0,.16,0);
  g.cyl(.45,.46,.046,10,'#813e23',0,.2,0);
  for (let i=0;i<8;i++) g.at(0,0,0,i*Math.PI/4,()=>{
    const a = [-.15,.22,.29], b = [.15,.22,.29], c = [0,.5,.5], d = [0,.24,.46];
    g.tri(a,b,c,'#da8131'); g.tri(b,d,c,'#f3bf59'); g.tri(d,a,c,'#ae5224');
  });
  g.cyl(.15,.16,.29,8,'#ffdea4',0,.32,0);
  g.cyl(.024,.024,.1,5,'#4e2e19',0,.49,0);
  g.shine(()=>g.loft([[0,.505,0,.04],[0,.61,0,.103],[.024,.72,0,.065],[.05,.84,0,.006]],6,'#ffb934'));
  return g.build();
}

export function sunkenCity() {
  const tower = belfry(), root = new THREE.Group();
  root.position.y = -1.25;
  const walls = new THREE.Mesh(cloister(),stoneMat());
  walls.castShadow = walls.receiveShadow = true;
  root.add(tower.root,walls);
  const lights = new THREE.InstancedMesh(votive(),duskify(new THREE.MeshLambertMaterial({vertexColors:true}),{alive:true}),24);
  lights.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(lights);
  const barque = boat(true), skiff = boat(false);
  barque.root.position.set(0,0,26); barque.root.rotation.y=1.1;
  skiff.root.position.set(25,0,-3); skiff.root.rotation.y=-.63;
  root.add(barque.root,skiff.root);
  const pose = new THREE.Object3D(), rand = rng(230);
  // Fixed groups in the current outside the arcades. Keep their full drift inside open water.
  const sites = Array.from({length:lights.count},(_,i)=>{
    const a = Math.floor(i/3) * Math.PI/4 + .19 + rand()*.28, r = 26.8 + (i%3)*4 + rand()*.5;
    return { x:Math.cos(a)*r, z:Math.sin(a)*r, scale:.69+rand()*.53, phase:rand()*Math.PI*2 };
  });
  lights.boundingSphere = new THREE.Sphere(new THREE.Vector3(),38);
  function update(time:number, dusk:number) {
    tower.update(time,dusk);
    barque.update(time); skiff.update(time);
    for (let i=0;i<sites.length;i++) {
      const p=sites[i], a=time*.18+p.phase;
      const x=p.x+.87*Math.cos(a), z=p.z+.73*Math.sin(a);
      const wave=(.8*x-.6*z)*.35+time*.9;
      pose.position.set(x,.05*Math.sin(wave),z);
      pose.rotation.set(.055*Math.sin(wave+.7),a,.04*Math.cos(wave));
      pose.scale.setScalar(p.scale); pose.updateMatrix();
      lights.setMatrixAt(i,pose.matrix);
    }
    lights.instanceMatrix.needsUpdate=true;
  }
  update(0,0);
  return {root,update};
}

import * as THREE from 'three';
import { Geo, duskify } from './geo.ts';

const umber = '#613a26', oak = '#aa6d3a', rope = '#d7ad64', iron = '#46332d';
const stations = [
  // Fore and aft, beam at the gunwale, sheer.
  [-4, .11, 1.05], [-3.35, .76, .86], [-2.4, 1.14, .7], [-1, 1.35, .61],
  [.7, 1.38, .62], [2, 1.16, .72], [3.2, .72, .94], [4.12, .08, 1.31],
];

/** Overlapping strakes, narrow below the water and flaring out to the painted top rail. */
function hull(g: Geo, sailing: boolean) {
  const belt = sailing ? '#286760' : '#9a3925';
  for (let i = 1; i < stations.length; i++) {
    const [a, u] = stations[i - 1], [b, v] = stations[i];
    g.quad([-u*.74,.16,a],[-v*.74,.16,b],[v*.74,.16,b],[u*.74,.16,a],i%2 ? '#91532e' : '#a36339');
    for (const s of [-1, 1]) {
      const strip = (j: number, x: number, y: number) => {
        const [z,w,h] = stations[j];
        return [s * w * x, -.48 + (h + .48) * y, z];
      };
      const side = (x0: number, y0: number, x1: number, y1: number, color: string) =>
        g.quad(strip(i-1,x0,y0),strip(i-1,x1,y1),strip(i,x1,y1),strip(i,x0,y0),color);
      side(.48,0,.81,.45,umber);
      side(.77,.42,.92,.66,'#884421');
      side(.88,.63,.99,.83,oak);
      side(.95,.8,1,.95,belt);
      side(1,.95,1.03,1,rope);
      side(1.03,1,.87,1,'#c6894a');
      side(.87,1,.69,.32,umber);
    }
  }
  g.loft([[0,-.43,3.8,.12],[0,1.39,4.14,.11],[0,1.6,4.26,.08]],6,umber);
  g.loft([[0,-.43,-3.85,.13],[0,1.11,-4,.145]],6,umber);
  g.loft([[0,1.36,4.15,.032],[0,.91,4.53,.036],[0,-.5,4.95,.036]],5,rope);
  g.box(.09,1,.64,umber,0,.06,-4.28,[-.17,0,0]);
  g.box(.12,.13,1.54,oak,0,.81,-3.6,[.23,0,0]);
  // Scribe each thwart independently to the hull, narrower towards the pointed bow.
  for (const [z,w] of [[-2.02,2.04],[.58,2.46],[2.38,1.58]]) {
    g.box(w,.13,.48,'#bb8148',0,.47,z);
    for(const s of [-1,1]) g.box(.115,.36,.33,umber,s*(w/2-.078),.3,z);
  }
  for (const s of [-1,1]) {
    // Oars rest on the thwarts, their blades lying towards the stern.
    g.at(.815*s,.591,-.3,.085*s,()=>{
      g.cyl(.046,.06,3.74,6,rope,0,0,.3,[Math.PI/2,0,0]);
      g.loft([[0,0,-1.47,.07,.049],[0,0,-1.87,.166,.046],[0,0,-2.5,.14,.045]],6,oak);
    });
  }
}

function cargo(g: Geo, sailing: boolean) {
  for (const x of [-.35,.35]) {
    const z = x > 0 ? -.57 : -1;
    g.cyl(.297,.357,.45,9,oak,x,.78,z);
    g.cyl(.357,.297,.41,9,'#9b5b2b',x,.36,z);
    for (const [y,r] of [[.25,.32],[.56,.369],[.9,.32]]) g.band(r,.064,9,iron,x,y,z);
  }
  for (let j=0;j<4;j++) g.cyl(.29-.03*j,.31-.03*j,.069,10,rope,-.36,1.03+.067*j,-1);
  if (!sailing) {
    for (const z of [1.01,1.78]) {
      g.box(1.15,.64,.68,oak,0,.48,z);
      for (const x of [-.42,.42]) g.box(.12,.69,.71,umber,x,.48,z);
    }
    // A row of cork floats lashed to the forward seat.
    g.cyl(.026,.026,1.44,5,rope,0,.673,2.38,[0,0,Math.PI/2]);
    for (let i=0;i<4;i++) g.ball(.147,'#e2942f',-.48+i*.32,.673,2.38);
  }
  g.cyl(.041,.062,1.35,6,umber,0,1,-2.6);
  g.cyl(.198,.19,.085,6,iron,0,1.69,-2.6);
  g.shine(()=>g.cyl(.145,.155,.33,6,'#ffb34b',0,1.89,-2.6));
  g.cone(.234,.246,6,'#22665c',0,2.17,-2.6);
}

function rig(g: Geo) {
  g.cyl(.069,.129,5.51,8,oak,0,2.9,.56);
  g.ball(.147,'#efb444',0,5.68,.56);
  for (const y of [.8,4.64,4.83,5.3]) g.band(.139,.102,8,rope,0,y,.56);
  g.loft([[.16,1.44,3.4,.09],[.16,7.88,-2.73,.062]],7,umber);
  g.loft([[0,1.32,4.13,.027],[0,5.5,.56,.027],[-.92,.68,-2.24,.027]],5,rope);
  g.loft([[1.26,1.92,-3.21,.029],[.5,.88,-3.53,.029]],5,rope);
}

/** Strips taper towards the head. The edge lashed to the yard stays put as the canvas fills. */
function lateen() {
  const g = new Geo(), bend: number[] = [];
  const point = (i: number, j: number) => {
    const u = i/8, v = j/6, a = (1-u)*(1-v), b = (1-u)*v;
    return [.16 + 1.1*b, 1.75*a + 1.92*b + 7.5*u - .26*a*b, 3.1*a - 3.21*b - 2.37*u];
  };
  for (let i=0;i<8;i++) for (let j=0;j<6;j++) {
    const cloth = ['#b65525','#ecc077','#ffedc5','#f2d6a0','#fff0cc','#cc6825'][j];
    const a=point(i,j), b=point(i,j+1), c=point(i+1,j+1), d=point(i+1,j);
    g.tri(a,b,c,cloth,1-i*.012);
    if (i<7) g.tri(a,c,d,cloth,1-i*.012);
  }
  const geo=g.build(), pos=geo.getAttribute('position') as THREE.BufferAttribute;
  const rest=pos.array.slice(); pos.setUsage(THREE.DynamicDrawUsage);
  for(let i=0;i<pos.count;i++) {
    const b=(pos.getX(i)-.16)/1.1, a=(pos.getZ(i)+2.37+.84*b)/5.47;
    bend.push(Math.max(0,4*a*b));
  }
  const mesh = new THREE.Mesh(geo,duskify(new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide})));
  mesh.castShadow = mesh.receiveShadow = true;
  function update(t:number) {
    const swell = .93 + .14*Math.sin(1.4*t);
    for(let i=0;i<pos.count;i++) pos.setX(i,rest[3*i]+bend[i]*(swell+.048*Math.sin(3*t+rest[3*i+2]*2)));
    pos.needsUpdate=true;
    geo.computeVertexNormals();
  }
  return {mesh,update};
}

function ripples() {
  const g = new Geo(419);
  for (const s of [-1,1]) for (const [start, length] of [[.18,.34],[.65,.62],[1.41,.84],[2.32,.56]]) {
    const point = (i:number,w:number) => {
      const a = start + length*i/6;
      return [s*(1.51+w)*Math.sin(a),.067,(4+w)*Math.cos(a)];
    };
    const outer = (i:number) => point(i,.105*Math.sin(Math.PI*i/6));
    for(let i=0;i<6;i++) {
      if (i<5) g.tri(point(i,0),point(i+1,0),outer(i+1),'#9dd4c7');
      if (i>0) g.tri(point(i,0),outer(i+1),outer(i),'#9dd4c7');
    }
  }
  return new THREE.Mesh(g.build(),duskify(new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,transparent:true,opacity:.37,depthWrite:false})));
}

/** A boat rides at anchor. Its bow swings through a smaller arc than the stern. */
export function boat(sailing: boolean) {
  const root = new THREE.Group(), g = new Geo(812), foam = ripples();
  root.name = sailing ? 'lateen' : 'skiff';
  hull(g,sailing); cargo(g,sailing);
  const sail = sailing ? lateen() : null;
  if (sail) rig(g);
  const body = new THREE.Mesh(g.build(),duskify(new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}),{alive:true}));
  body.castShadow = body.receiveShadow = true;
  if (sail) body.add(sail.mesh);
  root.add(body,foam);
  if (!sailing) root.scale.setScalar(.78);
  function update(time:number) {
    const t=time+(sailing ? 0 : 7.9), yaw=.135*Math.sin(t*.28);
    body.position.set(-4.4*Math.sin(yaw),.047*Math.sin(t*.9),.16*Math.sin(.53*t));
    body.rotation.set(.014*Math.cos(.9*t),yaw,.034*Math.sin(t*1.14),'YXZ');
    foam.position.set(body.position.x,0,body.position.z);
    foam.rotation.y=yaw;
    foam.scale.setScalar(1+.055*Math.sin(.9*t));
    foam.material.opacity=.29+.13*Math.cos(.9*t);
    sail?.update(t);
  }
  update(0);
  return {root,update};
}

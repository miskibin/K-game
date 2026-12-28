import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U, rng, solidMat } from './geo.ts';
import { treeModels } from './nature.ts';
import { blockGeo, blockMat } from './crags.ts';

const drops = [
  { start: 53, lip: 63, end: 66.5, y: 22.25, base: 13, x: 1.15, drift: -1.25, width: 2.1 },
  { start: 65, lip: 69, end: 71.4, y: 13, base: 9.5, x: -.95, drift: -.68, width: 3.1 },
  { start: 70, lip: 74, end: 77, y: 9.5, base: -1.25, x: -1.6, drift: .95, width: 2.35 },
];

/** Local +z runs out from the spring, over successive shelves and into the tarn. */
export function cascade() {
  const group = new THREE.Group(), r = rng(754);
  const ledges: THREE.BufferGeometry[] = [], sheets: THREE.BufferGeometry[] = [];
  function bed(x: number, y: number, z: number, w: number, h: number, depth: number, turn = 0) {
    const layers = Math.ceil(h / 4.8);
    for (let i=0; i<layers; i++) {
      const size = 1 + .35 * i / layers + .12*r();
      ledges.push(blockGeo(1).scale(w * size / 6.6, (h/layers + .38) / 4.6, depth * size / 3.8)
        .rotateZ((r()-.5)*.12).rotateY(turn + (r()-.5)*.53)
        .translate(x+.58*Math.sin(i+z), y - i*h/layers, z + .36*i));
    }
  }
  bed(0, 22.7, 53, 8, 3, 3);
  for (const {start, lip, end, y, base, x, drift, width} of drops) {
    // Recess the rock under each lip. The same strata shader continues across the adjoining cliff.
    bed(x, y - .23, lip - 3.8, 10, y - base + 2, 8);
    for (const k of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const rise = y > 22 ? .1 + r()*.45 : .35 + r() * (j===0 ? 1.7 : 3.2);
        bed(x + k * (width + 2.25 + .6 * r()), y + rise, lip - j * 3.2,
          5.1 + r(), y - base + rise + 2, 4.8 + r(), k * (.05 + r() * .48));
      }
      bed(k * (8 + 2*r()), y - r() * 5, lip - 2*r(), 5 + 3*r(), y - base + 4, 7, k * .35);
    }
    const sheet = new THREE.PlaneGeometry(1, 1, 36, 36), pos = sheet.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) * 2, t = .5 - pos.getY(i), f = Math.max(0, (t - .36) / .64);
      const rib = .17 * Math.sin(17*u+lip) + .09 * Math.cos(31*u);
      pos.setXYZ(i, x + drift * f + u * (width + .8 * (1 - t) + .28 * Math.sin(8*t+lip)) + .25 * Math.sin(t*5),
        y - (y - base + .35) * f*f + rib * .23, lip + Math.min(0, t/.36 - 1) * (lip - start) + (end - lip) * f + rib + u*.52*Math.sin(lip));
    }
    sheets.push(sheet);
  }
  // Small firs root on the outlying shelves, well clear of the playable bank.
  const trees = [];
  for (const [x,y,z,s] of [[-8, 15, 69, .81], [-9.7, 14.7, 70, .44], [5.2, 6, 75, .73], [8, 8, 73, .42], [6, 22.65, 60, .78]]) {
    bed(x,y,z,4.7,y+2,4.6,x*.07);
    trees.push(treeModels(true)[2].clone().scale(s,s,s).translate(x,y-.2,z));
  }
  // Fallen slabs fan out from the foot of the cliff.
  for(let i=0;i<18;i++){
    const side=i<12?1:-1, z=74+r()*5, x=side*(4.4+r()*5);
    bed(x, .15+r()*2.5, z, 2+r()*3, 4.5, 2+r()*2, r()*3);
  }
  const firs = new THREE.Mesh(mergeGeometries(trees), solidMat());
  firs.castShadow = firs.receiveShadow = true;
  group.add(firs);
  const cliff = new THREE.Mesh(mergeGeometries(ledges), blockMat());
  cliff.castShadow = cliff.receiveShadow = true;
  group.add(cliff);
  const uniforms = {clock: U.uTime, dusk: U.uDusk};
  const vertexShader = `varying vec2 v;
    void main(){v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
  const noise = `varying vec2 v; uniform float clock, dusk;
    float hash(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
    float n(vec2 p){
      vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
    }`;
  group.add(new THREE.Mesh(mergeGeometries(sheets),new THREE.ShaderMaterial({
    uniforms, vertexShader, side: THREE.DoubleSide,
    fragmentShader: noise + `
    void main(){
      float fall=1.-smoothstep(.59,.71,v.y);
      vec2 p=vec2(v.x,v.y+clock*.91);
      p.x+=.035*(n(p*vec2(8.,6.))-.5);
      float flow=n(p*vec2(13.,3.))*.54+n(p*vec2(41.,6.))*.3+n(p*vec2(88.,15.))*.16;
      float edge=abs(v.x-.5)*2.;
      float foam=smoothstep(.57,.86,flow+.17*exp(-abs(v.y-.64)*25.)+.17*(1.-smoothstep(.0,.22,v.y)));
      vec3 c=mix(vec3(.012,.097,.14),vec3(.065,.29,.34),flow+fall*.23);
      c=mix(c,vec3(.83,.94,.96),foam*.86+fall*.09);
      gl_FragColor=vec4(c*(1.-.73*dusk)*(1.-.4*edge*edge),1.);
      #include <colorspace_fragment>
    }`
  })));
  const pools = drops.map(({x,drift,base,end,width}) => new THREE.PlaneGeometry(width*3.6,base<0?8:4)
    .rotateX(-Math.PI/2).translate(x+drift,base+.14,end));
  group.add(new THREE.Mesh(mergeGeometries(pools),new THREE.ShaderMaterial({
    uniforms, vertexShader, transparent:true, depthWrite:false,
    fragmentShader: noise + `
    void main(){
      vec2 q=v*2.-1.;
      float d=length(q), a=n(q*6.-clock*.7)*.6+n(q*16.+clock)*.4;
      float foam=1.-smoothstep(.23,.77,d+.56*(a-.5));
      float ripple=smoothstep(.78,1.,sin(d*31.-clock*4.+a*4.));
      gl_FragColor=vec4(mix(vec3(.14,.43,.49),vec3(.87,.97,1.),smoothstep(.12,.75,a+foam*.43))*(1.-.73*dusk),
        (foam+.47*ripple)*(1.-smoothstep(.72,1.,d)));
      #include <colorspace_fragment>
    }`
  })));
  const spray = new THREE.BufferGeometry(), seeds = [], origins = [];
  for (const {x,drift,base,end,width} of drops) for(let i=0;i<85;i++){
    seeds.push((r()*2-1)*width,r(),r());
    origins.push(x+drift,base,end);
  }
  spray.setAttribute('position',new THREE.Float32BufferAttribute(seeds,3));
  spray.setAttribute('origin',new THREE.Float32BufferAttribute(origins,3));
  spray.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,9,71),16);
  group.add(new THREE.Points(spray,new THREE.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false,
    vertexShader:`uniform float clock; attribute vec3 origin; varying float opacity;
      void main(){
        float t=fract(position.z+clock*(.8+position.y));
        vec3 p=origin+vec3(position.x*(1.+t*.55),.14+(2.+5.*position.y)*t*(1.-t),1.6*t+.36*sin(28.*position.z));
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(580./max(1.,-eye.z),1.,32.);
        opacity=.62*(1.-t);
      }`,
    fragmentShader:`uniform float dusk; varying float opacity;
      void main(){
        float a=1.-smoothstep(.0,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(vec3(.82,.96,1.)*(1.-.7*dusk),a*opacity);
        #include <colorspace_fragment>
      }`
  })));
  return group;
}

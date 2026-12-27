import * as THREE from 'three';
import { rng } from '../../../shared/relief.ts';
import { duskify } from './geo.ts';

/** Repairs use the same thresholds in reverse. No damage on a construction site. */
export function damageStage(hp: number, built: number) {
  return built < 1 || hp > 0.75 ? 0 : hp > 0.5 ? 1 : hp > 0.25 ? 2 : 3;
}

// R is fracture depth, G the chipped lip and B the area scorched around an impact.
// The same tile is projected across roofs, beams and masonry. Mipmaps soften distant cracks.
function fractures() {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 256;
  const c = tile.getContext('2d')!, r = rng(919);
  c.fillStyle = 'black'; c.fillRect(0, 0, 256, 256);
  c.globalCompositeOperation = 'lighter';
  function crack(x: number, y: number, angle: number, size: number, length: number) {
    for (let i=0; i<length; i++) {
      const a = angle + (r()-0.5)*1.48;
      const X = x+Math.cos(a)*(4+r()*8), Y = y+Math.sin(a)*(4+r()*8);
      const width = size*(1-i/length);
      c.lineWidth = width+2.6; c.strokeStyle = '#005300';
      c.beginPath(); c.moveTo(x,y); c.lineTo(X,Y); c.stroke();
      c.lineWidth = width; c.strokeStyle = '#ff0000'; c.stroke();
      if (width > 2.4 && r() < 0.4) crack(X,Y,a+(r()>0.5 ? 1 : -1),width*0.52,4);
      x=X; y=Y;
    }
  }
  for (const [x,y,size] of [[86,86,74],[194,188,51],[51,202,29],[198,58,25]]) {
    const shade = c.createRadialGradient(x,y,0,x,y,size);
    shade.addColorStop(0,'#0000ff'); shade.addColorStop(0.52,'#000083'); shade.addColorStop(1,'#000000');
    c.fillStyle = shade; c.fillRect(x-size,y-size,size*2,size*2);
    for (let i=0; i<6; i++) crack(x,y,i*1.047+r()*0.55,size/13,Math.floor(size/10));
    for (let i=0;i<64;i++) {
      const a = r()*6.28, d = r()**2*size*0.65;
      c.fillStyle = i%4 ? '#790031' : '#004300';
      c.fillRect(x+d*Math.cos(a),y+d*Math.sin(a),1+r()*5,1+r()*4);
    }
  }
  const t = new THREE.CanvasTexture(tile);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

let tile: THREE.CanvasTexture | undefined;
const variants = new Map<number, THREE.MeshLambertMaterial>();
/** Buildings in a batch use their existing instance colour's red channel for the damage
 * stage. Standalone towers share one material per stage and the same shader program. */
export function buildingMaterial(stage = -1) {
  const cached = variants.get(stage);
  if (cached) return cached;
  const mat = duskify(new THREE.MeshLambertMaterial({vertexColors:true, side:THREE.DoubleSide}), {alive:stage<0, architecture:true});
  const base = mat.onBeforeCompile;
  mat.customProgramCacheKey = () => stage<0 ? 'building' : 'tower';
  mat.onBeforeCompile = (s,r) => {
    base.call(mat,s,r);
    s.uniforms.uCracks = {value:tile ??= fractures()};
    s.uniforms.uDamage = {value:stage};
    s.vertexShader = 'uniform float uDamage; varying float vDamage;\n' + s.vertexShader.replace('#include <color_vertex>', `
      #ifdef USE_INSTANCING_COLOR
        vDamage = instanceColor.r;
        vColor = vec4(color,1.0);
      #else
        vDamage = uDamage;
        #include <color_vertex>
      #endif`);
    s.fragmentShader = 'uniform sampler2D uCracks; uniform float uWet; varying float vDamage;\n' + s.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      if (vDamage > 0.5) {
        vec2 uv = vec2(vW.x + vW.z * 0.44, vW.z - vW.y * 1.16) * 0.144;
        vec3 mark = texture2D(uCracks, uv).rgb;
        float chip = min(1.0, mark.r * (0.53 + 0.24*vDamage));
        float soot = smoothstep(0.0, 1.0, mark.b * (vDamage-0.8));
        diffuseColor.rgb *= 1.0 - 0.044 * vDamage;
        diffuseColor.rgb += vec3(0.34,0.22,0.13) * mark.g;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.031,0.016,0.012), max(soot*0.89, chip));
      }`)
      .replace('gl_FragColor.rgb = dusk(', `
        vec3 nWorld = transformDirectionByInverseViewMatrix(normal, viewMatrix);
        float sheen = smoothstep(0.55,0.98,nWorld.y) * uWet;
        gl_FragColor.rgb = gl_FragColor.rgb * (1.0 - 0.24*sheen) + vec3(0.067,0.095,0.132)*sheen;
        gl_FragColor.rgb = dusk(`);
  };
  variants.set(stage,mat);
  return mat;
}

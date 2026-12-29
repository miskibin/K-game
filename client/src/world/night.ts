import * as THREE from 'three';
import type { Built } from './buildings.ts';
import type { WildLight } from './wildLights.ts';
import { crowd } from './crowd.ts';
import { Geo, litAt, U } from './geo.ts';

// All portable lanterns share one small mesh, only submitted on Ultra nights.
const LANTERNS = 256;
export function lanternModel() {
  const g = new Geo(), iron = '#352332';
  g.cyl(.28,.22,.11,6,iron,0,.055,0);
  g.cyl(.216,.19,.48,6,'#ffb041',0,.345,0,undefined,0);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    g.box(.036,.5,.036,iron,Math.sin(a)*.21,.35,Math.cos(a)*.21);
  }
  g.cyl(.29,.29,.08,6,iron,0,.605,0);
  g.cyl(.07,.3,.2,6,iron,0,.74,0);
  return g.build();
}

function lanterns() {
  const material = new THREE.ShaderMaterial({
    vertexColors: true, uniforms: { uVis: U.uVis, uFull: U.uFull, uLand: U.uLand, uDusk: U.uDusk },
    vertexShader: `
      uniform sampler2D uVis; uniform vec2 uLand; uniform float uFull, uDusk;
      varying vec3 vPaint;
      void main() {
        vec3 base = instanceMatrix[3].xyz;
        float vis = max(uFull, texture2D(uVis, base.xz / uLand + .5).r);
        float k = smoothstep(.47,.75,uDusk) * smoothstep(.12,.90,vis);
        vPaint = color * mix(.2,4.2,k * step(.5,color.r));
        gl_Position = projectionMatrix * viewMatrix * vec4(base + position * k, 1.);
      }`,
    fragmentShader: 'varying vec3 vPaint; void main() { gl_FragColor = vec4(vPaint,1.); }',
  });
  const mesh = new THREE.InstancedMesh(lanternModel(), material, LANTERNS);
  mesh.frustumCulled = false;
  return mesh;
}

/** Static buildings can still sink and disappear. Keep their transforms, not baked world positions. */
export class NightSources {
  burning: readonly THREE.Vector3[] = [];
  readonly windows: THREE.Mesh[] = [];
  readonly braziers: THREE.Mesh[] = [];
  private portable?: ReturnType<typeof lanterns>;
  private matrix = new THREE.Matrix4();
  readonly panes: THREE.Vector3[] = [];
  readonly lanterns: THREE.Vector3[] = [];
  paneCount = 0;
  lampCount = 0;
  readonly built: Built;
  readonly wild: WildLight[];
  constructor(built: Built, houses: THREE.Group, wild: WildLight[] = []) {
    this.wild = wild;
    this.built = built;
    this.track(built.group);
    this.track(houses);
  }
  track(group: THREE.Object3D) {
    group.traverse(o => {
      const m = o as THREE.Mesh;
      if (m.geometry?.userData.windows) this.windows.push(m);
      if (m.geometry?.userData.hearths) this.braziers.push(m);
    });
  }
  private collect = (points: THREE.Vector3[], matrix: THREE.Matrix4, lamp: boolean) => {
    for (const point of points) {
      if (lamp && this.lampCount === LANTERNS) continue;
      const list = lamp ? this.lanterns : this.panes;
      const i = lamp ? this.lampCount++ : this.paneCount++;
      const p = list[i] ??= new THREE.Vector3();
      p.copy(point).applyMatrix4(matrix);
      if (lamp) {
        if (!this.portable) this.built.group.add(this.portable = lanterns());
        this.portable.setMatrixAt(i, this.matrix.makeTranslation(p.x, p.y, p.z));
        p.y += .35;
      }
    }
  };
  update(night: number, windowsOnly = false) {
    this.paneCount = this.lampCount = 0;
    if (night > 0) crowd.lights(this.collect, windowsOnly);
    if (this.portable) {
      this.portable.visible = this.lampCount > 0;
      this.portable.count = this.lampCount;
      if (this.lampCount) this.portable.instanceMatrix.needsUpdate = true;
    }
  }
}

// One bounded quad per light. Reuse scene depth and blend into the linear HDR buffer
// before temporal filtering and bloom. Alpha belongs to the motion mask.
const CAP = 1024;
export class NightLights {
  private area = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(THREE.DynamicDrawUsage);
  private rgb = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(THREE.DynamicDrawUsage);
  private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private count = 0;
  private frustum = new THREE.Frustum();
  private view = new THREE.Matrix4();
  private sphere = new THREE.Sphere();
  private point = new THREE.Vector3();

  constructor(depth: string, uniforms: Record<string, THREE.IUniform>) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0], 3));
    g.setIndex([0,1,2, 0,2,3]);
    g.setAttribute('aArea', this.area);
    g.setAttribute('aPower', this.rgb);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { ...uniforms, uWindowsOnly: { value: false }, uVis: U.uVis, uFull: U.uFull, uLand: U.uLand },
      vertexShader: /* glsl */ `
        attribute vec4 aArea; attribute vec4 aPower;
        uniform sampler2D uVis; uniform vec2 uLand; uniform float uFull;
        varying vec4 vArea; varying vec4 vPower;
        void main() {
          float vis = max(uFull, texture2D(uVis, aArea.xz / uLand + .5).r);
          vPower = vec4(aPower.rgb * smoothstep(.12,.90,vis), aPower.w);
          vec3 p = (viewMatrix * vec4(aArea.xyz,1.)).xyz;
          vArea = vec4(p, aArea.w);
          vec2 lens = vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
          // Bound the projected sphere even off axis and when the eye enters it.
          vec2 centre = lens * p.xy / max(.01,-p.z);
          vec2 size = (lens + abs(centre)) * aArea.w / max(.01,-p.z - aArea.w);
          gl_Position = vec4(clamp(centre + position.xy * size,-1.,1.),0.,1.);
        }`,
      fragmentShader: /* glsl */ `
        ${depth}
        uniform vec2 uPx; uniform sampler2D tScene; uniform bool uWindowsOnly;
        varying vec4 vArea; varying vec4 vPower;
        void main() {
          vec2 uv = gl_FragCoord.xy * uPx;
          vec3 p = place(uv), toLight = vArea.xyz - p;
          vec3 n = cross(dFdx(p),dFdy(p));
          float d2 = dot(toLight,toLight), edge = 1. - d2 / (vArea.w*vArea.w);
          if (edge <= 0.) discard;
          float facing = clamp(dot(n,toLight) * inversesqrt(max(dot(n,n)*d2,1e-16)),0.,1.);
          // Estimate diffuse colour from the moonlit surface without amplifying black seams.
          vec3 base = texture2D(tScene,uv).rgb;
          vec3 paint = min(vec3(.94), sqrt(max(vec3(.0), base * vec3(5.8,4.0,2.7))));
          // Let light reach the wall and floor without lighting the glass twice.
          float diffuse = 1. - .94 * smoothstep(.18,.86,max(base.r,max(base.g,base.b)));
          float falloff = diffuse * edge*edge / (1. + vPower.w*d2);
          // Block the upward spill above the lintel so roofs stay in moonlight.
          if (uWindowsOnly) falloff *= 1. - smoothstep(.44, 1.64, -dot(viewMatrix[1].xyz, toLight));
          gl_FragColor = vec4(paint * vPower.rgb * (.25 + .75*facing) * falloff, 0.);
        }`,
    }));
    this.mesh.frustumCulled = false;
  }

  private add(p: THREE.Vector3, lift: number, radius: number, k: number, red: number, green: number, blue: number, decay = .32) {
    if (k <= 0 || this.count >= CAP) return;
    this.sphere.center.set(p.x, p.y + lift, p.z);
    this.sphere.radius = radius;
    if (!this.frustum.intersectsSphere(this.sphere)) return;
    this.area.setXYZW(this.count, p.x, p.y + lift, p.z, radius);
    this.rgb.setXYZW(this.count++, k * red, k * green, k * blue, decay);
  }

  private addLamps(sources: NightSources, night: number, time: number) {
    const { flames, torches, lampHeads } = sources.built;
    for (const p of sources.burning) {
      const flicker = 1 + .09 * Math.sin(time * 8 + p.x) + .05 * Math.sin(time * 13 + p.z);
      this.add(p, 1.1, 11, night * flicker, 4.2, .93, .12, .15);
    }
    for (const p of flames) {
      const flicker = night * (1 + .055 * Math.sin(time*9 + p.x) + .032 * Math.sin(time*14 + p.z));
      if (torches.has(p)) this.add(p, .42, 7.65, flicker * litAt(p.x, p.z), 2.3, .626, .09);
      else this.add(p, 1, 9.6, flicker, 3.55, .996, .13);
    }
    for (const m of sources.braziers) if (m.visible && m.parent?.visible) {
      for (const socket of m.geometry.userData.hearths) {
        const p = this.point.setFromMatrixPosition(socket).applyMatrix4(m.matrixWorld);
        const flicker = 1 + .07 * Math.sin(time*8 + p.x) + .04 * Math.sin(time*13 + p.z);
        this.add(p, .31, 5.1, night * flicker, 1.9, .51, .074, .57);
      }
    }
    for (const h of lampHeads) {
      const p = h.position;
      if (h.visible) this.add(p, 0, 7.6, night * litAt(p.x, p.z), 2.5, 1.37, .39);
    }
    for (let i = 0; i < sources.lampCount; i++) this.add(sources.lanterns[i], 0, 7.3, night, 2.45, 1.05, .23);
  }

  private addWild(sources: NightSources, night: number, time: number) {
    // Lowest priority at the light budget. The brighter parts of the scene
    // retain their lights when the camera covers the whole valley.
    for (const light of sources.wild) {
      if (light.live && !light.live()) continue;
      const p = light.at;
      if (light.kind === 'lamp') {
        const ember = 1 + .046 * Math.sin(time*2.7 + p.x) + .022 * Math.sin(time*5.7 + p.z);
        this.add(p, 0, 9.6, night * ember, 2.47, 1.20, .34, .15);
      } else {
        const k = night * (.90 + .10 * Math.sin(time*.72 + p.x*1.3 + p.z));
        if (light.kind === 'mint') this.add(p, 0, 4.5, k, .06, .38, .32);
        else if (light.kind === 'lilac') this.add(p, 0, 4.5, k, .29, .125, .46);
        else this.add(p, 0, 4.2, k, .065, .18, .34);
      }
    }
  }

  private window(p: THREE.Vector3, spill: number) {
    this.add(p, 0, 7.65, spill, .73, .36, .106, .14);
  }

  render(renderer: THREE.WebGLRenderer, camera: THREE.Camera, sources: NightSources, night: number, time: number, windowsOnly = false) {
    this.count = 0;
    this.frustum.setFromProjectionMatrix(this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    if (!windowsOnly) this.addLamps(sources, night, time);
    // Individual panes finish turning on at .585. No spill from unlit windows.
    const spill = night * THREE.MathUtils.smoothstep(U.uDusk.value, .585, .84);
    if (spill > 0) {
      for (const m of sources.windows) if (m.visible && m.parent?.visible) {
        for (const point of m.geometry.userData.windows) this.window(this.point.copy(point).applyMatrix4(m.matrixWorld), spill);
      }
      for (let i = 0; i < sources.paneCount; i++) this.window(sources.panes[i], spill);
    }
    if (!windowsOnly) this.addWild(sources, night, time);
    if (!this.count) return;
    this.mesh.material.uniforms.uWindowsOnly.value = windowsOnly;
    this.mesh.geometry.instanceCount = this.count;
    this.area.needsUpdate = this.rgb.needsUpdate = true;
    const clear = renderer.autoClear;
    renderer.autoClear = false;
    try { renderer.render(this.mesh, camera); } finally { renderer.autoClear = clear; }
  }
}

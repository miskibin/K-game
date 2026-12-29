import * as THREE from 'three';
import { U } from './geo.ts';
import { landscape } from './turf.ts';

/** Draw after opaque geometry, at the far plane. The panorama turns with the world
 * and meets the open sea at its far edge, even above a high plateau. */
export function horizon(sun: THREE.Vector3, siege: { value: boolean }) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uSun: { value: sun }, uSiege: siege, uDusk: U.uDusk, uGloom: U.uGloom, uLandscape: landscape },
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 ray;
      uniform vec3 uSun;
      uniform bool uSiege, uLandscape;
      uniform float uDusk, uGloom;
      float hash(vec2 p) {
        vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973));
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f *= f * (3. - 2. * f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      float ridge(vec2 p) {
        return .60 * noise(p) + .25 * noise(p * 3.1) + .11 * noise(p * 9.3) + .04 * noise(p * 30.);
      }
      vec3 sky(vec3 d) {
        float h = d.y + (cameraPosition.y + 1.25) / 1500.;
        vec2 az = d.xz / max(.001, length(d.xz));
        float glare = pow(max(0.,dot(d,normalize(uSun))), 6.) * (1.-uGloom);
        vec3 peach = vec3(1.,.52,.23);
        vec3 air = mix(vec3(.36,.54,.75),peach,.18 + .70 * glare);
        vec3 c = mix(air,vec3(.042,.185,.47),smoothstep(.012,.245,h));
        c += peach * glare * .42;
        if (h > .04) {
          vec2 uv = az * 5. + h * vec2(5.,29.);
          float cloud = smoothstep(.53,.8,ridge(uv)) * smoothstep(.04,.16,h) * (1.-smoothstep(.30,.72,h));
          c = mix(c,vec3(1.,.68,.46),cloud*.59);
        }
        if (h < .22) {
          // Three silhouettes at different scales. Break the snow line with rock faces.
          float far = .012 + .168 * ridge(az * 11.);
          float mid = .004 + .094 * ridge(az * 18. + 8.);
          float low = .002 + .048 * ridge(az * 31. - 3.);
          // Use a radial coordinate for height so the folds cannot collapse
          // to parallel streaks when the view aligns with either world axis.
          vec2 slope = az * (83. + h * 48.) + vec2(-az.y,az.x) * (h * 52. + 2. * noise(az*12.));
          float fold = noise(slope) + .36 * noise(slope * 3.7);
          float face = smoothstep(.42,.98,fold);
          float snow = smoothstep(.084,.124,h + .047 * (fold-.73)) * smoothstep(.35,.76,fold);
          vec3 rock = mix(vec3(.107,.21,.36),air,.105 + .295 * face);
          rock = mix(rock,mix(vec3(.56,.74,.98),vec3(1.,.78,.53),.36+glare*.6),snow * (.4+.58*face));
          c = mix(rock,c,smoothstep(far-.001,far+.001,h));
          vec3 hills = mix(vec3(.045,.126,.22),air,.115+.25*glare+.062*face+.17*smoothstep(.0,.05,mid-h));
          c = mix(hills,c,smoothstep(mid-.001,mid+.001,h));
          float pines = noise(az*(480.+h*99.));
          low += pines*.005;
          vec3 shore = mix(vec3(.019,.084,.12),air,.066+.18*glare+.032*pines+.035*face);
          c = mix(shore,c,smoothstep(low-.001,low+.001,h));
        }
        c = mix(c, vec3(.28,.34,.42),uGloom*.64);
        c *= mix(vec3(1.),vec3(.86,.43,.72),uDusk);
        return uLandscape ? c * mix(vec3(1.),vec3(.057,.147,.30),smoothstep(.47,1.,uDusk)) : c;
      }
      void main() {
        vec3 d = normalize(ray);
        if (uSiege) {
          gl_FragColor = vec4(sky(d),1.);
          #include <colorspace_fragment>
        } else {
          vec3 a = mix(vec3(.98,.80,.56),vec3(.62,.38,.46),uDusk);
          vec3 b = mix(vec3(.62,.74,.86),vec3(.45,.30,.56),uDusk);
          vec3 c = mix(vec3(.26,.46,.74),vec3(.13,.09,.27),uDusk);
          gl_FragColor = vec4(d.y < .12 ? mix(a,b,smoothstep(-.05,.12,d.y)) : mix(b,c,smoothstep(.12,.6,d.y)),1.);
        }
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 100;
  return mesh;
}

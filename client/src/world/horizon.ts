import * as THREE from 'three';
import { U } from './geo.ts';
import { landscape } from './turf.ts';

/** Draw after opaque geometry. Only the distant shore and sky are painted.
 * The nearer headlands belong to the world and move with parallax. */
export function horizon(sun: THREE.Vector3, siege: { value: boolean }) {
  const ready = { value: false };
  const shore = new THREE.TextureLoader().load(new URL('./shore.webp', import.meta.url).href, () => { ready.value = true; });
  shore.colorSpace = THREE.SRGBColorSpace;
  shore.generateMipmaps = false;
  shore.minFilter = THREE.LinearFilter;
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uSun: { value: sun }, uSiege: siege, uDusk: U.uDusk, uGloom: U.uGloom, uLandscape: landscape,
      uShore: { value: shore }, uReady: ready,
    },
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
      uniform bool uSiege, uLandscape, uReady;
      uniform float uDusk, uGloom;
      uniform sampler2D uShore;

      vec3 sky(vec3 d) {
        // Match the painted waterline to the end of the water plane.
        float h = d.y + (cameraPosition.y + 1.25) / 1500.;
        vec3 zenith = vec3(.034,.175,.42);
        vec3 c = mix(vec3(.94,.69,.45),zenith,smoothstep(.0,.32,h));
        if (uReady && h < .32) {
          // Crossfade the ends of each 120 degree panel. The painted waterline
          // is at 8% from the bottom. Blend across the join before repeating.
          float a = atan(d.x,-d.z) * .47746483 + .86;
          vec2 uv = vec2(fract(a)*.94,.084 + h*(1.55+1.35*smoothstep(.02,.17,h)));
          vec3 coast = textureLod(uShore,uv,0.).rgb;
          if (uv.x < .06) coast = mix(textureLod(uShore,uv+vec2(.94,0.),0.).rgb,coast,smoothstep(0.,.06,uv.x));
          c = mix(coast * vec3(.79,.85,.96),zenith,smoothstep(.24,.32,h));
        }
        float light = pow(max(0.,dot(d,normalize(uSun))),8.);
        c += vec3(.31,.18,.065)*light;
        c = mix(c,vec3(.28,.34,.42),uGloom*.72);
        c *= mix(vec3(1.),vec3(.90,.44,.60),uDusk);
        if (uLandscape) {
          vec3 moonlight = vec3(.016,.047,.155) * dot(c,vec3(.35,.55,.10)) + vec3(.002,.006,.02);
          c = mix(c,moonlight,smoothstep(.46,1.,uDusk));
        }
        return c;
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
  mat.addEventListener('dispose', () => shore.dispose());
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 100;
  return mesh;
}

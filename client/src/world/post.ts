import { VILLAGE_COLOUR } from './colour.ts';
import { NightLights, type NightSources } from './night.ts';
import { landscape, nightfall } from './turf.ts';
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DEPTH = /* glsl */ `uniform sampler2D tDepth; uniform bool uLandscape, uSiege; uniform vec2 uClip; uniform vec2 uTan;
  float eye(vec2 uv) { float d = texture2D(tDepth, uv).r; return uClip.x * uClip.y / (uClip.y - d * (uClip.y - uClip.x)); }
  bool inside(vec2 uv) { return all(greaterThanEqual(uv, vec2(0.0))) && all(lessThanEqual(uv, vec2(1.0))); }
  vec3 place(vec2 uv) { float z = eye(uv); return vec3((uv * 2.0 - 1.0) * uTan * z, -z); }
  vec2 onScreen(vec3 p) { return p.xy / (uTan * -p.z) * 0.5 + 0.5; }
  float dither() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }`;
const NOISE = /* glsl */ `float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`;
/** How far out of focus a depth is: negative in front, positive behind, 0 within the sharp band. */
const FOCUS = /* glsl */ `uniform float uFocus, uBlur; float blurOf(float z) {
    // Keep the entire playing field in focus; only very near/far scenery gets lens blur.
    float d = (z - uFocus) / max(uFocus, 1.0);
    if (uSiege) {
      // Keep the near wall and the far side of the courtyard on the same
      // focal plane. Ease into the lens blur only beyond the subject.
      // Short focus at eye level isolates a character. Pull back continuously
      // to the wider band used for buildings as the camera rises.
      float wide = smoothstep(15., 42., uFocus);
      float start = mix(7., uFocus + max(36., .36 * uFocus), wide);
      // A distant ridge still carries detail. Keep the largest disc for the horizon.
      float span = max(120., uFocus);
      return mix(smoothstep(7., 23., z), .46 * smoothstep(start, start + span, z)
            + .54 * smoothstep(start + .55 * span, start + 2.4 * span, z), wide) * uBlur;
    }
    return sign(d) * smoothstep(0.45, 1.15, abs(d)) * uBlur;
  }`;
const quad = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false }));

/** `plain` has no contact shadows, `fine` adds soft focus, `ultra` adds real bokeh, shafts of light, reflections and short shadows. */
export type Tier = 'plain' | 'basic' | 'fine' | 'ultra';
export interface Air { siege: boolean; high: boolean; photo: boolean; dusk: number; focus: number; haze: THREE.Color; thick: number; gloom: number; time: number }

/**
 * Render, contact shadows, haze that settles in the distance and in hollows, glow, soft focus away from the middle, colour.
 * One depth buffer feeds all of it.
 */
export class Post {
  private scene: THREE.WebGLRenderTarget; private shade: THREE.WebGLRenderTarget; private mixed: THREE.WebGLRenderTarget; private soft = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false })); private bloom: UnrealBloomPass;
  private past = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false })); private steady: FullScreenQuad; private before = { value: new THREE.Matrix4() }; private fresh = { value: 1 };
  private clip = { value: new THREE.Vector2(2, 700) }; private tan = { value: new THREE.Vector2(1, 1) }; private px = { value: new THREE.Vector2(1, 1) }; private half = { value: new THREE.Vector2(1, 1) };
  readonly light = { value: 1 }; readonly colour = { value: 1 }; soften = 1;
  private siege = { value: false }; private focus = { value: 80 }; private blur = { value: 1 }; private dusk = { value: 0 }; private night = { value: 0 }; private time = { value: 0 }; private gloom = { value: 0 }; private thick = { value: 0 }; private cam: { value: THREE.Matrix4 }; private sunDir = { value: new THREE.Vector3(0, 1, 0) }; private sunBox = { value: new THREE.Matrix4() }; private sunMap = { value: null as THREE.Texture | null }; private hasSun = { value: 0 };
  private ao: FullScreenQuad; private mix: FullScreenQuad; private near: FullScreenQuad; private bokeh: FullScreenQuad; private grade: FullScreenQuad; private tier: Tier = 'basic';
  private r: THREE.WebGLRenderer; private s: THREE.Scene; private c: THREE.PerspectiveCamera; private sun: THREE.DirectionalLight;
  constructor(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, sun: THREE.DirectionalLight) {
    this.r = r; this.s = scene; this.c = camera; this.sun = sun; this.cam = { value: camera.matrixWorld }; const half = { type: THREE.HalfFloatType };
    this.scene = new THREE.WebGLRenderTarget(4, 4, { ...half, samples: 4 }); this.scene.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.shade = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.mixed = new THREE.WebGLRenderTarget(4, 4, { ...half, depthBuffer: false });
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.16, 0.48, 1.15);
    (this.bloom.highPassUniforms as Record<string, THREE.IUniform>).smoothWidth.value = 0.25;
    const depth = { uSiege: this.siege, uLandscape: landscape, tDepth: { value: this.scene.depthTexture }, uClip: this.clip, uTan: this.tan }, light = { uCam: this.cam, uSunDir: this.sunDir, uTime: this.time, uDusk: this.dusk };
    // Half size: red keeps contact shade, green short shadows, blue the light that hangs in the air.
    // Alpha carries a short-range estimate of bounced light on Ultra.
    this.ao = quad(/* glsl */ `varying vec2 vUv; uniform vec2 uHalf, uPx; uniform mat4 uCam, uSunBox; uniform vec3 uSunDir; uniform float uTime, uHasSun, uThick, uGloom; ${DEPTH} ${NOISE}
      #ifdef ULTRA
        uniform sampler2DShadow tSun; uniform sampler2D tScene;
        float lit(vec3 w) { vec3 q = (uSunBox * vec4(w, 1.0)).xyz; if (uHasSun < 0.5 || q.z < 0.0 || q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0 || q.z > 1.0) return 1.0; return texture(tSun, vec3(q.xy, q.z - 0.002)); }
        #define TAPS 20
      #else
        #define TAPS 12
      #endif
      // This picture is half as large, so its pixels lie on the border between two of the depth buffer. Always reading the middle of one keeps rows alike; otherwise they show as stripes.
      vec3 spot(vec2 uv) { return place(clamp((floor(uv / uPx + 0.01) + 0.5) * uPx, uPx * 0.5, 1.0 - uPx * 0.5)); }
      void main() {
        vec3 p = spot(vUv), a = spot(vUv + vec2(uHalf.x, 0.0)) - p, a2 = p - spot(vUv - vec2(uHalf.x, 0.0)), b = spot(vUv + vec2(0.0, uHalf.y)) - p, b2 = p - spot(vUv - vec2(0.0, uHalf.y));
        vec3 crossN = cross(abs(a.z) < abs(a2.z) ? a : a2, abs(b.z) < abs(b2.z) ? b : b2);
        if (-p.z > uClip.y * 0.97 || dot(crossN, crossN) < 1e-12) { gl_FragColor = vec4(1.0, 1.0, 0.0, 0.0); return; }
        vec3 n = normalize(crossN);
        float bounce = 0.0;
        float spin = dither() * 6.283, hide = 0.0, contact = 1.0, air = 0.0;
        for (int i = 0; i < TAPS; i++) {
          // Every other tap looks close by, for corners and feet; the rest look farther, for walls and trees.
          float t = (float(i) + 0.5) / float(TAPS), ang = spin + float(i) * 2.399963, R = i % 2 == 0 ? 2.6 : 0.95; vec2 uv = vUv + vec2(cos(ang), sin(ang)) * t * R / (uTan * 2.0 * -p.z);
          if (!inside(uv)) continue;
          vec3 v = spot(uv) - p;
          float d = length(v), cosine = dot(n, v / max(d, 0.001));
          float cover = max(0.0, cosine - (uLandscape ? .075 : .12)) * (1.0 - smoothstep(0.0, R * 1.6, d));
          hide += cover;
          #ifdef ULTRA
            // Reuse five of the broad AO taps. Only nearby surfaces facing
            // into this hemisphere can return light. Cap hot particles.
            if (uLandscape && i % 4 == 2 && cover > 0.0) {
              float incident = dot(texture2D(tScene, uv).rgb, vec3(.32,.61,.07));
              bounce += cover * min(incident, 1.5);
            }
          #endif
        }
        float o = 1.0 - clamp(hide / float(TAPS) * 2.0, 0.0, 0.7) * (1.0 - smoothstep(180.0, 420.0, -p.z));
        #ifdef ULTRA
          float j = dither(); vec3 s = (transpose(mat3(uCam)) * uSunDir);
          // A short walk towards the sun finds the gaps that the shadow map is too coarse for.
          if (dot(n, s) > 0.12 && -p.z < 200.0) for (int i = 0; i < 10; i++) {
            vec3 q = p + n * 0.1 + s * (float(i) + j + 1.0) * 0.12;
            vec2 uv = onScreen(q);
            if (q.z >= -uClip.x || !inside(uv)) break;
            float d = -q.z - eye(uv);
            if (d > 0.08 && d < 0.5) { contact = mix(float(i) / 10.0, 1.0, smoothstep(100.0, 200.0, -p.z)); break; }
          }
          // Integrate light only along the part of the ray inside the ground mist.
          // Avoid a uniform warm veil across the entire picture in clear weather.
          vec3 eyeAt = uCam[3].xyz, w = (uCam * vec4(p, 1.0)).xyz, ray = w - eyeAt;
          if (w.y < 12.0 && ray.y < -0.001 && uHasSun > 0.5 && uGloom < 0.95) {
            float from = clamp((eyeAt.y - 12.0) / -ray.y, 0.0, 1.0);
            vec3 st = eyeAt + ray * from, run = w - st; float len = length(run);
            run *= min(1.0, 70.0 / max(len, 0.001)); len = min(len, 70.0);
            for (int i = 0; i < 14; i++) {
              vec3 q = st + run * (float(i) + j) / 14.0;
              float density = exp(-max(0.0, q.y) * 0.23) * (0.4 + 0.75 * noise(q.xz * 0.06 + vec2(uTime * 0.035, q.y * 0.1)));
              air += lit(q) * density;
            }
            air = (1.0 - exp(-air / 14.0 * len * 0.035)) * mix(0.24, 1.0, uThick) * (1.0 - uGloom);
          }
        #endif
        gl_FragColor = vec4(o, contact, air, bounce * .4);
      }`, { ...depth, ...light, uHalf: this.half, uPx: this.px, uSunBox: this.sunBox, tSun: this.sunMap, tScene: { value: this.scene.texture }, uHasSun: this.hasSun, uThick: this.thick, uGloom: this.gloom });
    this.mix = quad(/* glsl */ `varying vec2 vUv; uniform sampler2D tColor, tShade; uniform vec2 uHalf; uniform vec3 uHaze, uSunDir; uniform float uThick, uFar, uTime, uDusk, uGloom; uniform mat4 uCam; ${DEPTH} ${NOISE}
      vec3 skyAt(float h) { vec3 a = mix(vec3(0.92, 0.78, 0.60), vec3(0.60, 0.38, 0.44), uDusk), b = mix(vec3(0.40, 0.55, 0.74), vec3(0.24, 0.18, 0.38), uDusk); return mix(mix(a, b, smoothstep(0.1, 0.8, h)), vec3(0.42, 0.45, 0.52), uGloom * 0.6); }
      void main() {
        vec4 raw = texture2D(tColor, vUv); vec3 c = raw.rgb, p = place(vUv), s = vec3(0.0); float z = -p.z, w = 0.0, bounce = 0.0;
        #ifdef PLAIN
          s = vec3(1.0, 1.0, 0.0);
        #else
          // Joint bilateral upsample from the actual centers of the half-size buffer.
          // This keeps the shadow of a tree from bleeding across its silhouette.
          vec2 center = (floor(vUv / uHalf) + 0.5) * uHalf;
          for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
            vec2 uv = clamp(center + vec2(x, y) * uHalf, uHalf * 0.5, 1.0 - uHalf * 0.5);
            vec2 dist = (uv - vUv) / uHalf;
            float k = exp(-dot(dist, dist) * 1.25 - abs(eye(uv) - z) / max(0.3, z * 0.006));
            vec4 tap = texture2D(tShade, uv);
            s += tap.rgb * k; bounce += tap.a * k; w += k;
          }
          s = w > 0.001 ? s / w : vec3(1.0, 1.0, 0.0);
        #endif
        vec3 q = (uCam * vec4(p, 1.0)).xyz;
        #ifdef ULTRA
          // Water leaves its mark in alpha. It mirrors what stands on the bank, and the sky where nothing does.
          float wet = 1.0 - clamp(raw.a, 0.0, 1.0);
          // Beyond the bank, fade to the water shader before dropping the ray walk.
          float reflection = wet * (uSiege ? 1. - smoothstep(135., 265., z) : 1.);
          if (reflection > 0.02) {
            vec2 f = q.xz * vec2(0.9, 1.3); float t = uTime * 0.7, e = 0.35; vec2 g = vec2(noise(f + vec2(e, t)) - noise(f - vec2(e, -t)), noise(f + vec2(t, e)) - noise(f + vec2(t, -e))) + 0.5 * vec2(noise(f * 2.7 + vec2(e, -t)) - noise(f * 2.7 - vec2(e, t)), noise(f * 2.7 + vec2(-t, e)) - noise(f * 2.7 - vec2(t, e)));
            vec3 up = normalize(vec3(g.x * 0.055, 1.0, g.y * 0.055)), look = normalize(q - uCam[3].xyz), out3 = reflect(look, up);
            vec3 dir = transpose(mat3(uCam)) * out3, mirror = skyAt(max(out3.y, 0.0));
            float shown = 0.0, stride = 0.35 + z * 0.002, far = stride, previous = -1.0;
            vec2 at = vUv;
            for (int i = 0; i < 26; i++) {
              far += stride; vec3 m = p + dir * far; at = onScreen(m);
              if (m.z >= -uClip.x || !inside(at)) break;
              float d = -m.z - eye(at);
              if (d > 0.0 && previous <= 0.0 && d < stride * 1.7 + 0.15) {
                // Refine the crossing inside the last step; do not reflect the water itself.
                float lo = far - stride, hi = far;
                for (int j = 0; j < 3; j++) {
                  float mid = (lo + hi) * 0.5; vec3 test = p + dir * mid; vec2 uv = onScreen(test);
                  if (inside(uv) && -test.z > eye(uv)) hi = mid; else lo = mid;
                }
                at = onScreen(p + dir * hi);
                vec4 seen = texture2D(tColor, at);
                vec2 rim = smoothstep(vec2(0.0), vec2(0.10), at) * smoothstep(vec2(0.0), vec2(0.10), 1.0 - at);
                shown = rim.x * rim.y * smoothstep(0.7, 0.98, seen.a) * (1.0 - smoothstep(24.0, 52.0, far));
                mirror = mix(mirror, seen.rgb, shown);
                break;
              }
              previous = d; stride *= 1.12;
            }
            float grazing = pow(1.0 - clamp(dot(-look, up), 0.0, 1.0), 3.0);
            c = mix(c, mirror * mix(0.52, 0.42, uDusk), reflection * (0.06 + grazing * 0.38) * mix(0.5, 1.0, shown));
            vec3 h = normalize(uSunDir - look);
            vec3 fine = normalize(vec3(g.x * 0.5, 1.0, g.y * 0.5));
            c += vec3(1.0, 0.80, 0.55) * pow(max(0.0, dot(h, fine)), 200.0) * reflection * 1.2 * (1.0 - uGloom) * s.g;
          }
          // Deepen contact at feet and eaves using the existing occlusion and
          // shadow samples. Leave reflections and dusk light alone.
          float daylight = uLandscape ? (1.0 - wet) * (1.0 - uDusk) * (1.0 - uGloom) : 0.0;
          float moon = uLandscape ? smoothstep(.47, 1., uDusk) : 0.;
          float surface = uLandscape ? (1.0 - wet) * (1.0 - smoothstep(1.0, 2.5, max(c.r, c.g))) : 0.0;
          c *= mix(vec3(1.), vec3(.94,1.10,1.09), moon * surface);
          c *= 1.0 - (1.0 - s.g) * (1.0 - wet) * (0.20 + 0.20 * daylight);
          float occlusion = 1.0 - s.r;
          s.r = max(.035, s.r * (1.0 - occlusion * surface * (1.21 + .89 * daylight)));
          c += sqrt(max(c, vec3(0.0))) * vec3(.28,.195,.105) * surface * min(.42, bounce / max(w,.001));
        #endif
        c *= mix(vec3(0.52, 0.50, 0.57), vec3(1.0), s.r);
        float low = exp(-max(0.0, q.y + 1.0) * 0.22), away = smoothstep(uFar * 0.95, uFar * 2.8, z);
        float haze = clamp(away * (0.1 + low * 0.14) + uThick * (0.12 + 0.4 * low) * smoothstep(uFar * 0.7, uFar * 1.5, z) + uThick * low * 0.1, 0.0, 0.9); if (z > uClip.y * 0.97) haze = uThick * 0.6;
        if (uSiege) {
          // A single, cool depth gradient. Keep local contrast at strategy zoom,
          // let the sea retain its colour, and preserve the weather controls.
          float distancePast = max(0., z - uFar);
          float mist = uThick * (.12 + .4 * low) * smoothstep(uFar * .7, uFar * 1.5, z) + uThick * low * .1;
          float air = .16 * smoothstep(8., 135., distancePast) + .56 * smoothstep(58., 535., distancePast);
          air *= mix(.64, 1., smoothstep(150., 480., distancePast));
          haze = z >= uClip.y * .9999 ? uThick * .52 : air * mix(.46, 1., clamp(raw.a,0.,1.)) + mist;
          haze = clamp(haze, 0., .9);
        }
        c = mix(c, uHaze, haze);
        #ifdef ULTRA
          vec3 warm = mix(vec3(1.0, 0.86, 0.67), vec3(0.98, 0.66, 0.52), uDusk);
          warm = mix(warm, vec3(.035,.078,.16), moon);
          if (z < uClip.y * 0.97) c = mix(c, warm * 0.65, s.b * 0.20);
          if (uLandscape) {
            // Forward scatter follows the sun in world space. Keep the nearby
            // streets clear and let the light build across open water.
            vec3 ray = normalize(q - uCam[3].xyz);
            float facing = max(0., dot(ray, uSunDir));
            float distanceFade = smoothstep(uFar + 35., uFar + 420., z);
            float beam = pow(facing, 4.) * distanceFade * (1. - uGloom) * (1. - moon);
            float glint = wet * smoothstep(.08, .24, raw.r);
            c += vec3(1., .60, .24) * beam * (.55 + .72 * facing * facing + .93 * glint);
          }
        #endif
        // Moving units and animated water need more current-frame weight.
        gl_FragColor = vec4(c, max(clamp(raw.a - 1.0, 0.0, 1.0), 0.4 * (1.0 - clamp(raw.a, 0.0, 1.0))));
      }`, { ...depth, ...light, tColor: { value: this.scene.texture }, tShade: { value: this.shade.texture }, uHalf: this.half, uHaze: { value: new THREE.Color() }, uThick: this.thick, uGloom: this.gloom, uFar: { value: 100 } });
    // Blends every frame with the ones before, moved to where the camera sees them now. Thin edges stop flickering while the view moves.
    // What does not fit its surroundings any more (somebody walked away) is pulled back to the colours around it, so nobody leaves a trail.
    this.steady = quad(/* glsl */ `varying vec2 vUv; uniform sampler2D tColor, tPast; uniform vec2 uPx; uniform mat4 uCam, uBefore; uniform float uFresh; ${DEPTH}
      vec3 tame(vec3 c) { return c / (1.0 + max(c.r, max(c.g, c.b))); } vec3 wild(vec3 c) { return c / max(0.001, 1.0 - max(c.r, max(c.g, c.b))); }
      vec3 old(vec2 uv) { // Catmull-Rom in five taps: the picture stays sharp although it is resampled every frame.
        vec2 q = uv / uPx, m = floor(q - 0.5) + 0.5, f = q - m, a = f * (-0.5 + f * (1.0 - 0.5 * f)), b = 1.0 + f * f * (-2.5 + 1.5 * f), c = f * (0.5 + f * (2.0 - 1.5 * f)), d = f * f * (-0.5 + 0.5 * f), g = b + c; vec2 p0 = (m - 1.0) * uPx, p1 = (m + c / g) * uPx, p2 = (m + 2.0) * uPx;
        vec4 s = vec4(tame(texture2D(tPast, vec2(p1.x, p0.y)).rgb), 1.0) * g.x * a.y + vec4(tame(texture2D(tPast, vec2(p0.x, p1.y)).rgb), 1.0) * a.x * g.y + vec4(tame(texture2D(tPast, p1).rgb), 1.0) * g.x * g.y + vec4(tame(texture2D(tPast, vec2(p2.x, p1.y)).rgb), 1.0) * d.x * g.y + vec4(tame(texture2D(tPast, vec2(p1.x, p2.y)).rgb), 1.0) * g.x * d.y; return max(s.rgb / s.a, vec3(0.0)); }
      void main() {
        vec4 rawNow = texture2D(tColor, vUv); float z = eye(vUv);
        // Keep linear view depth in history alpha. A reset must not read an uninitialized image or project through w=0.
        float depth = z / uClip.y;
        if (uFresh > 0.99) { gl_FragColor = vec4(max(rawNow.rgb, vec3(0.0)), depth); return; }
        vec4 was = uBefore * (uCam * vec4(place(vUv), 1.0));
        if (was.w <= 0.0) { gl_FragColor = vec4(max(rawNow.rgb, vec3(0.0)), depth); return; }
        vec2 uv = was.xy / was.w * 0.5 + 0.5;
        if (!inside(uv) || abs(texture2D(tPast, uv).a * uClip.y - was.w) > max(0.25, was.w * 0.012)) {
          gl_FragColor = vec4(max(rawNow.rgb, vec3(0.0)), depth); return;
        }
        vec3 m1 = vec3(0.0), m2 = vec3(0.0), now = tame(max(rawNow.rgb, vec3(0.0)));
        float alive = rawNow.a;
        for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
          vec4 raw = texture2D(tColor, vUv + vec2(x, y) * uPx);
          alive = max(alive, raw.a); vec3 c = tame(max(raw.rgb, vec3(0.0))); m1 += c; m2 += c * c;
        }
        m1 /= 9.0;
        vec3 dev = sqrt(max(vec3(0.0), m2 / 9.0 - m1 * m1)) * 1.05 + 0.003;
        // React faster during movement; animated units must not leave silhouettes behind.
        float motion = length((uv - vUv) / uPx);
        float k = max(max(uFresh, alive), mix(0.18, 0.65, smoothstep(0.5, 12.0, motion)));
        vec3 past = clamp(old(uv), max(vec3(0.0), m1 - dev), m1 + dev);
        gl_FragColor = vec4(wild(clamp(mix(past, now, k), vec3(0.0), vec3(0.995))), depth);
      }`, { ...depth, tColor: { value: this.mixed.texture }, tPast: { value: this.past[0].texture }, uPx: this.px, uCam: this.cam, uBefore: this.before, uFresh: this.fresh });
    // The downsample and composite passes use the same focus band.
    this.near = quad(/* glsl */ `varying vec2 vUv; uniform sampler2D tColor; uniform vec2 uPx; ${DEPTH} ${FOCUS}
      void main() {
        float z = eye(vUv), b = blurOf(z), w = 0.0; vec3 c = vec3(0.0);
        if (uSiege && abs(b) < .02) { gl_FragColor = vec4(texture2D(tColor,vUv).rgb, b); return; }
        for (int i = 0; i < 4; i++) {
          vec2 uv = vUv + (vec2(i % 2, i / 2) - 0.5) * uPx;
          float d = eye(uv), k = exp(-abs(d - z) / max(0.3, z * 0.015));
          c += texture2D(tColor, uv).rgb * k; w += k;
        }
        gl_FragColor = vec4(w > 0.001 ? c / w : texture2D(tColor, vUv).rgb, b);
      }`, { ...depth, tColor: { value: this.mixed.texture }, uPx: this.px, uFocus: this.focus, uBlur: this.blur });
    this.bokeh = quad(/* glsl */ `varying vec2 vUv; uniform sampler2D tSoft; uniform vec2 uHalf; uniform bool uLandscape;
      #ifdef ULTRA
        #define TAPS 24
      #else
        #define TAPS 12
      #endif
      void main() {
        vec4 me = texture2D(tSoft, vUv); float off = abs(me.a);
        if (off < 0.02) { gl_FragColor = vec4(me.rgb, 0.0); return; }
        float size = clamp((uLandscape ? .00335 : .0028) / uHalf.y, .75, 4.0) * off;
        vec3 sum = me.rgb; float w = 1.0;
        for (int i = 0; i < TAPS; i++) {
          float r = sqrt((float(i) + 0.5) / float(TAPS)) * size, a = float(i) * 2.399963;
          vec4 s = texture2D(tSoft, vUv + vec2(cos(a), sin(a)) * r * uHalf);
          // Sharp surfaces and the opposite side of the focus plane cannot bleed into a blurred surface.
          float k = smoothstep(0.02, 0.24, s.a * sign(me.a)) * (1.0 - smoothstep(0.15, 0.5, abs(s.a - me.a)));
          // Feather the disc to avoid a hard rim on fine branches and bright windows.
          if (uLandscape) k *= 1. - .78 * (float(i) + .5) / float(TAPS);
          sum += s.rgb * k; w += k;
        }
        gl_FragColor = vec4(sum / w, smoothstep(0.03, 0.65, off));
      }`, { uLandscape: landscape, tSoft: { value: this.soft[0].texture }, uHalf: this.half });
    this.grade = quad(/* glsl */ `varying vec2 vUv; uniform sampler2D tColor, tSoft; uniform vec2 uPx; uniform float uDusk, uGloom, uTime, uLight, uColour, uNight; ${DEPTH} ${FOCUS} ${VILLAGE_COLOUR}
      void main() {
        vec3 c = texture2D(tColor, vUv).rgb; vec2 mid = vUv - 0.5;
        // A small edge-directed AA pass on top of MSAA and temporal reprojection.
        vec3 nw = texture2D(tColor, vUv + vec2(-1.0, -1.0) * uPx).rgb, ne = texture2D(tColor, vUv + vec2(1.0, -1.0) * uPx).rgb, sw = texture2D(tColor, vUv + vec2(-1.0, 1.0) * uPx).rgb, se = texture2D(tColor, vUv + vec2(1.0, 1.0) * uPx).rgb; const vec3 L = vec3(0.2126, 0.7152, 0.0722);
        float a = sqrt(max(0.0, dot(nw, L))), b = sqrt(max(0.0, dot(ne, L))), d = sqrt(max(0.0, dot(sw, L))), e = sqrt(max(0.0, dot(se, L))), m = sqrt(max(0.0, dot(c, L))), lo = min(m, min(min(a, b), min(d, e))), hi = max(m, max(max(a, b), max(d, e)));
        if (hi - lo > max(0.055, hi * 0.12)) {
          vec2 dir = vec2(-((a + b) - (d + e)), (a + d) - (b + e)); dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + max((a + b + d + e) * 0.03, 0.008)), -4.0, 4.0) * uPx;
          c = mix(c, 0.5 * (texture2D(tColor, vUv - dir * 0.1667).rgb + texture2D(tColor, vUv + dir * 0.1667).rgb), 0.5);
        }
        #ifdef ULTRA
          // Use the four existing taps in perceptual space. Feather high contrast
          // edges without bright windows bleeding into a darker roof.
          if (uLandscape || uNight > 0.) {
            float edge = smoothstep(.04,.26,hi-lo) * smoothstep(.12,.33,hi);
            vec3 soft = .25 * (sqrt(nw) + sqrt(ne) + sqrt(sw) + sqrt(se));
            float weight = uLandscape ? mix(.095 + .27 * edge, .32 * edge, uNight) : .32 * uNight * edge;
            vec3 aa = mix(sqrt(c), soft, weight);
            c = aa * aa;
          }
        #endif
        #if defined(FINE) || defined(ULTRA)
          // Full-resolution depth gates the half-resolution blur: in-focus models stay crisp.
          if (uBlur > 0.01) {
            float mask = smoothstep(0.03, 0.65, abs(blurOf(eye(vUv))));
            if (mask > 0.0) { vec4 soft = texture2D(tSoft, vUv); c = mix(c, soft.rgb, min(mask, soft.a) * (uSiege ? .94 : .75)); }
          }
        #endif
        // Filmic curve with a firm toe.
        c = max(c, vec3(0.0)) * (0.98 - uGloom * 0.05) * uLight;
        #ifdef ULTRA
          if (uLandscape) {
            // Fitted ACES curve in linear light. Warm the sunlit part of
            // foliage before the shoulder compresses the brightest channels.
            float sun = (1.0-uDusk)*(1.0-uGloom);
            float leaf = smoothstep(.004,.072,c.g-max(c.r,c.b)) * sun;
            float gold = smoothstep(.08,.38, dot(c,L));
            c *= mix(vec3(1.0), vec3(1.04+.20*gold,1.055,.865), leaf);
            c *= mix(.98,1.055,sun);
            c = (c * (2.51*c + .03)) / (c * (2.43*c + .59) + .14);
          } else
        #else
          if (uSiege) c = villageColour(c, uDusk, uGloom); else
        #endif
        {
          c = pow(c, vec3(1.05));
          c = (c * (2.36 * c + 0.05)) / (c * (2.28 * c + 0.54) + 0.13);
        }
        c = clamp(c, 0.0, 1.0);
        // Ease off on already vivid flags and fire, preserve weather and the colour control.
        float l = dot(c, vec3(0.3, 0.59, 0.11)), green = clamp((c.g - max(c.r, c.b)) * 5.0, 0.0, 1.0), warm = smoothstep(0.02, 0.3, c.r - c.b);
        float saturation = .93 - uGloom * .1 - green * .05 + warm * .1;
        #ifndef ULTRA
          if (uSiege) {
            float chroma = max(c.r, max(c.g,c.b)) - min(c.r, min(c.g,c.b));
            saturation = 1. + .105 * (1. - smoothstep(.06,.48,chroma)) - .13 * uGloom;
          }
        #endif
        c = mix(vec3(l), c, saturation * uColour); c.r += green * l * 0.05; c.b -= green * l * 0.02;
        // Cold shade against warm light.
        vec3 shade = mix(vec3(0.94, 0.99, 1.07), vec3(0.95, 0.94, 1.12), uDusk), light = mix(vec3(1.06, 1.01, 0.94), vec3(1.08, 0.98, 0.94), uDusk); c *= mix(mix(shade, vec3(0.97, 1.0, 1.05), uGloom * 0.5), light, smoothstep(0.04, 0.55, l));
        c = clamp(c, 0.0, 1.0); c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); c = mix(c, c * c * (3.0 - 2.0 * c), 0.15);
        #ifdef ULTRA
          if (uLandscape) {
            float sun = (1.0 - uGloom) * (1.0 - uDusk);
            float value = dot(c,L);
            float blue = smoothstep(.06,.43,c.b - max(c.r,c.g*.68));
            float amber = smoothstep(.06,.45,c.r - c.b);
            vec3 print = mix(vec3(value), c, .98 + .02*blue - .075*amber);
            print *= mix(vec3(1.034,1.008,.972), vec3(.94,.96,.96), blue);
            print += vec3(.022,.016,.028) * (1.0-smoothstep(.035,.36,value));
            print = mix(vec3(dot(print, L)), print, 1. - .10 * sun);
            c = mix(c, print, .36 + .64*sun);
          }
        #endif
        c *= 1.0 - smoothstep(0.12, 0.85, dot(mid, mid) * 1.7) * 0.10;
        // A still dither hides banding. Moving grain made the picture tingle.
        float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5; c += grain / 255.0; gl_FragColor = vec4(c, 1.0);
      }`, { ...depth, tColor: { value: this.mixed.texture }, tSoft: { value: this.soft[1].texture }, uPx: this.px, uDusk: this.dusk, uFocus: this.focus, uBlur: this.blur, uGloom: this.gloom, uTime: this.time, uLight: this.light, uColour: this.colour, uNight: this.night });
  }
  size(w: number, h: number, ratio: number, tier: Tier) {
    const W = Math.max(2, Math.floor(w * ratio)), H = Math.max(2, Math.floor(h * ratio));
    const hw = Math.max(1, W >> 1), hh = Math.max(1, H >> 1), lens = tier === 'fine' || tier === 'ultra';
    this.scene.setSize(W, H); this.mixed.setSize(W, H);
    for (const t of this.past) t.setSize(W, H);
    this.fresh.value = 1;
    this.shade.setSize(hw, hh);
    for (const t of this.soft) t.setSize(lens ? hw : 4, lens ? hh : 4);
    this.bloom.setSize(hw, hh); this.px.value.set(1 / W, 1 / H); this.half.value.set(1 / hw, 1 / hh);
    const defs = tier === 'ultra' ? { ULTRA: 1 } : tier === 'fine' ? { FINE: 1 } : tier === 'plain' ? { PLAIN: 1 } : {};
    if (tier !== this.tier) for (const q of [this.ao, this.mix, this.grade, this.bokeh]) {
      const m = q.material as THREE.ShaderMaterial; m.defines = defs; m.needsUpdate = true;
    }
    this.tier = tier;
  }
  private lights?: NightLights;
  render(o: Air, sources?: NightSources) {
    const c = this.c, t = Math.tan((c.fov * Math.PI) / 360), r = this.r, u = (this.mix.material as THREE.ShaderMaterial).uniforms, top = this.tier === 'ultra';
    this.clip.value.set(c.near, c.far); this.tan.value.set(t * c.aspect, t); u.uHaze.value.copy(o.haze); this.thick.value = o.thick; u.uFar.value = o.siege && o.photo ? Math.min(120, Math.max(75, c.position.y * 1.4)) : Math.max(75, o.focus); this.dusk.value = o.dusk; this.focus.value = o.focus; this.gloom.value = o.gloom; this.time.value = o.time % 600; this.siege.value = o.siege;
    // Keep the entire battlefield readable. Reserve the lens passes for photos
    // and an explicit request for more blur in the lighting controls.
    if (o.siege && o.photo) {
      // A low-angle portrait can miss the ground and focus at the camera
      // limit. Preserve a soft horizon even when the centre ray sees sky.
      this.focus.value = Math.min(o.focus, Math.max(125, c.position.y * 2.2));
      this.blur.value = Math.min(1, .84 * this.soften);
    } else {
      const lens = o.siege ? Math.max(0, this.soften - 1) : this.soften;
      this.blur.value = Math.max(0, 1 - Math.max(0, o.focus - 60) / 150) * lens;
    }
    const night = nightfall(o.dusk);
    // High shares the depth-aware window pass. Drop it when adaptive quality
    // leaves Fine, and never collect Ultra's portable lanterns on High.
    const windowsOnly = o.siege && this.tier === 'fine';
    const evening = o.siege && !top ? THREE.MathUtils.smoothstep(o.dusk, .47, 1) : 0;
    const localLight = windowsOnly ? .84 * evening : night;
    sources?.update(localLight, windowsOnly);
    if (this.sun.castShadow && !this.sun.shadow.map) r.shadowMap.needsUpdate = true;
    r.setRenderTarget(this.scene); r.render(this.s, c);
    if (top) { this.sunDir.value.copy(this.sun.position).sub(this.sun.target.position).normalize(); this.sunBox.value.copy(this.sun.shadow.matrix); this.sunMap.value = this.sun.shadow.map?.depthTexture ?? null; this.hasSun.value = this.sunMap.value ? 1 : 0; }
    if (this.tier !== 'plain') { r.setRenderTarget(this.shade); this.ao.render(r); } r.setRenderTarget(this.mixed); this.mix.render(r);
    this.night.value = night;
    if (sources && localLight > 0) {
      this.lights ??= new NightLights(DEPTH, { uClip: this.clip, uTan: this.tan, uPx: this.px,
        tDepth: { value: this.scene.depthTexture }, tScene: { value: this.scene.texture } });
      this.lights.render(r, c, sources, localLight, o.time, windowsOnly);
    }
    const [from, to] = this.past; (this.steady.material as THREE.ShaderMaterial).uniforms.tPast.value = from.texture; r.setRenderTarget(to); this.steady.render(r);
    // Both targets are RGBA16F at the same size. Keep history free of bloom without a full-screen shading pass.
    r.copyFramebufferToTexture(this.mixed.texture);
    this.past[0] = to; this.past[1] = from;
    this.before.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); this.fresh.value = 0.18;
    this.bloom.strength = landscape.value ? .153 + o.dusk * .063 : .16 + o.dusk * .14;
    this.bloom.radius = landscape.value ? .23 : .48;
    this.bloom.threshold = landscape.value ? 1.03 : 1.15 - (o.high ? .13 : .39) * evening;
    this.bloom.render(r, this.shade, this.mixed, 0, false);
    if ((top || this.tier === 'fine') && this.blur.value > 0.01) { r.setRenderTarget(this.soft[0]); this.near.render(r); r.setRenderTarget(this.soft[1]); this.bokeh.render(r); }
    r.setRenderTarget(null); this.grade.render(r);
  }
}

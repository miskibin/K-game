import * as THREE from 'three';

// One camera-facing sheet per hearth. The instance is rooted in the fuel, with
// independent width and height so the bellows can fan a wide, low bed of coals.
export function fireBatch(count: number, clock: THREE.IUniform<number>, socket = new THREE.Matrix4(), blue = false) {
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(2, 2).translate(0, .62, 0),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false,
      uniforms: { uTime: clock, socket: { value: socket }, blue: { value: blue } },
      vertexShader: `
        uniform mat4 socket;
        varying vec2 uvFire;
        varying float phase;
        varying float tilt;
        void main() {
          mat4 source = modelMatrix * instanceMatrix * socket;
          vec4 base = viewMatrix * source[3];
          phase = dot(source[3].xz, vec2(3.71, 2.37));
          float w = length(source[0].xyz), h = length(source[1].xyz);
          float down = clamp(viewMatrix[1].z, 0., 1.);
          float up = sqrt(1. - down * down);
          // Keep the fire seated in the bowl when looking down into it.
          tilt = down * down;
          uvFire = position.xy;
          base.x += position.x * w + position.y * (viewMatrix * source[1]).x;
          base.y += position.y * max(h * up, w * down * .48) - w * tilt * .16;
          base.z += clamp(position.y, 0., .85) * h * down;
          gl_Position = projectionMatrix * base;
        }`,
      fragmentShader: `
        uniform float uTime;
        uniform bool blue;
        varying vec2 uvFire;
        varying float phase;
        varying float tilt;

        float hash(vec2 p) {
          vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973));
          q += dot(q, q.yzx + 33.33);
          return fract((q.x + q.y) * q.z);
        }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3. - 2. * f);
          return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
                     mix(hash(i + vec2(0,1)), hash(i + 1.), f.x), f.y) - .5;
        }

        void main() {
          vec2 p = uvFire;
          float t = uTime * 1.65 + phase;
          // Two scales of rising eddies split the tips and peel off little wisps.
          vec2 flow = p * vec2(5., 3.) - vec2(phase, t * 2.1);
          float curl = noise(flow) + .42 * noise(flow * 2.3 + t * .6);
          float y = p.y * (1. + .07 * sin(t * 4.)) - curl * .26;
          float x = p.x + max(p.y, 0.) * (.11 * sin(8. * p.y - 3. * t) + .2 * curl);
          float side = abs(x);
          float heat = 1. - y - side * 2.85;
          heat = max(heat, .6 + .13 * sin(t * 5. + sign(x)) - y - 3.8 * abs(side - .22 + .1 * y));
          heat += curl * .42 + noise(flow * vec2(3., 1.4)) * .2;
          float bed = length(vec2(p.x * 2.55, (p.y - .16) * mix(4.5, 2.7, tilt)));
          heat = mix(heat, .92 - length((p - vec2(0.,.32))*vec2(2.85,1.48)) + curl*.44, tilt*.85);
          heat = min(heat, mix(1. - bed, 1., smoothstep(.08, .35, p.y)));
          float aa = clamp(fwidth(p.x) * 2., .035, .28);
          float core = smoothstep(-.09-aa, .15+aa, heat);
          float glow = exp(-dot(p - vec2(0,.22), p - vec2(0,.22)) * 6.) * .34;
          vec3 colour = mix(vec3(1.55,.045,.006), vec3(2.6,.64,.035), smoothstep(.02,.48,heat));
          colour = mix(colour, vec3(3.6,2.1,.56), smoothstep(.4,.96,heat));
          vec3 halo = vec3(1.1,.12,.008);
          float spark = 0.;
          for (int i = 0; i < 5; i++) {
            float k = float(i) * 1.618 + phase;
            float age = fract(t * (.39 + .06 * sin(k)) + k);
            vec2 pos = vec2(.31 * sin(17. * k) + age * .16 * sin(k + 7. * age), .22 + 1.26 * age);
            float d = length((p - pos) * vec2(1.,.51));
            spark += (1. - smoothstep(.003,.017 + aa * .055,d)) * sin(age * 3.14159);
          }
          float fade = smoothstep(-.38,-.16,p.y) * (1.-smoothstep(1.38,1.62,p.y));
          float alpha = max(max(core,glow),spark) * fade;
          if (alpha < .003) discard;
          vec3 rgb = mix(halo, colour, core);
          rgb = mix(rgb, vec3(4.,1.4,.15), spark);
          if (blue) rgb = rgb.bgr * vec3(.8,1.65,1.);
          gl_FragColor = vec4(rgb,alpha);
          #include <colorspace_fragment>
        }`,
    }), count);
  mesh.renderOrder = 5;
  return mesh;
}

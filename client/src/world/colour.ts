// Linear light, before display conversion. Low runs this in the material;
// Medium and High run it once, after antialiasing and bloom.
export const VILLAGE_COLOUR = /* glsl */ `
  vec3 villageColour(vec3 c, float dusk, float gloom) {
    float sun = (1. - dusk) * (1. - gloom);
    float leaf = smoothstep(.005, .075, c.g - max(c.r, c.b));
    c *= mix(vec3(1.), vec3(1.18, 1.04, .87), sun * leaf);
    float moon = smoothstep(.47, 1., dusk);
    c *= mix(vec3(1. + .07 * sun), vec3(.54, .77, .98), moon);
    // Keep detail in shaded timber, roll off bright plaster and snow.
    c = (c * (2.51 * c + .044)) / (c * (2.43 * c + .59) + .14);
    return clamp(c, 0., 1.);
  }`;

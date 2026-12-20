import * as THREE from 'three'

/**
 * One shader draws every point on the site. Each point is a soft disc whose size, alpha
 * and colour come from per-point attributes; the two colours (bone and accent) come from
 * CSS. Points are blended additively, so overlapping points glow like a LiDAR scan.
 *
 * Positioning has four modes (a #define picks one):
 *   MODE_3D     a normal camera projection (Earth, desk)
 *   MODE_SCREEN points laid out on the laptop screen, mapped through a homography, and
 *               morphed onto the project tiles in the page
 *   MODE_GRID   a flat lattice around the focus, drawn at several spacings at once so
 *               the plunge after the tiles reads as pixels inside pixels
 *   MODE_BITS   a grid of 0/1 glyphs that can gather into a word
 * After positioning, every mode shares the same effects: cursor stir, iris mask, the
 * scan-line reveal, twinkle, and sub-pixel fading.
 */

export const MAX_GROUPS = 8

const vertex = /* glsl */ `
in float aSize;
in float aAlpha;
in float aColor;
in float aSeed;
in float aGroup;

#if defined(MODE_SCREEN)
in vec2 aUV;      // position on the laptop screen, 0..1 (y down)
in vec3 aTile;    // position inside a project tile, 0..1, and the tile index
uniform mat3 uH;  // laptop screen (u, v) -> NDC, a perspective homography
uniform vec4 uTileRects[4]; // x, y (top-left, NDC), w, h (NDC, y up)
uniform float uTileMorph[4]; // 0 on the laptop .. 1 settled in the page tile
uniform float uTileFade[4];
uniform float uTileBoost[4];
uniform float uLaptopSize; // point size while still on the laptop, relative to the page
uniform float uPreFade;    // dims points still on the laptop picture once the page arrives
#endif

#if defined(MODE_GRID)
in vec2 aCell;    // integer lattice cell, centred on the focus
uniform float uSpacing;   // lattice spacing in CSS px
uniform float uGridRadius; // cells from the centre to the faded edge
#endif

#if defined(MODE_BITS)
in vec2 aCell;    // glyph cell, centred on the focus
in vec2 aDot;     // dot position inside the 3x5 glyph
in vec2 aMask;    // is this dot lit for a 0 (x) or for a 1 (y)
in vec2 aTarget;  // where the dot goes when the text forms, in text pixels from its centre
uniform vec2 uCellSize;
uniform float uScale;
uniform float uForm;
uniform float uTextPitch; // CSS px per text pixel
uniform vec2 uTextCentre; // NDC
uniform vec2 uReach;      // grid half-size in cells, for the soft edge
#endif

#if defined(MODE_DUST)
in vec2 aDir;
#endif

uniform float uTime;
uniform float uPixelRatio;
uniform vec2 uViewport;  // CSS px
uniform float uOpacity;
uniform float uSizeScale;
uniform float uAttenuate;
uniform float uRefDepth;
uniform float uTwinkle;
uniform vec3 uPointer;   // NDC x, y, strength
uniform vec2 uStir;      // radius (NDC y units), amount
uniform vec2 uFocus;     // NDC
uniform vec3 uReveal;    // centre NDC, radius (NDC y units); radius < 0 turns it off
uniform float uScan;     // radius of the reveal wave from the focus
uniform float uGroupWeights[${MAX_GROUPS}];
uniform float uGroupBoost[${MAX_GROUPS}];
uniform float uDepthFade; // MODE_3D: fade points facing away (used by the Earth)
#if defined(MODE_DUST)
uniform float uZ;
#endif

out float vAlpha;
out float vColor;
out float vSize;

vec2 toNdc(vec2 px) {
  return vec2(px.x / uViewport.x * 2.0, -px.y / uViewport.y * 2.0);
}

void main() {
  int g = int(aGroup + 0.5);
  float alpha = aAlpha * uOpacity * uGroupWeights[g];
  float boost = uGroupBoost[g];
  float size = aSize * uSizeScale;
  vec4 clip;
  float aspect = uViewport.x / uViewport.y;

#if defined(MODE_3D)
  vec4 world = modelMatrix * vec4(position, 1.0);
  vec4 mv = viewMatrix * world;
  clip = projectionMatrix * mv;
  float depth = -mv.z;
  size *= mix(1.0, uRefDepth / max(depth, 1e-6), uAttenuate);
  if (uDepthFade > 0.0) {
    // On a sphere at the origin the normal is the position: hide the far side and soften the limb.
    vec3 n = normalize(world.xyz);
    vec3 toCam = normalize(cameraPosition - world.xyz);
    float facing = dot(n, toCam);
    alpha *= smoothstep(-0.02, 0.16, facing);
    if (g == 3) alpha *= pow(1.0 - clamp(facing, 0.0, 1.0), 5.0) * 3.0; // atmosphere shell
  }
#elif defined(MODE_SCREEN)
  vec3 h = uH * vec3(aUV, 1.0);
  vec2 a = h.xy / h.z;
  int t = int(aTile.z + 0.5);
  vec4 r = uTileRects[t];
  vec2 b = vec2(r.x + aTile.x * r.z, r.y - aTile.y * r.w);
  // Each point leaves at its own moment, so the layout pours rather than slides.
  float m = clamp((uTileMorph[t] * 1.6 - aSeed * 0.6), 0.0, 1.0);
  m = m * m * (3.0 - 2.0 * m);
  clip = vec4(mix(a, b, m), 0.0, 1.0);
  alpha *= mix(uPreFade, uTileFade[t], m);
  boost = max(boost, uTileBoost[t] * m);
  size *= mix(uLaptopSize, 1.0, m);
#elif defined(MODE_GRID)
  clip = vec4(uFocus + toNdc(aCell * uSpacing), 0.0, 1.0);
  alpha *= 1.0 - smoothstep(0.5, 1.0, length(aCell) / uGridRadius);
#elif defined(MODE_BITS)
  vec2 cellPx = aCell * uCellSize + (aDot - vec2(1.0, 2.0)) * uCellSize * vec2(0.24, 0.17);
  vec2 gridNdc = uFocus + toNdc(cellPx * uScale);
  bool inText = aTarget.x > -9000.0;
  float formed = inText ? smoothstep(aSeed * 0.5, aSeed * 0.5 + 0.5, uForm) : 0.0;
  vec2 targetNdc = uTextCentre + toNdc(aTarget * uTextPitch);
  clip = vec4(mix(gridNdc, targetNdc, formed), 0.0, 1.0);
  // Each cell flips between 0 and 1 now and then.
  float tick = floor(uTime * (0.25 + aSeed * 0.5) + aSeed * 13.0);
  float bit = step(0.5, fract(sin(dot(aCell + tick, vec2(12.9898, 78.233))) * 43758.5453));
  float lit = mix(aMask.x, aMask.y, bit);
  alpha *= mix(lit, 1.0, formed);
  // Far away the whole grid is packed into a few pixels: keep its total brightness steady.
  alpha *= min(1.0, uScale * uScale * 1.4);
  if (!inText) alpha *= 1.0 - uForm * 0.25;
  vec2 e = aCell / uReach;
  alpha *= 1.0 - smoothstep(0.55, 1.0, dot(e, e)) * (1.0 - formed);
  boost = max(boost, formed);
  size *= mix(1.0, 1.5, formed);
#elif defined(MODE_DUST)
  // Specks on a log-scale tunnel: each one drifts outward a decade at a time as z falls.
  float phase = fract(aSeed * 7.13 - uZ * 1.0);
  float radius = 0.04 * pow(10.0, phase * 1.6);
  vec2 p = uFocus + aDir * radius * vec2(1.0 / aspect, 1.0);
  clip = vec4(p, 0.0, 1.0);
  alpha *= smoothstep(0.0, 0.2, phase) * (1.0 - smoothstep(0.75, 1.0, phase));
  size *= 0.6 + phase * 1.6;
#endif

  vec2 ndc = clip.xy / clip.w;

  // Twinkle
  alpha *= 1.0 - uTwinkle * 0.4 * (0.5 + 0.5 * sin(uTime * (0.6 + aSeed * 1.8) + aSeed * 61.0));

  // The cursor stirs points like a hand through mist.
  if (uPointer.z > 0.001) {
    vec2 d = ndc - uPointer.xy;
    d.x *= aspect;
    float r2 = dot(d, d);
    float f = uPointer.z * exp(-r2 / (uStir.x * uStir.x));
    vec2 dir = d / max(sqrt(r2), 1e-4);
    dir.x /= aspect;
    ndc += dir * f * uStir.y * (0.5 + aSeed);
  }

  // Iris: only points inside a circle (the opening dot) are drawn.
  if (uReveal.z >= 0.0) {
    vec2 d = ndc - uReveal.xy;
    d.x *= aspect;
    alpha *= 1.0 - smoothstep(uReveal.z * 0.92, uReveal.z, length(d));
  }

  // Scan-line reveal: a ring sweeps out from the focus; points light up as it passes.
  {
    vec2 d = ndc - uFocus;
    d.x *= aspect;
    float front = uScan - length(d);
    float ring = exp(-front * front * 700.0);
    alpha = alpha * smoothstep(-0.01, 0.06, front) + ring * aAlpha * uOpacity * 0.9 * step(-0.05, front);
  }

  // Points smaller than a pixel keep one pixel and fade by area instead of shimmering.
  float px = size * uPixelRatio;
  if (px < 1.0) {
    alpha *= px * px;
    px = 1.0;
  }

  gl_PointSize = px;
  clip.xy = ndc * clip.w;
  gl_Position = clip;
  vAlpha = alpha;
  vColor = clamp(aColor + boost, 0.0, 1.0);
  vSize = px;
}
`

const fragment = /* glsl */ `
layout(location = 0) out highp vec4 outColor;
in float vAlpha;
in float vColor;
in float vSize;
uniform vec3 uBone;
uniform vec3 uAccent;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r = length(c) * 2.0;
  float soft = 2.0 / max(vSize, 1.0);
  float disc = 1.0 - smoothstep(1.0 - soft - 0.35, 1.0, r);
  float a = disc * vAlpha;
  if (a < 0.003) discard;
  outColor = vec4(mix(uBone, uAccent, vColor), a);
}
`

export type PointMode = 'MODE_3D' | 'MODE_SCREEN' | 'MODE_GRID' | 'MODE_BITS' | 'MODE_DUST'

export interface Palette {
  bone: THREE.Color
  accent: THREE.Color
}

export function createPointsMaterial(mode: PointMode, palette: Palette, extra: Record<string, THREE.IUniform> = {}) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    defines: { [mode]: 1 },
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uViewport: { value: new THREE.Vector2(1, 1) },
      uOpacity: { value: 1 },
      uSizeScale: { value: 1 },
      uAttenuate: { value: 0 },
      uRefDepth: { value: 1 },
      uTwinkle: { value: 0 },
      uPointer: { value: new THREE.Vector3(0, 0, 0) },
      uStir: { value: new THREE.Vector2(0.18, 0.05) },
      uFocus: { value: new THREE.Vector2(0, 0) },
      uReveal: { value: new THREE.Vector3(0, 0, -1) },
      uScan: { value: 100 },
      uGroupWeights: { value: new Array(MAX_GROUPS).fill(1) },
      uGroupBoost: { value: new Array(MAX_GROUPS).fill(0) },
      uDepthFade: { value: 0 },
      uBone: { value: palette.bone },
      uAccent: { value: palette.accent },
      ...extra,
    },
  })
}

/** Attribute arrays for a point cloud, filled by the geometry builders. */
export interface PointData {
  count: number
  position: Float32Array
  size: Float32Array
  alpha: Float32Array
  color: Float32Array
  seed: Float32Array
  group: Float32Array
  extra?: Record<string, { array: Float32Array; itemSize: number }>
}

export function toGeometry(data: PointData): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(data.position, 3))
  g.setAttribute('aSize', new THREE.BufferAttribute(data.size, 1))
  g.setAttribute('aAlpha', new THREE.BufferAttribute(data.alpha, 1))
  g.setAttribute('aColor', new THREE.BufferAttribute(data.color, 1))
  g.setAttribute('aSeed', new THREE.BufferAttribute(data.seed, 1))
  g.setAttribute('aGroup', new THREE.BufferAttribute(data.group, 1))
  for (const [name, attr] of Object.entries(data.extra ?? {})) {
    g.setAttribute(name, new THREE.BufferAttribute(attr.array, attr.itemSize))
  }
  // Positions are computed in the shader for most modes, so never cull on the CPU.
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9)
  return g
}

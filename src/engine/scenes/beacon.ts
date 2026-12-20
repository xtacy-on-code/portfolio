import * as THREE from 'three'
import type { Palette } from '../points-material'
import { smoothstep, type Frame, type ZoomScene } from '../types'

/**
 * The dot: one light in central India that the zoom dives into. It is drawn by a single
 * full-screen triangle whose fragment shader paints a glow around a centre point.
 *
 * Its size follows the zoom like a real 8 m wide light would: tiny from orbit, then, once
 * it is big enough, it opens like an iris. The inside turns clear and shows the desk (the
 * desk scene draws only inside the circle), and the rim expands past the screen edges.
 */
export class BeaconScene implements ZoomScene {
  readonly name = 'beacon'
  ready = true
  private scene = new THREE.Scene()
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private material: THREE.ShaderMaterial
  /** Centre (NDC) and radius (NDC y units) of the opening, shared with the desk scene. */
  readonly iris = new THREE.Vector3(0, 0, -1)
  private centre = new THREE.Vector2()

  constructor(
    palette: Palette,
    /** Where the dot is on screen while the Earth is still visible. */
    private dotOnEarth: THREE.Vector2,
  ) {
    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uCentre: { value: new THREE.Vector2() }, // CSS px from top-left
        uRadius: { value: 2 },
        uOpen: { value: 0 },
        uOpacity: { value: 1 },
        uViewport: { value: new THREE.Vector2(1, 1) },
        uPixelRatio: { value: 1 },
        uTime: { value: 0 },
        uBone: { value: palette.bone },
        uAccent: { value: palette.accent },
      },
      vertexShader: /* glsl */ `
        void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        layout(location = 0) out highp vec4 outColor;
        uniform vec2 uCentre;
        uniform float uRadius;
        uniform float uOpen;
        uniform float uOpacity;
        uniform vec2 uViewport;
        uniform float uPixelRatio;
        uniform float uTime;
        uniform vec3 uBone;
        uniform vec3 uAccent;
        void main() {
          vec2 p = gl_FragCoord.xy / uPixelRatio;
          p.y = uViewport.y - p.y;
          float d = length(p - uCentre);
          float r = uRadius;
          // Closed: a hot core inside a soft accent glow.
          float core = 1.0 - smoothstep(r * 0.55, r, d);
          float glow = exp(-pow(max(d - r * 0.6, 0.0) / (10.0 + r * 1.4), 2.0)) * 0.55;
          // Open: only a thin bright rim and its halo remain.
          float rim = exp(-pow((d - r) / (1.5 + r * 0.012), 2.0));
          float halo = exp(-pow((d - r) / (14.0 + r * 0.06), 2.0)) * 0.35;
          float closed = core + glow;
          float open = rim + halo;
          float pulse = 0.92 + 0.08 * sin(uTime * 2.4);
          vec3 col = uAccent * mix(glow + core * 0.4, open, uOpen) + uBone * core * (1.0 - uOpen) * 0.85;
          float a = mix(closed, open, uOpen) * uOpacity * pulse;
          outColor = vec4(col, clamp(a, 0.0, 1.0));
        }
      `,
    })
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    const mesh = new THREE.Mesh(geo, this.material)
    mesh.frustumCulled = false
    this.scene.add(mesh)
  }

  weight(z: number) {
    return smoothstep(6.25, 5.85, z) * (1 - smoothstep(0.75, 0.35, z))
  }

  update(f: Frame, weight: number) {
    const u = this.material.uniforms
    const minSide = Math.min(f.width, f.height)
    // An 8 m light, seen with a view 10^z metres tall.
    const physical = (8 / Math.pow(10, f.z)) * minSide
    const radius = Math.max(2.6, physical * 0.5)
    // Follow the dot on the Earth until the camera is right above it, then sit at the focus.
    const follow = smoothstep(5.35, 5.75, f.z)
    this.centre.set(
      lerpN(f.focus.x, this.dotOnEarth.x, follow),
      lerpN(f.focus.y, this.dotOnEarth.y, follow),
    )
    const px = (this.centre.x * 0.5 + 0.5) * f.width
    const py = (0.5 - this.centre.y * 0.5) * f.height
    const open = smoothstep(26, 90, radius)

    u.uCentre.value.set(px, py)
    u.uRadius.value = radius
    u.uOpen.value = open
    u.uOpacity.value = weight
    u.uViewport.value.set(f.width, f.height)
    u.uPixelRatio.value = f.pixelRatio
    u.uTime.value = f.reducedMotion ? 0 : f.time

    // The desk shows through the iris as it opens (radius 0 while closed). Once the rim
    // has passed the screen edges the mask is switched off (-1).
    this.iris.set(this.centre.x, this.centre.y, f.z < 0.75 ? -1 : (radius / (f.height / 2)) * open)
  }

  draw(renderer: THREE.WebGLRenderer) {
    renderer.render(this.scene, this.camera)
  }

  dispose() {
    this.material.dispose()
  }
}

const lerpN = (a: number, b: number, t: number) => a + (b - a) * t

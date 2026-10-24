/**
 * hero-webgl — the one moment on the page that earns a WebGL budget.
 *
 * A scroll-driven "growth valley": a rolling ridgeline of points with gold
 * motes rising through it. Scroll pushes the camera down the valley and the
 * terrain amplitude grows with it, so descending the page literally walks the
 * reader into rising ground — the visual argument for compound growth.
 *
 * Constraints this file is written against:
 * - one draw call per layer, `transform`-free, uniform updates only on scroll
 * - `devicePixelRatio` capped at 2, resize is cheap (uniform + attribute only)
 * - a single seeded PRNG so the terrain is identical on every mount and never
 *   reads as hydration-rendered randomness
 * - no shadows, no post-processing, no texture fetches
 */
import * as THREE from 'three';

export type HeroFieldHandle = {
  update: (progress: number, time: number, velocity?: number) => void;
  resize: () => void;
  dispose: () => void;
};

type Palette = {
  deep: [number, number, number];
  mid: [number, number, number];
  crest: [number, number, number];
  mote: [number, number, number];
};

const PALETTE: Palette = {
  deep: [0.055, 0.196, 0.235],
  mid: [0.133, 0.494, 0.494],
  crest: [0.949, 0.812, 0.549],
  mote: [0.98, 0.867, 0.663],
};

/**
 * Pure additive light, with the destination alpha held at its cleared value.
 *
 * `AdditiveBlending` in three adds to alpha as well as colour, so a few
 * thousand overlapping points saturate the alpha channel and the canvas turns
 * into an opaque sheet that hides the artwork underneath — the scene reads as
 * a flat dark panel. Zeroing the alpha source keeps the canvas permanently
 * transparent, so the compositor adds the scene's premultiplied colour
 * straight onto the hero image. This layer can brighten the valley and never
 * dim it.
 */
const ADDITIVE_LIGHT = {
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
} as const;

const RIDGE_COLS = 128;
const RIDGE_ROWS = 44;
const MOTE_COUNT = 520;

/** mulberry32 — tiny, fast, and fully deterministic. */
function seededRandom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * fBm-lite ridgeline. Two sine bands plus a seeded jitter give a horizon that
 * reads as terrain rather than a sine wave, without a noise library.
 */
function ridgeHeight(x: number, y: number, jitter: number): number {
  const broad = Math.sin(x * 0.42 + y * 0.9) * 0.34 + Math.sin(x * 0.17 - y * 0.6) * 0.5;
  const ridged = (1 - Math.abs(Math.sin(x * 0.28 - y * 0.21))) * 0.28;
  return broad * 0.7 + ridged + jitter;
}

const ridgeVertex = /* glsl */ `
  attribute float aCrest;
  attribute float aDepth;
  uniform float uTime;
  uniform float uAmplitude;
  uniform float uScroll;
  uniform float uPixelRatio;
  varying float vCrest;
  varying float vFade;

  void main() {
    vCrest = aCrest;

    vec3 pos = position;
    // Terrain rises as the reader descends: amplitude is scroll-driven.
    float wave = sin(uTime * 0.22 + pos.x * 0.35) * 0.5 + 0.5;
    pos.y *= 1.0 + aCrest * uAmplitude;
    pos.y += wave * 0.09 * (1.0 - aDepth);

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    // Distance fade: the far ridge dissolves into the page background rather
    // than ending on a hard line, and it fades its alpha out with it so the
    // layer can only ever add light, never darken the artwork behind it.
    vFade = smoothstep(-72.0, -6.0, mv.z);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (1.05 + aCrest * 2.1) * uPixelRatio * (34.0 / -mv.z);
  }
`;

const ridgeFragment = /* glsl */ `
  precision mediump float;
  uniform vec3 uDeep;
  uniform vec3 uMid;
  uniform vec3 uCrest;
  uniform float uScroll;
  varying float vCrest;
  varying float vFade;

  void main() {
    vec2 d = gl_PointCoord - vec2(0.5);
    float r = dot(d, d);
    if (r > 0.25) discard;
    float dot_ = smoothstep(0.25, 0.02, r);

    vec3 col = mix(uDeep, uMid, smoothstep(0.0, 0.62, vCrest));
    col = mix(col, uCrest, smoothstep(0.74, 1.0, vCrest));
    // Crests warm up as the page scrolls — the valley catches more light.
    col += uCrest * uScroll * 0.24 * smoothstep(0.6, 1.0, vCrest);

    // Alpha is bounded and weighted hard toward the crests so the wash of dim
    // points stays a glow rather than a veil.
    float lit = smoothstep(0.4, 1.0, vCrest);
    float a = dot_ * vFade * (0.05 + lit * 0.5);
    if (a < 0.004) discard;

    // Premultiplied output: the renderer runs with premultipliedAlpha, so the
    // colour is already scaled by its own contribution.
    gl_FragColor = vec4(col * a, a);
  }
`;

const moteVertex = /* glsl */ `
  attribute float aSeed;
  uniform float uTime;
  uniform float uScroll;
  uniform float uPixelRatio;
  varying float vLife;

  void main() {
    float rise = mod(aSeed + uTime * 0.035 + uScroll * 0.12, 1.0);
    vec3 pos = position;
    pos.y += rise * 9.0 - 1.6;
    pos.x += sin(uTime * 0.4 + aSeed * 26.0) * 0.42;
    pos.z += cos(uTime * 0.33 + aSeed * 19.0) * 0.3;

    vLife = smoothstep(0.0, 0.2, rise) * smoothstep(1.0, 0.68, rise);
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (0.9 + vLife * 2.4) * uPixelRatio * (30.0 / -mv.z);
  }
`;

const moteFragment = /* glsl */ `
  precision mediump float;
  uniform vec3 uMote;
  varying float vLife;

  void main() {
    vec2 d = gl_PointCoord - vec2(0.5);
    float r = dot(d, d);
    if (r > 0.25) discard;
    float core = smoothstep(0.22, 0.0, r);
    float halo = smoothstep(0.25, 0.08, r) * 0.45;
    float a = (core + halo) * vLife * 0.42;
    if (a < 0.004) discard;
    gl_FragColor = vec4(uMote * a, a);
  }
`;

export function createHeroField(
  canvas: HTMLCanvasElement,
  host: HTMLElement,
): HeroFieldHandle | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: false,
      premultipliedAlpha: true,
      powerPreference: 'high-performance',
    });
  } catch {
    return null;
  }

  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 220);
  camera.position.set(0, 3.05, 12.4);
  camera.lookAt(0, 0.4, -6);

  const random = seededRandom(20260909);

  /* ---- ridgeline ---- */
  const ridgeCount = RIDGE_COLS * RIDGE_ROWS;
  const ridgePos = new Float32Array(ridgeCount * 3);
  const ridgeCrest = new Float32Array(ridgeCount);
  const ridgeDepth = new Float32Array(ridgeCount);

  let i = 0;
  for (let row = 0; row < RIDGE_ROWS; row++) {
    const depth = row / (RIDGE_ROWS - 1);
    for (let col = 0; col < RIDGE_COLS; col++) {
      const x = (col / (RIDGE_COLS - 1) - 0.5) * 54;
      const z = -4 - depth * 76;
      const jitter = random() * 0.34 - 0.17;
      const h = ridgeHeight(x * 0.12, depth * 2.4, jitter);
      ridgePos[i * 3] = x;
      ridgePos[i * 3 + 1] = h * (1.5 - depth * 0.75);
      ridgePos[i * 3 + 2] = z;
      ridgeCrest[i] = Math.min(1, Math.max(0, h * 0.5 + 0.42));
      ridgeDepth[i] = depth;
      i++;
    }
  }

  const ridgeGeo = new THREE.BufferGeometry();
  ridgeGeo.setAttribute('position', new THREE.BufferAttribute(ridgePos, 3));
  ridgeGeo.setAttribute('aCrest', new THREE.BufferAttribute(ridgeCrest, 1));
  ridgeGeo.setAttribute('aDepth', new THREE.BufferAttribute(ridgeDepth, 1));

  const ridgeUniforms = {
    uTime: { value: 0 },
    uScroll: { value: 0 },
    uAmplitude: { value: 0.12 },
    uPixelRatio: { value: 1 },
    uDeep: { value: new THREE.Vector3(...PALETTE.deep) },
    uMid: { value: new THREE.Vector3(...PALETTE.mid) },
    uCrest: { value: new THREE.Vector3(...PALETTE.crest) },
  };

  const ridge = new THREE.Points(
    ridgeGeo,
    new THREE.ShaderMaterial({
      vertexShader: ridgeVertex,
      fragmentShader: ridgeFragment,
      uniforms: ridgeUniforms,
      transparent: true,
      depthWrite: false,
      ...ADDITIVE_LIGHT,
    }),
  );
  scene.add(ridge);

  /* ---- rising motes ---- */
  const motePos = new Float32Array(MOTE_COUNT * 3);
  const moteSeed = new Float32Array(MOTE_COUNT);
  for (let m = 0; m < MOTE_COUNT; m++) {
    motePos[m * 3] = (random() - 0.5) * 52;
    motePos[m * 3 + 1] = -1.6 - random() * 2.4;
    motePos[m * 3 + 2] = -6 - random() * 58;
    moteSeed[m] = random();
  }

  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(moteSeed, 1));

  const moteUniforms = {
    uTime: { value: 0 },
    uScroll: { value: 0 },
    uPixelRatio: { value: 1 },
    uMote: { value: new THREE.Vector3(...PALETTE.mote) },
  };

  const motes = new THREE.Points(
    moteGeo,
    new THREE.ShaderMaterial({
      vertexShader: moteVertex,
      fragmentShader: moteFragment,
      uniforms: moteUniforms,
      transparent: true,
      depthWrite: false,
      ...ADDITIVE_LIGHT,
    }),
  );
  scene.add(motes);

  /* ---- sizing ---- */
  let width = 1;
  let height = 1;
  let pixelRatio = 1;

  const resize = () => {
    const rect = host.getBoundingClientRect();
    width = Math.max(1, Math.floor(rect.width));
    height = Math.max(1, Math.floor(rect.height));
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Portrait phones need a wider field of view or the valley crops to a
    // single ridge and reads as an empty screen.
    camera.fov = width / height < 0.85 ? 62 : 46;
    camera.updateProjectionMatrix();

    ridgeUniforms.uPixelRatio.value = pixelRatio;
    moteUniforms.uPixelRatio.value = pixelRatio;
  };

  resize();

  /* ---- pointer parallax ---- */
  let pointerX = 0;
  let pointerY = 0;
  let easedX = 0;
  let easedY = 0;

  const onPointerMove = (event: PointerEvent) => {
    const rect = host.getBoundingClientRect();
    pointerX = ((event.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
    pointerY = ((event.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
  };
  const onPointerLeave = () => {
    pointerX = 0;
    pointerY = 0;
  };

  host.addEventListener('pointermove', onPointerMove, { passive: true });
  host.addEventListener('pointerleave', onPointerLeave, { passive: true });

  let targetScroll = 0;
  let easedScroll = 0;
  let prevTime = 0;
  let ridgeClock = 0;
  let moteClock = 0;
  let easedVelocity = 0;

  const update = (progress: number, time: number, velocity = 0) => {
    // Derive dt from the host's clock (clamped) so resuming after a pause or
    // a throttled tab never jumps the scene forward in one frame.
    const dt = Math.min(Math.max(time - prevTime, 0), 100) * 0.001;
    prevTime = time;

    targetScroll = progress;
    // Critically damped follow so wheel noise never reaches the camera.
    easedScroll += (targetScroll - easedScroll) * 0.09;
    easedX += (pointerX - easedX) * 0.05;
    easedY += (pointerY - easedY) * 0.05;

    // Scroll velocity stretches the scene's own clocks instead of jumping
    // them: a hard scroll makes the valley breathe faster and the motes rise
    // quicker, then everything eases back to normal speed.
    easedVelocity += (velocity - easedVelocity) * 0.07;
    const rush = Math.abs(easedVelocity);
    ridgeClock += dt * (1 + rush * 6);
    moteClock += dt * (1 + rush * 3.5);

    ridgeUniforms.uTime.value = ridgeClock;
    ridgeUniforms.uScroll.value = easedScroll;
    ridgeUniforms.uAmplitude.value = 0.12 + easedScroll * 0.85 + rush * 0.28;
    moteUniforms.uTime.value = moteClock;
    moteUniforms.uScroll.value = easedScroll;

    camera.position.x = easedX * 1.25;
    camera.position.y = 3.05 - easedY * 0.75 + easedScroll * 1.15;
    camera.position.z = 12.4 - easedScroll * 9.5;
    camera.lookAt(easedX * 0.4, 0.4 + easedScroll * 0.7, -6 - easedScroll * 12);
    // Banking: a fast scroll rolls the camera into the direction of travel
    // (lookAt rewrites the orientation each frame, so the roll never sticks).
    camera.rotateZ(-easedVelocity * 0.06);

    renderer.render(scene, camera);
  };

  const dispose = () => {
    host.removeEventListener('pointermove', onPointerMove);
    host.removeEventListener('pointerleave', onPointerLeave);
    ridgeGeo.dispose();
    moteGeo.dispose();
    (ridge.material as THREE.Material).dispose();
    (motes.material as THREE.Material).dispose();
    renderer.dispose();
  };

  return { update, resize, dispose };
}

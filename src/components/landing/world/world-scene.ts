import * as THREE from 'three';

/**
 * THE SURVEY — BlogPilot's landing world.
 *
 * A publisher's growth story rendered as land, on a cartographer's table.
 *
 * The world is a bright drafting surface: a huge sheet of graph paper under a
 * studio light, with the survey model resting on it. The model is one
 * continuous terraced plate — a laser-cut topographic relief — and a single
 * COPPER VEIN threads it. That vein is the signal: search demand → traffic
 * → revenue. It is *plotted* as the reader scrolls, one metre at a time, and
 * its lit head drags a travelling wash of copper across the stone.
 *
 * The camera flies a seven-station path (hero → findings → disciplines →
 * the loop → outcomes → command desk → pricing → launch). Every station is
 * measured from the live document, so the camera arrives at a chapter with
 * that chapter in frame instead of guessing where the copy sits.
 *
 * Correctness contract (the project's hard rules):
 * - Scroll never triggers a React render. Progress and velocity arrive as
 *   plain numbers and are read inside this module's own frame loop.
 * - Nothing is fetched, no shadow map, no post-processing pass, no geometry
 *   is allocated per frame. The renderer is created once and disposed once.
 * - All randomness is a seeded hash. `Math.random` is never called.
 * - Colours are authored in sRGB, converted to linear by `THREE.Color`, lit
 *   in linear, then encoded back to sRGB in the fragment shader. Raw
 *   `ShaderMaterial` does not get three's colour-space chunk for free, so the
 *   conversion is explicit.
 */

/* ══════════════════════════════════════════════════════════════════════════
   palette — broken paper, ink, pine, copper
   ══════════════════════════════════════════════════════════════════════════ */

const VOID = 0xe7e1d4; // the far sheet, below the horizon
const FOG = 0xefeade; // aerial perspective
const SHEET = 0xf4f0e7; // the drafting sheet
const TREAD = 0xbdb29c; // sunlit terrace
const RISER = 0x827a6a; // terrace wall, in shadow
const EDGE = 0x2b2d2a; // the ink of a contour line
const COPPER = 0xb9641f; // money, the vein, revenue
const PINE = 0x2f6b4c; // the living product signal
const GRID = 0x6d7a80; // the faint blue-grey of graph paper

/* ══════════════════════════════════════════════════════════════════════════
   the plate
   ══════════════════════════════════════════════════════════════════════════ */

const TERRAIN_SIZE = 336;
const TERRAIN_SEG = 240;
/** The plate's radius. Beyond it the model simply ends — it is an object. */
const TERRAIN_RADIUS = 164;
/** Terrace height. One unit of the plate equals one contour interval. */
const STEP = 2.7;

/* ══════════════════════════════════════════════════════════════════════════
   deterministic noise — the plate is the same plate on every visit
   ══════════════════════════════════════════════════════════════════════════ */

function hash2(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function valueNoise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function fbm(x: number, y: number, octaves: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = x;
  let fy = y;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(fx, fy);
    norm += amp;
    amp *= 0.5;
    fx *= 2.03;
    fy *= 2.03;
  }
  return sum / norm;
}

/** The height field of the survey plate, in world units. */
function terrainHeight(x: number, z: number): number {
  const s = 1 / 168;
  let h = fbm(x * s, z * s, 5);
  h = Math.pow(h, 1.28);
  const ridge = 1 - Math.abs(fbm(x * s * 2.35 + 31.7, z * s * 2.35 - 12.9, 3) * 2 - 1);
  h += ridge * 0.11;
  h = Math.min(1.18, h);
  // The plate is an object, not a landscape: relief falls to nothing at its
  // rim, so the model reads as a laser-cut survey plate resting on paper.
  const d = Math.min(1, Math.hypot(x, z) / TERRAIN_RADIUS);
  const fall = (1 - d * d) * (1 - d * d);
  h *= fall;
  return h * 44;
}

/* ══════════════════════════════════════════════════════════════════════════
   the vein — where the signal runs
   ══════════════════════════════════════════════════════════════════════════ */

/**
 * The route the survey plots. It starts at the near-left rim — inside the
 * hero's frame, so the copper thread is present from the first paint — then
 * winds across the plate and out to the far side.
 */
const VEIN_XZ: ReadonlyArray<readonly [number, number]> = [
  [-100, 30],
  [-72, 72],
  [-26, 40],
  [-46, 2],
  [4, -26],
  [-18, -60],
  [26, -92],
  [2, -132],
];

function buildVein(): THREE.CatmullRomCurve3 {
  const points = VEIN_XZ.map(([x, z]) => {
    const h = terrainHeight(x, z);
    // Ride the terrace tread, not the raw surface, so the vein sits *on* the
    // relief instead of sinking into it.
    const tread = Math.floor(h / STEP) * STEP + STEP * 0.2;
    return new THREE.Vector3(x, tread + 0.7, z);
  });
  return new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.5);
}

/* ══════════════════════════════════════════════════════════════════════════
   camera stations
   ══════════════════════════════════════════════════════════════════════════ */

type Station = { pos: [number, number, number]; look: [number, number, number] };

/**
 * Eight stations. Each one looks down the vein at the next landmark, so the
 * copper thread is always somewhere in frame — the reader never loses the
 * thread of the story.
 *
 * The arc: the survey opens as the plate seen from just off its rim, drops
 * until the camera is skimming the terraces, then climbs back out of the
 * world for the launch.
 *
 * `look[1]` is a LIFT above the terrain at that point, not an absolute
 * height — the camera always frames the ground, never empty sky.
 */
const STATIONS: Station[] = [
  { pos: [-172, 96, 122], look: [-136, 30, -12] }, // hero — the plate entering from the right
  { pos: [-104, 44, 126], look: [-72, 14, 72] }, // findings — a low sweep over the shelf
  { pos: [-22, 32, 100], look: [-26, 13, 40] }, // disciplines — over the ridge
  { pos: [26, 24, 56], look: [-46, 11, 2] }, // the loop — close over the vein
  { pos: [-32, 28, 2], look: [4, 11, -26] }, // outcomes — the warm shoulder
  { pos: [24, 34, -48], look: [-18, 13, -60] }, // command desk — drifting back
  { pos: [-24, 90, -92], look: [26, 20, -92] }, // pricing — high and wide
  { pos: [6, 182, -170], look: [2, 26, -132] }, // launch — the final ascent
];

/** Per-station atmosphere. Interpolated, so the world changes as you travel. */
const ERAS: { fog: number; sun: number; horizon: number }[] = [
  { fog: 0xf1ece1, sun: 0xfff3dd, horizon: 0xe9e2d4 },
  { fog: 0xefebe0, sun: 0xfff2d8, horizon: 0xe7dfd0 },
  { fog: 0xeeeade, sun: 0xfff0d2, horizon: 0xe5dccc },
  { fog: 0xefe9dc, sun: 0xffedcb, horizon: 0xe3d9c6 },
  { fog: 0xf0e9d9, sun: 0xffeac0, horizon: 0xe6d9c0 },
  { fog: 0xefeade, sun: 0xffedcb, horizon: 0xe4dbc9 },
  { fog: 0xeee9dd, sun: 0xffe9c2, horizon: 0xe2d8c6 },
  { fog: 0xf2ecdd, sun: 0xffe7ba, horizon: 0xe8dcc4 },
];

/* ══════════════════════════════════════════════════════════════════════════
   shader chunks
   ══════════════════════════════════════════════════════════════════════════ */

const GLSL_COMMON = /* glsl */ `
  float h21(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  // Narkowicz's ACES fit — cheap, filmic, keeps the copper from clipping.
  vec3 aces(vec3 x) {
    const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }

  vec3 toSRGB(vec3 c) {
    return mix(
      pow(max(c, vec3(0.0)), vec3(0.41666)) * 1.055 - 0.055,
      c * 12.92,
      step(c, vec3(0.0031308))
    );
  }
`;

/* ══════════════════════════════════════════════════════════════════════════
   the world
   ══════════════════════════════════════════════════════════════════════════ */

export type WorldHandle = {
  update: (
    progress: number,
    time: number,
    velocity: number,
    pointerX: number,
    pointerY: number,
  ) => void;
  setStations: (fractions: number[]) => void;
  resize: () => void;
  dispose: () => void;
};

export function createWorld(
  canvas: HTMLCanvasElement,
  host: HTMLElement,
): WorldHandle | null {
  /* ── renderer ─────────────────────────────────────────────────────────── */

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false,
      depth: true,
    });
  } catch {
    return null;
  }
  if (!renderer.getContext()) return null;

  renderer.setClearColor(VOID, 1);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(46, 1, 0.6, 2400);
  camera.position.set(46, 44, 142);

  const compact = window.matchMedia('(max-width: 820px)').matches;
  const maxDpr = compact ? 1.5 : 2;
  const setSize = () => {
    const w = Math.max(1, host.clientWidth || window.innerWidth);
    const h = Math.max(1, host.clientHeight || window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = compact ? 56 : 46;
    camera.updateProjectionMatrix();
  };
  setSize();

  /* ── sky ──────────────────────────────────────────────────────────────── */

  const skyUniforms = {
    uTop: { value: new THREE.Color(0xfcfaf6) },
    uMid: { value: new THREE.Color(0xf3eee3) },
    uHorizon: { value: new THREE.Color(0xe9e2d4) },
    uVoid: { value: new THREE.Color(VOID) },
    uSun: { value: new THREE.Vector3(0.55, 0.34, 0.76).normalize() },
    uSunColor: { value: new THREE.Color(0xfff3dd) },
    uTime: { value: 0 },
  };

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1600, 40, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: skyUniforms,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop, uMid, uHorizon, uVoid, uSun, uSunColor;
        uniform float uTime;
        varying vec3 vDir;
        ${GLSL_COMMON}
        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);

          vec3 col = mix(uHorizon, uMid, smoothstep(0.47, 0.66, h));
          col = mix(col, uTop, smoothstep(0.62, 0.97, h));
          col = mix(uVoid, col, smoothstep(0.395, 0.505, h));

          // A wide, warm studio light low on the horizon. It never reads as a
          // disc, so there is no lens-flare artefact.
          float sun = pow(max(dot(d, normalize(uSun)), 0.0), 2.6);
          col += uSunColor * sun * 0.30;

          float core = pow(max(dot(d, normalize(uSun)), 0.0), 16.0);
          col += uSunColor * core * 0.35;

          // Paper grain in the sky, so the light is never a flat gradient.
          float band = sin(d.y * 22.0 + uTime * 0.02) * 0.004;
          col += band;

          gl_FragColor = vec4(toSRGB(aces(col)), 1.0);
        }
      `,
    }),
  );
  sky.frustumCulled = false;
  scene.add(sky);

  /* ── the drafting sheet ──────────────────────────────────────────────────
     The world rests on a sheet of graph paper: a vast warm plane with a
     faint blue-grey grid, and the survey plate's soft contact shadow cast
     across it. This is what turns the scene from "a landscape" into "an
     object on a cartographer's table".
     ───────────────────────────────────────────────────────────────────────── */
  const sheetUniforms = {
    uSheet: { value: new THREE.Color(SHEET) },
    uGrid: { value: new THREE.Color(GRID) },
    uShadow: { value: new THREE.Color(0x6b6459) },
    uInk: { value: new THREE.Color(EDGE) },
    uFog: { value: new THREE.Color(FOG) },
    uFogDensity: { value: 0.0011 },
    uRadius: { value: TERRAIN_RADIUS },
    uShadowOffset: { value: new THREE.Vector2(-26, -34) },
  };

  const sheet = new THREE.Mesh(
    new THREE.PlaneGeometry(3200, 3200, 1, 1),
    new THREE.ShaderMaterial({
      uniforms: sheetUniforms,
      vertexShader: /* glsl */ `
        varying vec3 vWorld;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSheet, uGrid, uShadow, uInk, uFog;
        uniform float uFogDensity, uRadius;
        uniform vec2 uShadowOffset;
        varying vec3 vWorld;
        ${GLSL_COMMON}

        // An analytically anti-aliased grid: one line per unit.
        float gridMask(vec2 p, float unit, float weight) {
          vec2 g = p / unit;
          vec2 d = fwidth(g);
          vec2 f = abs(fract(g - 0.5) - 0.5) / max(d, vec2(0.0001));
          float line = 1.0 - min(min(f.x, f.y), 1.0);
          return line * weight;
        }

        void main() {
          vec3 col = uSheet;

          // Graph paper: a fine grid with a heavier rule every fifth line.
          float minor = gridMask(vWorld.xz, 12.0, 0.30);
          float major = gridMask(vWorld.xz, 60.0, 0.72);
          col = mix(col, uGrid, clamp(minor * 0.5 + major * 0.62, 0.0, 1.0));

          // The plate's contact shadow, thrown away from the studio light.
          vec2 sp = vWorld.xz - uShadowOffset;
          float sd = length(sp);
          float shadow = 1.0 - smoothstep(uRadius * 0.9, uRadius * 1.6, sd);
          col = mix(col, uShadow, shadow * 0.3);

          // A second, tighter core so the shadow has a direction.
          float core = 1.0 - smoothstep(uRadius * 0.7, uRadius * 1.05, sd);
          col = mix(col, uShadow, core * 0.22);

          // Paper tooth.
          col *= 0.985 + 0.03 * h21(floor(vWorld.xz * 0.35));

          float depth = length(vWorld - cameraPosition);
          float fog = 1.0 - exp(-uFogDensity * uFogDensity * depth * depth);
          col = mix(col, uFog, clamp(fog, 0.0, 1.0));

          gl_FragColor = vec4(toSRGB(aces(col)), 1.0);
        }
      `,
    }),
  );
  sheet.rotation.x = -Math.PI / 2;
  sheet.position.y = -17;
  sheet.frustumCulled = false;
  scene.add(sheet);

  /* ── the plate ────────────────────────────────────────────────────────── */

  const terrainGeo = new THREE.PlaneGeometry(
    TERRAIN_SIZE,
    TERRAIN_SIZE,
    TERRAIN_SEG,
    TERRAIN_SEG,
  );
  terrainGeo.rotateX(-Math.PI / 2);
  {
    const pos = terrainGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, terrainHeight(x, z));
    }
    pos.needsUpdate = true;
    terrainGeo.computeVertexNormals();
    terrainGeo.computeBoundingSphere();
  }

  /* The vein's proximity map: painted once on a 2D canvas and read by the
     terrain shader as a soft field of copper under the rock. */
  const veinMap = (() => {
    const size = 512;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');

    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.NoColorSpace;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    texture.needsUpdate = true;

    // A canvas without a 2D context is a (very old) failure mode. The shader
    // samples this map unconditionally, so it must always exist — an empty
    // black map simply means "no vein light", which is the correct fallback.
    if (!ctx) return texture;

    const vein = buildVein();
    const pts = vein.getSpacedPoints(180);
    ctx.clearRect(0, 0, size, size);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const toPx = (p: THREE.Vector3) => ({
      x: (0.5 + p.x / TERRAIN_SIZE) * size,
      y: (0.5 + p.z / TERRAIN_SIZE) * size,
    });

    // The proximity field itself: a soft blurred stroke.
    ctx.strokeStyle = 'rgb(255,0,0)';
    ctx.shadowColor = 'rgb(255,0,0)';
    ctx.shadowBlur = size * 0.013;
    ctx.lineWidth = size * 0.0035;
    ctx.beginPath();
    pts.forEach((p, i) => {
      const q = toPx(p);
      if (i === 0) ctx.moveTo(q.x, q.y);
      else ctx.lineTo(q.x, q.y);
    });
    ctx.stroke();

    texture.needsUpdate = true;
    return texture;
  })();

  const terrainUniforms = {
    uTread: { value: new THREE.Color(TREAD) },
    uRiser: { value: new THREE.Color(RISER) },
    uEdge: { value: new THREE.Color(EDGE) },
    uCopper: { value: new THREE.Color(COPPER) },
    uPine: { value: new THREE.Color(PINE) },
    uSun: { value: new THREE.Vector3(0.55, 0.4, 0.72).normalize() },
    uFog: { value: new THREE.Color(FOG) },
    uFogDensity: { value: 0.0011 },
    uStep: { value: STEP },
    uGlow: { value: 0 },
    uHead: { value: new THREE.Vector3(0, 0, 0) },
    uVeinMap: { value: veinMap },
    uRadius: { value: TERRAIN_RADIUS },
    uExposure: { value: 1.0 },
  };

  const terrain = new THREE.Mesh(
    terrainGeo,
    new THREE.ShaderMaterial({
      uniforms: terrainUniforms,
      vertexShader: /* glsl */ `
        varying vec3 vWorld;
        varying vec3 vNrm;
        varying float vH;
        varying vec2 vUv2;
        void main() {
          vUv2 = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          vNrm = normalize(mat3(modelMatrix) * normal);
          vH = position.y;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTread, uRiser, uEdge, uCopper, uPine, uSun, uFog;
        uniform float uFogDensity, uStep, uGlow, uExposure, uRadius;
        uniform vec3 uHead;
        uniform sampler2D uVeinMap;
        varying vec3 vWorld;
        varying vec3 vNrm;
        varying float vH;
        varying vec2 vUv2;
        ${GLSL_COMMON}

        void main() {
          // The plate is an object: everything past its rim does not exist.
          if (length(vWorld.xz) > uRadius) discard;

          float h = vH;

          /* ── terrace the plate ──────────────────────────────────────────
             The height is quantised into contour intervals. The first slice
             of every interval is a near-vertical riser; the rest is the
             tread. One contour in five is an index contour and gets a
             heavier line, exactly like a printed survey sheet.        */
          float s = h / uStep;
          float f = fract(s);
          float idx = floor(s);
          float aa = max(fwidth(s), 0.0009) * 1.15;

          const float riserFrac = 0.055;
          float riser = 1.0 - smoothstep(riserFrac - aa, riserFrac + aa, f);

          float isIndex = step(4.5, mod(idx, 5.0));
          float edgeW = aa * mix(0.95, 1.7, isIndex);
          float edge = 1.0 - smoothstep(0.0, edgeW, abs(f - riserFrac));

          /* ── light ───────────────────────────────────────────────────── */
          vec3 n = normalize(vNrm);
          float ndl = dot(n, normalize(uSun));
          float lambert = clamp(ndl, 0.0, 1.0);
          float wrap = clamp((ndl + 0.6) / 1.6, 0.0, 1.0);
          float light = mix(lambert, wrap, 0.62);

          /* ── surface ────────────────────────────────────────────────── */
          vec3 tread = uTread * (0.66 + 0.52 * light);
          vec3 riserCol = uRiser * (0.72 + 0.42 * light);
          vec3 col = mix(tread, riserCol, riser);

          /* ── the ink of the contour lines ───────────────────────────── */
          col = mix(col, uEdge, edge * (0.62 + 0.3 * isIndex));

          /* ── the vein's copper wash under the rock ──────────────────── */
          float prox = clamp(texture2D(uVeinMap, vUv2).r, 0.0, 1.0);
          float d2 = dot(vWorld.xz - uHead.xz, vWorld.xz - uHead.xz);
          float headHot = exp(-d2 * 0.0026) * uGlow;

          float copper = prox * uGlow * 0.5 + headHot * 0.8;
          col = mix(col, uCopper, clamp(copper, 0.0, 1.0) * 0.55);

          /* ── a cool bounce from the opposite side ───────────────────── */
          float rim = pow(1.0 - clamp(n.y, 0.0, 1.0), 3.0);
          col = mix(col, uPine, rim * 0.1);

          /* ── aerial perspective ─────────────────────────────────────── */
          float depth = length(vWorld - cameraPosition);
          float fog = 1.0 - exp(-uFogDensity * uFogDensity * depth * depth);
          col = mix(col, uFog, clamp(fog, 0.0, 1.0));

          /* ── a fine tooth, kept at a constant screen size ───────────── */
          float gscale = max(0.22, depth * 0.02);
          float grain = h21(floor(vWorld.xz * gscale));
          col *= 0.975 + 0.05 * grain;

          col = aces(col * uExposure);
          gl_FragColor = vec4(toSRGB(col), 1.0);
        }
      `,
    }),
  );
  terrain.frustumCulled = false;
  scene.add(terrain);

  /* ── the cut edge ────────────────────────────────────────────────────────
     A laser-cut survey plate has a visible side: the stack of layers that
     were cut to make it. The rim is a wall at the plate's radius, banded at
     the same interval as the terraces, so the model reads as a physical
     object on a table rather than a landscape in the distance. */
  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(
      TERRAIN_RADIUS,
      TERRAIN_RADIUS * 0.99,
      11,
      128,
      1,
      true,
    ),
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        uRim: { value: new THREE.Color(0xd6cdb9) },
        uEdge: { value: new THREE.Color(EDGE) },
        uCopper: { value: new THREE.Color(COPPER) },
        uSun: { value: new THREE.Vector3(0.55, 0.4, 0.72).normalize() },
        uFog: { value: new THREE.Color(FOG) },
        uFogDensity: { value: 0.0011 },
        uStep: { value: STEP },
        uGlow: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorld;
        varying vec3 vNrm;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          vNrm = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uRim, uEdge, uCopper, uSun, uFog;
        uniform float uFogDensity, uStep, uGlow;
        varying vec3 vWorld;
        varying vec3 vNrm;
        ${GLSL_COMMON}
        void main() {
          vec3 n = normalize(vNrm);
          float light = clamp(dot(n, normalize(uSun)) * 0.5 + 0.5, 0.0, 1.0);

          // The stack of cut layers.
          float band = abs(fract(vWorld.y / uStep) - 0.5) * 2.0;
          float line = smoothstep(0.8, 1.0, band);

          vec3 col = uRim * (0.62 + 0.52 * light);
          col = mix(col, uEdge, line * 0.18);
          col = mix(col, uCopper, uGlow * 0.06 * (1.0 - smoothstep(-8.0, 2.0, vWorld.y)));

          float depth = length(vWorld - cameraPosition);
          float fog = 1.0 - exp(-uFogDensity * uFogDensity * depth * depth);
          col = mix(col, uFog, clamp(fog, 0.0, 1.0));

          gl_FragColor = vec4(toSRGB(aces(col)), 1.0);
        }
      `,
    }),
  );
  rim.position.y = -5.5;
  rim.frustumCulled = false;
  scene.add(rim);
  const rimMaterial = rim.material as THREE.ShaderMaterial;

  /* ── the vein ─────────────────────────────────────────────────────────── */

  const veinCurve = buildVein();
  const veinUniforms = {
    uDraw: { value: 0.1 },
    uCopper: { value: new THREE.Color(COPPER) },
    uHot: { value: new THREE.Color(0xffc98a) },
    uTime: { value: 0 },
  };

  const veinFragment = /* glsl */ `
    uniform float uDraw;
    uniform vec3 uCopper, uHot;
    uniform float uTime;
    varying vec2 vUv2;
    ${GLSL_COMMON}
    void main() {
      float p = vUv2.x;
      float drawn = smoothstep(uDraw + 0.004, uDraw - 0.012, p);
      if (drawn < 0.01) discard;

      // The lit head: a travelling bead of light where the vein is being
      // surveyed right now.
      float head = exp(-pow((p - uDraw) * 120.0, 2.0));

      // Fine striations along the vein, like a hand-cut channel.
      float stria = 0.5 + 0.5 * sin(p * 420.0 + uTime * 0.6);

      vec3 col = uCopper * (0.9 + 0.3 * stria);
      col = mix(col, uHot, head * 0.8);

      float alpha = drawn * (0.88 + 0.12 * stria);
      gl_FragColor = vec4(toSRGB(col), alpha);
    }
  `;

  const veinVertex = /* glsl */ `
    varying vec2 vUv2;
    void main() {
      vUv2 = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;

  const veinCore = new THREE.Mesh(
    new THREE.TubeGeometry(veinCurve, 520, 0.5, 8, false),
    new THREE.ShaderMaterial({
      uniforms: veinUniforms,
      vertexShader: veinVertex,
      fragmentShader: veinFragment,
      transparent: true,
      depthWrite: false,
    }),
  );
  veinCore.renderOrder = 2;
  scene.add(veinCore);

  const veinHalo = new THREE.Mesh(
    new THREE.TubeGeometry(veinCurve, 520, 1.5, 8, false),
    new THREE.ShaderMaterial({
      uniforms: veinUniforms,
      vertexShader: veinVertex,
      fragmentShader: /* glsl */ `
        uniform float uDraw;
        uniform vec3 uCopper, uHot;
        varying vec2 vUv2;
        ${GLSL_COMMON}
        void main() {
          float p = vUv2.x;
          float drawn = smoothstep(uDraw + 0.004, uDraw - 0.02, p);
          if (drawn < 0.01) discard;
          float head = exp(-pow((p - uDraw) * 46.0, 2.0));
          float fall = 1.0 - abs(vUv2.y - 0.5) * 2.0;
          float a = drawn * pow(fall, 2.0) * (0.10 + 0.42 * head);
          gl_FragColor = vec4(toSRGB(uCopper * 1.1 + uHot * head * 0.8), a);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  veinHalo.renderOrder = 1;
  scene.add(veinHalo);

  /* ── dust ───────────────────────────────────────────────────────────────
     On a bright table the motes read as paper dust in a shaft of light, not
     as sparks. They are drawn with normal blending and a low alpha so they
     sit in the air rather than glow.
     ───────────────────────────────────────────────────────────────────────── */
  const MOTE_COUNT = 220;
  {
    const positions = new Float32Array(MOTE_COUNT * 3);
    const seeds = new Float32Array(MOTE_COUNT);
    const sizes = new Float32Array(MOTE_COUNT);
    for (let i = 0; i < MOTE_COUNT; i++) {
      const t = (i / MOTE_COUNT) * 0.92 + (hash2(i, 7) - 0.5) * 0.03;
      const p = veinCurve.getPointAt(Math.min(0.999, Math.max(0, t)));
      const spread = 3 + hash2(i, 19) * 14;
      const ang = hash2(i, 31) * Math.PI * 2;
      positions[i * 3] = p.x + Math.cos(ang) * spread;
      positions[i * 3 + 1] = p.y;
      positions[i * 3 + 2] = p.z + Math.sin(ang) * spread;
      seeds[i] = hash2(i, 53);
      sizes[i] = 1.3 + hash2(i, 71) * 2.8;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uDust: { value: new THREE.Color(0x6f675a) },
        uCopper: { value: new THREE.Color(COPPER) },
        uPixelRatio: { value: renderer.getPixelRatio() },
      },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        attribute float aSize;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vLife;
        varying float vMix;
        void main() {
          float life = fract(aSeed + uTime * 0.03 * (0.45 + aSeed));
          vec3 p = position;
          p.y += life * 24.0;
          p.x += sin(uTime * 0.32 + aSeed * 43.0) * 2.6;
          p.z += cos(uTime * 0.27 + aSeed * 37.0) * 2.6;
          vLife = sin(life * 3.14159);
          vMix = aSeed;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = aSize * uPixelRatio * (130.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uDust, uCopper;
        varying float vLife;
        varying float vMix;
        ${GLSL_COMMON}
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          float r = length(d);
          if (r > 0.5) discard;
          float a = smoothstep(0.5, 0.05, r) * vLife * 0.16;
          vec3 col = mix(uDust, uCopper, smoothstep(0.9, 1.0, vMix) * 0.8);
          gl_FragColor = vec4(toSRGB(col), a);
        }
      `,
      transparent: true,
      depthWrite: false,
    });

    const motes = new THREE.Points(geo, mat);
    motes.frustumCulled = false;
    motes.renderOrder = 3;
    scene.add(motes);
  }

  /* ── camera path ──────────────────────────────────────────────────────── */

  const stationLook = STATIONS.map((s) => {
    const base = new THREE.Vector3(
      s.look[0],
      terrainHeight(s.look[0], s.look[2]) + s.look[1],
      s.look[2],
    );
    if (compact) {
      // A portrait cone is narrow. Aim at the plate itself rather than past
      // its rim, or the whole model sits outside the frame.
      base.x *= 0.28;
      base.z *= 0.28;
    }
    return base;
  });

  const stationPos = STATIONS.map((s, i) => {
    const p = new THREE.Vector3(s.pos[0], s.pos[1], s.pos[2]);
    if (compact) {
      // Pull back along the same axis so the wider subject still fits.
      const off = p.clone().sub(stationLook[i]);
      p.set(
        stationLook[i].x + off.x * 1.3,
        stationLook[i].y + off.y * 1.12,
        stationLook[i].z + off.z * 1.3,
      );
    }
    p.y = Math.max(p.y, terrainHeight(p.x, p.z) + 13);
    return p;
  });

  const posCurve = new THREE.CatmullRomCurve3(stationPos, false, 'centripetal', 0.5);
  const lookCurve = new THREE.CatmullRomCurve3(stationLook, false, 'centripetal', 0.5);

  /* Measured scroll fractions of the chapter markers, injected by the host. */
  let fractions: number[] = [];
  const setStations = (next: number[]) => {
    if (next.length < 2) return;
    let last = 0;
    const clamped = next.map((f) => {
      last = Math.max(last, Math.min(1, f));
      return last;
    });
    fractions = clamped;
  };

  /**
   * Scroll progress → path parameter. The camera lands on a station exactly
   * when that chapter is centred in the viewport.
   */
  const progressToT = (p: number): number => {
    const n = fractions.length;
    if (!n) return p;
    if (p <= fractions[0]) return 0;
    if (p >= fractions[n - 1]) return 1;
    for (let i = 0; i < n - 1; i++) {
      if (p <= fractions[i + 1]) {
        const span = fractions[i + 1] - fractions[i];
        const local = span > 0.0001 ? (p - fractions[i]) / span : 0;
        const eased = local * local * (3 - 2 * local);
        return (i + eased) / (n - 1);
      }
    }
    return 1;
  };

  /* ── per-frame state ──────────────────────────────────────────────────── */

  const camPos = new THREE.Vector3().copy(stationPos[0]);
  const camLook = new THREE.Vector3().copy(stationLook[0]);
  const tmpPos = new THREE.Vector3();
  const tmpLook = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const forward = new THREE.Vector3();

  let pointerX = 0;
  let pointerY = 0;
  let smoothPX = 0;
  let smoothPY = 0;
  let fov = camera.fov;
  let roll = 0;

  const fogColor = new THREE.Color(FOG);
  const eraFog = new THREE.Color();
  const eraSun = new THREE.Color();
  const eraHorizon = new THREE.Color();
  const eraTmp = new THREE.Color();

  const update = (
    progress: number,
    time: number,
    velocity: number,
    px: number,
    py: number,
  ) => {
    pointerX = px;
    pointerY = py;

    const t = progressToT(Math.min(1, Math.max(0, progress)));

    posCurve.getPoint(t, tmpPos);
    lookCurve.getPoint(t, tmpLook);

    /* Pointer parallax, damped. Small enough to feel like the world is
       breathing rather than a camera on a stick. */
    smoothPX += (pointerX - smoothPX) * 0.045;
    smoothPY += (pointerY - smoothPY) * 0.045;

    forward.subVectors(tmpLook, tmpPos).normalize();
    right.crossVectors(forward, camera.up).normalize();
    up.crossVectors(right, forward).normalize();

    tmpPos.addScaledVector(right, smoothPX * 3.4);
    tmpPos.addScaledVector(up, smoothPY * 2.1);

    /* A slow breath so a still page is never dead. */
    const breath = Math.sin(time * 0.00016) * 0.6;
    tmpPos.y += breath;

    camPos.lerp(tmpPos, 0.12);
    camLook.lerp(tmpLook, 0.12);

    camera.position.copy(camPos);
    camera.lookAt(camLook);

    /* Scroll velocity opens the lens a touch and leans the horizon. */
    const v = Math.min(1, Math.abs(velocity));
    const targetFov = camera.fov + v * 3.4;
    fov += (targetFov - fov) * 0.08;
    camera.fov = fov;
    camera.updateProjectionMatrix();

    roll += (-velocity * 0.02 - roll) * 0.08;
    camera.rotateZ(roll);

    /* ── era ──────────────────────────────────────────────────────────── */
    const n = ERAS.length;
    const scaled = t * (n - 1);
    const i0 = Math.min(n - 1, Math.floor(scaled));
    const i1 = Math.min(n - 1, i0 + 1);
    const f = scaled - i0;

    eraFog.set(ERAS[i0].fog).lerp(eraTmp.set(ERAS[i1].fog), f);
    eraSun.set(ERAS[i0].sun).lerp(eraTmp.set(ERAS[i1].sun), f);
    eraHorizon.set(ERAS[i0].horizon).lerp(eraTmp.set(ERAS[i1].horizon), f);

    fogColor.copy(eraFog);
    terrainUniforms.uFog.value.copy(fogColor);
    rimMaterial.uniforms.uFog.value.copy(fogColor);
    sheetUniforms.uFog.value.copy(fogColor);
    terrainUniforms.uSun.value.set(0.55, 0.4, 0.72).normalize();
    skyUniforms.uSunColor.value.copy(eraSun);
    skyUniforms.uHorizon.value.copy(eraHorizon);
    skyUniforms.uTime.value = time * 0.001;

    /* ── the vein is plotted ─────────────────────────────────────────── */
    const draw = 0.1 + t * 0.9;
    veinUniforms.uDraw.value = draw;
    veinUniforms.uTime.value = time * 0.001;
    terrainUniforms.uGlow.value = 0.25 + t * 0.9;
    terrainUniforms.uExposure.value = 1.0 + t * 0.1;
    rimMaterial.uniforms.uGlow.value = terrainUniforms.uGlow.value;

    /* The lit head sits on the vein at the drawn fraction. */
    const headPoint = veinCurve.getPointAt(Math.min(0.999, Math.max(0, draw)));
    terrainUniforms.uHead.value.copy(headPoint);

    renderer.render(scene, camera);
  };

  const resize = () => {
    setSize();
    const px = renderer.getPixelRatio();
    scene.traverse((obj) => {
      const mat = (obj as THREE.Mesh).material as THREE.ShaderMaterial | undefined;
      if (mat && mat.uniforms && mat.uniforms.uPixelRatio) {
        mat.uniforms.uPixelRatio.value = px;
      }
    });
  };

  const dispose = () => {
    scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    });
    veinMap?.dispose();
    renderer.dispose();
  };

  return { update, setStations, resize, dispose };
}

/**
 * BREATHE demo (owner 2026-12-15, with concept art and a visual brief): a low-poly planet in space with
 * mountains, rivers, lakes, coasts and climates (ice, cold, temperate, dry, tropic), bare at first. Sunlight
 * falls as a funnel of sparks onto the place under the cursor; there it really lights the ground (a spot
 * light), the soil turns green and trees, bushes, ferns, grass, reeds and flowers grow (World.ts rules,
 * Models.ts shapes). Opened by ?stage=breathe or the lab's BREATHE jump.
 *
 * The lit place is steered by the shared handling model (it follows the mouse on screen like every stage's
 * body); the camera hovers high over the surface looking down, and turns towards the light when it strays
 * from the middle, so holding the cursor off-centre travels round the planet. No HUD (CLAUDE.md), no sound,
 * no ending yet.
 *
 * Performance: the planet is cut into cells (World.GRID); a cell's plants and stones are made the first time
 * the camera comes near it (a few cells a frame), then kept. Each frame only cells facing the camera and in
 * view are walked; near plants get the detailed mesh, farther ones a lighter one, small ones fade out, all
 * drawn by instancing (one instanced mesh per model and detail level).
 */
import * as THREE from 'three';
import { HandlingModel } from '../../core/handling/HandlingModel.js';
import { MouseInput } from '../../core/input/MouseInput.js';
import { buildModels, lifeMaterial, VARIANTS, type Model } from './Models.js';
import { waterfallGeometry, waterfallMaterial, waterSurface } from './Water.js';
import { addCloudShade, cloudField, CloudPass, CLOUDS, packFronts, Wind, type CloudField } from './Clouds.js';
import { atmosphereShell, type AtmosphereState } from './Atmosphere.js';
import { chunked, cullChunks, type Chunk } from './Chunks.js';
import { COVER, ECO, gridPos, growthAt, layerOf, LifeField, SHADE_HEAD_START, SHADE_LOVING, sproutOf, TREE, WAVE } from './Ecology.js';
import { Post } from './Post.js';
import { DEV, DEV_ON, devPanel } from './Dev.js';
import { Grass, type GrassGround } from './Grass.js';
import { Wildlife } from './Wildlife.js';
import { MONOLITH, Monoliths } from './Monolith.js';
import { Menu } from '../../ui/Menu.js';
import { SettingsStore, isKey } from '../../ui/Settings.js';
import { Fullscreen, isDesktop } from '../../ui/Fullscreen.js';
import { gameVersion } from '../origin/RunStore.js';
import { GroundDetail, type DetailSource, type PatchUniforms } from './Detail.js';
import { DAY, daylight, daylightAt, moonDir, sunDir, Weather, type Daylight, type WeatherHere } from './Sky.js';
import { BIOMES, cellCentre, cellOf, fallCourse, GRID, groundAt, hash3, scatterCell, smooth, snowLine, surfaceOf, WIND_AXIS, WORLD, Noise, type Biome, type Surface, type Weights } from './World.js';

const R = WORLD.radius;
/**
 * The camera (owner's world plan, phase 1): low over the land, set back behind the divine light and looking across
 * the surface, so the planet's curve and horizon sit in the upper part of the screen and the lit place in the lower
 * third. Its height over the surface, how far it sits back, and how far past the light it looks (all times the zoom).
 */
// (Terrain roadmap v2 phase 7, proposal: a little lower and looking further ahead, about 23 degrees down instead
// of 29, so slopes fill the foreground and ridges stand against the horizon. Was 2.2, 3.0, 1.0.)
const ALT = 1.9;
const BACK = 3.0;
const AHEAD = 1.4;
/**
 * Low flight (terrain v3 phase 4, owner 2026-12-16: fly through the valleys, mountains huge on screen; proposal):
 * zoomed in, the camera hugs the ground at `alt` over it, `back` behind the view's middle, rising only to keep the
 * ground under and around it and the line to the lit place clear (`clear`); zoomed out it eases to the old high view.
 */
const LOW = { alt: 0.75, back: 2.4, clear: 0.3 };
/** Scroll zoom between limits (never close enough to inspect single plants). */
const ZOOM = { min: 1.175, max: 1.9, step: 0.12 };
/**
 * Orbit (owner 2026-12-16): once life is restored, zoom goes on past `ZOOM.max` up to `ORBIT.max`, rising to see
 * the whole planet; holding the left button and dragging turns it. (Owner 2026-12-16: no ending animation for now.)
 * `lift` is how high the camera rises at full orbit; `turn` radians per pixel dragged.
 */
const ORBIT = { max: 6, lift: 52, turn: 0.004 };
/** The cloud layer's base over sea level (rain and snow start there). */
const CLOUD_H = CLOUDS.base;
/**
 * The divine light (the player's light, not the sun): where it shines from, in the camera's frame. It is fixed to the
 * view (high, ahead and a little left), so its rays always fall the same way whatever the time of day.
 */
const DIVINE = { up: 1.0, ahead: 0.3, left: 0.35 };
/** Ground vertices recoloured from the life field per frame (all of them every few frames). */
const GROUND_CHUNK = 25000;
/** Turning towards the lit place: rate per second, the still zone round the middle (radians), top speed. */
const FOLLOW = 1.4;
const STILL = 0.02;
const MAX_TURN = 0.5;
/** Sparks of the cursor's light alive at once, at most. */
const SPARKS = 1500;

/** The farthest the light is steered from the middle of the view (world units): the low camera sees far, and a pointer near the horizon must not fling it there. */
const REACH = 3.5;
/** BREATHE's handling (owner: drag like ORIGIN, precise short moves, not heavy). Defaults: 1060, 18000, 90, 0, 32, 0.6. */
const STEER = { maxSpeed: 580, acceleration: 5000, arriveRadius: 180, drag: 0.65, turnRate: 12, precision: 0.75 };
/** Handling units per world unit (at zoom 1, per 1000 px of screen): higher = the light moves shorter distances. */
const STEER_SCALE = 140;
/** The planet's mesh detail (icosahedron subdivisions); tries per square unit when scattering life. */
// (World radius 26 with the fine patch near the view (Detail.ts): edges about 0.11 here, a third of that up close.)
const DETAIL = 300;
const PER_AREA = 160;
/** Cells made per frame as the camera travels (each a fraction of a millisecond). */
const CELL_BUDGET = 10;
/** Plants nearer than this (world units from the camera, which hovers about 9-10 from the lit place) get full detail. */
const MID_DIST = 10.5;
/** Rain and snow drops kept falling round the view. */
/** Ground colder than this gets snow instead of rain. */
const SNOW_COLD = 0.2;
/** Mist banks kept round the view, and how far out they spread (world units, in the view's frame). */
const MIST = 48;
/** Each land's air colour (polish plan E): warm haze in dry country, green in jungle, cool in the north. */
const AIR: Partial<Record<Biome, readonly [number, number, number]>> = {
  desert: [1.08, 0.98, 0.88], savanna: [1.07, 1.0, 0.86], mediterranean: [1.04, 1.02, 0.94], rainforest: [0.91, 1.04, 0.94], wetland: [0.94, 0.99, 0.96], alpine: [0.93, 0.98, 1.07],
};
const MIST_REACH = 7;
const RAIN = 1400;
const SNOW = 800;

/**
 * Terrain diagnostics (terrain roadmap v2, sections 7 and 9; a developer view, proposal): `?view=grey` neutral grey,
 * `height` elevation bands, `slope`, `plain` (the real colours). Hides plants and clouds, stops the clock, and puts the demo on
 * `window.breathe` so the camera can be moved from the console. Off unless the URL asks.
 */
const VIEW = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('view');
/** `?grown`: lab jump "BREATHE grown" starts with every habitable place fully alive. */
const GROWN = typeof location !== 'undefined' && new URLSearchParams(location.search).has('grown');
/** A diagnostic colour for land (h >= 0, slope 0..1). */
function diagnostic(view: string, h: number, slope: number): THREE.Color {
  if (view === 'slope') return new THREE.Color().setHSL(0.33 - 0.33 * slope, 0.7, 0.5);
  // Bands every 0.25 up, alternating light and dark, hue from green (low) to white (high).
  if (view === 'height') return new THREE.Color().setHSL(0.33 - Math.min(0.33, h * 0.11), 0.55 - Math.min(0.5, h * 0.15), 0.35 + Math.min(0.5, h * 0.17) + (Math.floor(h * 4) % 2) * 0.07);
  return new THREE.Color(0.3, 0.3, 0.29);
}

const col = (hex: number): THREE.Color => new THREE.Color(hex);
const PALETTE = {
  deep: col(0x123444),
  shallow: col(0x3b706c),
  sand: col(0xdcc8a0),
  dirt: [col(0xb08c78), col(0x9d7d6c), col(0xbfa184)],
  grass: [col(0x77a243), col(0x5a8c3a), col(0x8cb356)],
  rock: [col(0x8b827b), col(0x9b928a), col(0x7a736e)],
  snow: col(0xeef3f7),
};
/** How each climate shifts the ground: bare towards one colour, alive towards another (and how far). */
const CLIMATE: Record<Biome, { bare: THREE.Color; b: number; alive: THREE.Color; a: number }> = {
  ice: { bare: col(0xe6edf3), b: 0.9, alive: col(0xe6edf3), a: 0.9 },
  alpine: { bare: col(0x8f8a86), b: 0.55, alive: col(0x68786a), a: 0.7 },
  temperate: { bare: col(0x8c6a50), b: 0.35, alive: col(0x5f9a3a), a: 0.45 },
  rainforest: { bare: col(0x4e3424), b: 0.75, alive: col(0x1c6a30), a: 0.85 },
  savanna: { bare: col(0xb0643a), b: 0.8, alive: col(0xd8ae38), a: 0.85 },
  desert: { bare: col(0xd9804a), b: 0.92, alive: col(0xd68f55), a: 0.95 },
  wetland: { bare: col(0x3f382c), b: 0.75, alive: col(0x55723f), a: 0.75 },
  mediterranean: { bare: col(0xd9c8a2), b: 0.75, alive: col(0x989f68), a: 0.85 },
  coral: { bare: col(0xe8d6ac), b: 0.85, alive: col(0x7fb35a), a: 0.4 },
};
/** Grass tint per land, as factors on its own colour. */
const SAVANNA_GRASS = [1.3, 1.05, 0.7] as const, BOREAL_GRASS = [0.6, 0.78, 0.85] as const, JUNGLE_GRASS = [0.6, 0.9, 0.7] as const, ALPINE_GRASS = [0.85, 0.88, 0.95] as const;

/**
 * What covers a stone's top where it lies (polish plan B3; linear colours): snow in the cold, ash on volcanoes,
 * pale lime in karst, sand in dry country, moss where wet, grey-green lichen elsewhere. Also tints its body a little.
 */
function stoneCover(g: ReturnType<typeof groundAt>): [number, number, number] {
  if (g.biome === 'ice' || g.temp < 0.14) return [0.9, 0.93, 0.98];
  if (g.volcanic > 0.4) return [0.07, 0.065, 0.06];
  if (g.karst > 0.4) return [0.72, 0.7, 0.62];
  if (g.w.desert + g.w.savanna > 0.5) return [0.72, 0.42, 0.2];
  if (g.moist > 0.55 || g.cloud > 0.3 || g.w.wetland > 0.4) return [0.2, 0.36, 0.1];
  return [0.36, 0.42, 0.25];
}

/** A growing plant's tint: dry and yellowed when new, its own colour when grown. */
const DRY = new THREE.Color(1.15, 0.92, 0.45);

interface Bucket {
  mesh: THREE.InstancedMesh;
  cap: number;
  count: number;
}

/** One cell's plants and stones, made once. */
interface Cell {
  n: number;
  pos: Float32Array;
  dir: Float32Array;
  basis: Float32Array;
  /** Life at which each appears, how much more it needs to be grown, and its place on the life field. */
  thr: Float32Array;
  /** Each one's layer (ground cover, shrub, tree; -1 for stones) and whether it likes shade. */
  layer: Int8Array;
  shade: Uint8Array;
  wid: Float32Array;
  grid: Float32Array;
  model: Uint16Array;
  hue: Float32Array;
}

export class BreatheDemo {
  private readonly root = document.createElement('div');
  private readonly canvas = document.createElement('canvas');
  private readonly renderer: THREE.WebGLRenderer;
  private readonly post: Post;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
  private readonly input: MouseInput;
  private readonly handling: HandlingModel;
  private readonly time = { value: 0 };
  /** Birds, herds and fish (world plan phase 11). */
  private readonly wild: Wildlife;
  /** Cloud shadows drifting over everything the sun lights (Atmos.ts); uCloud follows the weather at the light. */
  /** The clouds' density field: drawn by the cloud pass, and the same field shades the land (Clouds.ts). */
  private readonly shade: CloudField = cloudField(R, this.time);
  private readonly wind = new Wind();
  private cloudPass!: CloudPass;
  private frame = 0;
  private last = 0;

  // The camera rig: the direction it hovers over, "up the screen" along the surface, and the ground under it.
  private readonly camDir = new THREE.Vector3(0, 1, 0);
  private readonly camUp = new THREE.Vector3(0, 0, -1);
  /** The camera's smoothed height over the sea (low flight). */
  private camH = 2;
  private lookH = 0;
  /** Where the light falls (unit direction and point), and the direction towards the sun. */
  private readonly spotDir = new THREE.Vector3(0, 1, 0);
  private readonly spot = new THREE.Vector3(0, R, 0);
  /** Unit vector from the lit place towards the divine light's source (see DIVINE). */
  private readonly divine = new THREE.Vector3(0, 1, 0);

  // The ground: per vertex its direction, life, and colours when bare and when alive.
  private readonly ground: THREE.Object3D;
  /** The ground's colour buffer (shared by all its chunks) and every ground and water chunk, for horizon culling. */
  private readonly groundColour: THREE.BufferAttribute;
  /** Rock, sand and snow weights per ground corner (snow also from weather) and the snow there from the start. */
  private readonly gSurf: THREE.BufferAttribute;
  private readonly snowBase: Float32Array;
  private readonly chunks: Chunk[] = [];
  /** The fine ground near the view (Detail.ts) and the uniforms hiding the coarse ground under it. */
  private detail!: GroundDetail;
  private hide: PatchUniforms = { uPatchC: { value: new THREE.Vector3(0, 1, 0) }, uPatchCos: { value: 2 } };
  private readonly gDir: Float32Array;
  private readonly gGrid: Float32Array;
  private groundNext = 0;
  /** Climate effects where the light is (heat shimmer, cold frost, mist), eased toward `climWant`, checked every `climAt` s. */
  private readonly clim = { heat: 0, cold: 0, mist: 0 };
  private readonly airWant = new THREE.Vector3(1, 1, 1);
  private readonly climWant = { heat: 0, cold: 0, mist: 0 };
  private climAt = 0;
  /** Low mist banks drifting over wet and cold country round the view, and each one's place in the view's frame. */
  private readonly mist: THREE.Points;
  private readonly mistOff = Float32Array.from({ length: MIST * 2 }, () => (Math.random() * 2 - 1) * MIST_REACH);
  /** The planet's life (Ecology.ts), how much the sunlight is held (0..1), the zoom. */
  private readonly field: LifeField;
  private zoom = 1.3;
  private zoomTo = 1.3;
  /** 0 in the normal view, rising to 1 at full orbit (from the zoom past ZOOM.max). */
  private orbit = 0;
  /** The pointer last frame, for dragging the planet round in orbit. */
  private dragX = 0;
  private dragY = 0;
  private readonly ui: LifeUi;
  /** Frames a second, top right (owner request). */
  private readonly fps = document.createElement('div');
  private fpsFrames = 0;
  private fpsSince = performance.now();
  private readonly bare: Float32Array;
  private readonly alive: Float32Array;
  private readonly lives: Uint8Array;

  // Life: made cell by cell.
  private readonly models: Model[];
  private readonly modelOf = new Map<string, number>();
  private readonly cells: (Cell | null)[] = new Array(GRID.rows * GRID.cols).fill(null);
  private readonly cellDir: THREE.Vector3[] = [];
  private readonly near: (Bucket | null)[] = [];
  private readonly far: (Bucket | null)[] = [];
  /** Contact shadows (polish plan D2): a soft dark disc under each tree and shrub near the view, and each model's footprint radius (0: none). */
  private blobs!: Bucket;
  private readonly foot: number[] = [];
  /** Dense grass round the lit place (polish plan F). */
  private readonly grass: Grass;
  private readonly mid: (Bucket | null)[] = [];
  private budget = 0;

  private readonly sunLight = new THREE.DirectionalLight(0xfff0d8, 2.2);
  private readonly hemi = new THREE.HemisphereLight(0xc4dcff, 0x6a5440, 1.35);
  /** The sunlight on the cursor's place: real light, warm, with a soft edge. */
  private readonly pool = new THREE.SpotLight(0xffe0b0, 1.2, 0, 0.2, 1, 0);
  /** The light: sparks falling in a narrow funnel into the ground (owner 2026-12-16). Each keeps the place it was born. */
  private readonly motes: THREE.Points;
  /** Per spark: where it lands (world), two tangents' offset from there, its age and how long it falls. */
  private readonly moteFoot = new Float32Array(SPARKS * 3);
  private readonly moteOff = new Float32Array(SPARKS * 3);
  private readonly moteAge = new Float32Array(SPARKS).fill(99);
  private readonly moteDur = new Float32Array(SPARKS).fill(1);
  private moteSpawn = 0;
  private prevT = 0;
  // The sky: the day's clock, the weather, the sun's and moon's discs, rain, snow and lightning.
  private readonly weather = new Weather(5);
  private light: Daylight = daylight(DAY.start);
  /** The sun and moon in the world (Sky.sunDir: one clock for the light, sky, atmosphere and stars), and where the sun started. */
  private readonly sun = new THREE.Vector3(1, 0, 0);
  private readonly moon = new THREE.Vector3(-1, 0, 0);
  private sunA0: number | null = null;
  private sunDisc!: THREE.Sprite;
  private moonDisc!: THREE.Sprite;
  private here: WeatherHere = { cloud: 0, rain: 0, storm: 0, fog: 0 };
  private readonly dayDir = new THREE.Vector3();
  private readonly starMat: THREE.PointsMaterial;
  /** The atmosphere's sun, daylight and golden hour (Atmosphere.ts). */
  private readonly air: AtmosphereState = { uSun: { value: new THREE.Vector3(0, 1, 0) }, uDay: { value: 1 }, uGold: { value: 0 } };
  private readonly seaSky = new THREE.Color(0xaccbe8);
  /** The water's brightness by the day's light (shared by the rivers and waterfalls), and the rivers' own material. */
  private readonly waterLight = { value: 1 };
  private fallMat!: THREE.ShaderMaterial;
  private readonly rain: THREE.LineSegments;
  private readonly snow: THREE.Points;
  private readonly drops: Float32Array;
  private readonly flakes: Float32Array;
  private readonly bolt: THREE.Line;
  private flash = 0;
  private fallLeft = 0;
  private waterAt = 0;
  /** Snow lying on the ground per vertex (looks only: it never harms life), and how cold each vertex is. */
  private readonly gSnow: Float32Array;
  private readonly gTemp: Float32Array;
  /** Each cell's rain now (from the last weather check), for snow settling on the ground. */
  private readonly cellRain = new Float32Array(GRID.rows * GRID.cols);
  private readonly chunkSeen: number[] = [];
  private readonly frustum = new THREE.Frustum();

  constructor() {
    this.root.style.cssText = 'position:fixed;inset:0;z-index:9000;background:#070b18;cursor:none';
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
    this.root.appendChild(this.canvas);
    this.ui = new LifeUi(this.root);
    this.monoliths = new Monoliths(this.scene, glowTexture());
    this.fps.style.cssText = 'position:absolute;right:18px;top:16px;font:12px system-ui,"Segoe UI",sans-serif;font-variant-numeric:tabular-nums;color:#f4f1e6;text-shadow:0 1px 3px rgba(0,0,0,0.6);opacity:0.8;pointer-events:none';
    this.root.append(this.fps);
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.post = new Post(this.renderer);
    this.cloudPass = new CloudPass(this.shade, this.moon);
    if (!VIEW) this.post.overlay = (r, cam, main) => this.cloudPass.draw(r, cam as THREE.PerspectiveCamera, main.depthTexture!, main);
    else (window as unknown as { breathe: unknown }).breathe = this;
    this.input = new MouseInput(this.canvas);
    // Keep the mouse in the window (owner: it slipped onto the second monitor): captured on a click, as in the game.
    this.input.lockPointer = true;
    // The shared handling, with some of ORIGIN's drag back: halfway between the default and 0.151.1's too-heavy set,
    // and precise for small moves (precision kept high).
    this.handling = new HandlingModel(0, 0, STEER);

    this.scene.background = new THREE.Color(0x070b18);
    this.scene.fog = new THREE.Fog(0xaccbe8, 16, 38);
    layeredHaze();
    const stars = this.stars();
    this.starMat = stars.material as THREE.PointsMaterial;
    this.scene.add(this.hemi, stars);
    this.sunLight.castShadow = true;
    const sc = this.sunLight.shadow;
    sc.mapSize.set(2048, 2048);
    sc.camera.left = sc.camera.bottom = -15;
    sc.camera.right = sc.camera.top = 15;
    sc.camera.near = 1;
    sc.camera.far = 90;
    sc.bias = -0.0005;
    sc.normalBias = 0.03;
    this.scene.add(this.sunLight, this.sunLight.target, this.pool, this.pool.target);

    // The planet, the sea and the air.
    const g = this.buildGround();
    this.ground = g.mesh;
    this.groundColour = g.colour;
    this.gSurf = g.surf;
    this.snowBase = g.snowBase;
    this.gDir = g.dirs;
    this.gGrid = g.grid;
    this.gTemp = g.temp;
    this.gSnow = new Float32Array(g.temp.length);
    this.field = new LifeField(g.weight, g.moist, g.fert);
    // ?grown (lab only): the planet starts fully alive, Life Progress 100%.
    if (GROWN) this.field.fill(1);
    this.bare = g.bare;
    this.grass = new Grass(g.grassGround, this.time, this.shade, (a) => (this.lives[a] ? smooth(0, 0.35, this.field.sample(this.gGrid[a * 2]!, this.gGrid[a * 2 + 1]!, COVER)) : 0));
    this.scene.add(this.grass.mesh);
    this.alive = g.alive;
    this.lives = g.lives;
    this.scene.add(this.ground);
    this.scene.add(atmosphereShell(R, this.air));

    // Life: the models now, each cell's plants when the camera first comes near.
    this.models = buildModels();
    this.models.forEach((m, i) => this.modelOf.set(`${m.kind}:${m.variant}`, i));
    for (let c = 0; c < this.cells.length; c++) this.cellDir.push(new THREE.Vector3(...cellCentre(c)));
    const mat = lifeMaterial(this.time, this.shade);
    const reefMat = lifeMaterial(this.time, this.shade, 0.22);
    this.fallMat = waterfallMaterial(this.time, this.waterLight);
    for (const m of this.models) {
      const use = m.kind === 'coral' ? reefMat : mat;
      this.near.push(this.makeBucket(m.near, use, m.shadow));
      this.far.push(m.far ? this.makeBucket(m.far, use, false) : null);
      this.mid.push(m.mid ? this.makeBucket(m.mid, use, m.shadow) : null);
      m.near.computeBoundingBox();
      const bb = m.near.boundingBox!;
      this.foot.push(BLOB_KINDS.has(m.kind) ? Math.max(0.05, Math.min(bb.max.x - bb.min.x, bb.max.z - bb.min.z) * 0.5) : 0);
    }
    this.blobs = this.makeBucket(blobGeometry(), blobMaterial(), false);
    this.blobs.mesh.renderOrder = 1;

    // Start over open temperate country near woods: the gentlest such place first, then any (the old test).
    let found = false;
    // (Last, without the woods: some worlds have no wooded temperate country that low.)
    for (const [tol, woods] of [[0.3, 0.55], [Infinity, 0.55], [Infinity, 0]] as const) for (let i = 0; i < 4000 && !found; i++) {
      const z = 1 - (2 * (i + 0.5)) / 4000, a = i * 2.399963, r = Math.sqrt(1 - z * z);
      const gr = groundAt(Math.cos(a) * r, z, Math.sin(a) * r);
      if (gr.w.temperate < 0.7 || gr.h < 0.15 || gr.h > 0.6 || gr.forest < woods) continue;
      const sd = new THREE.Vector3(Math.cos(a) * r, z, Math.sin(a) * r);
      // Gentle country all round (no peaks or sea within view), so the first view is calm.
      let calm = true;
      for (let k = 0; k < 8 && calm; k++) {
        const e = 0.1, ang = (k / 8) * Math.PI * 2;
        const n = sd.clone().add(new THREE.Vector3(Math.cos(ang) * e, Math.sin(ang) * e, Math.cos(ang * 2) * e)).normalize();
        const hh = groundAt(n.x, n.y, n.z).h;
        // (Gentle all round, not just above sea: with taller relief the old test could start the view against a scarp.)
        calm = hh > 0.05 && hh < 0.8 && Math.abs(hh - gr.h) < tol;
      }
      if (!calm) continue;
      const q = new THREE.Quaternion().setFromUnitVectors(this.camDir, sd);
      this.camDir.copy(sd);
      this.camUp.applyQuaternion(q).addScaledVector(sd, -this.camUp.dot(sd)).normalize();
      this.spotDir.copy(sd);
      found = true;
    }


    const soft = glowTexture();
    this.sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: 0xfff2e0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.9, fog: false }));
    this.sunDisc.scale.setScalar(26);
    this.moonDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: 0xdfe6ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, fog: false }));
    this.moonDisc.scale.setScalar(12);
    this.scene.add(this.sunDisc, this.moonDisc);
    const mg = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(SPARKS * 3), 3));
    mg.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(SPARKS * 3), 3));
    this.motes = new THREE.Points(mg, new THREE.PointsMaterial({ map: soft, size: 0.032, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.motes.frustumCulled = false;
    this.scene.add(this.motes);

    // Rain streaks and snowflakes falling round the view (each drop: x, y, z, ground radius, shown).
    this.drops = new Float32Array(RAIN * 5);
    this.flakes = new Float32Array(SNOW * 5);
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RAIN * 6), 3).setUsage(THREE.DynamicDrawUsage));
    rg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(RAIN * 6), 3).setUsage(THREE.DynamicDrawUsage));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SNOW * 3), 3).setUsage(THREE.DynamicDrawUsage));
    sg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(SNOW * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.snow = new THREE.Points(sg, new THREE.PointsMaterial({ map: soft, size: 0.09, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.rain.frustumCulled = this.snow.frustumCulled = false;
    // A lightning bolt (shown for a moment with each flash).
    const bg = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(10 * 3), 3));
    this.bolt = new THREE.Line(bg, new THREE.LineBasicMaterial({ color: 0xe8f0ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.bolt.frustumCulled = false;
    this.bolt.visible = false;
    this.scene.add(this.rain, this.snow, this.bolt);
    const mg2 = new THREE.BufferGeometry();
    mg2.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MIST * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.mist = new THREE.Points(mg2, new THREE.PointsMaterial({ map: glowTexture(), size: 3.4, color: 0xeef2f4, transparent: true, opacity: 0, depthWrite: false }));
    this.mist.frustumCulled = false;
    this.scene.add(this.mist);
    this.wild = new Wildlife(this.scene, R, this.time);

    // Make the first view's cells now, so the planet opens complete.
    this.placeCamera(0);
    this.budget = Infinity;
    this.drawLife();
  }

  open(): void {
    document.body.appendChild(this.root);
    window.addEventListener('resize', this.resize);
    this.pauseMenu();
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    this.resize();
    if (DEV_ON) devPanel(this.root, this.devPause);
    this.last = performance.now();
    const loop = (now: number): void => {
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      this.step(dt);
      const p = this.spot.clone().project(this.camera);
      this.post.render(this.scene, this.camera, p.y * 0.5 + 0.5);
      this.drawMenu(dt);
      this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }

  close(): void {
    cancelAnimationFrame(this.frame);
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('wheel', this.onWheel);
    this.post.dispose();
    this.cloudPass.dispose();
    this.renderer.dispose();
    this.root.remove();
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    // Esc (or the pause key) opens the menu; again, it steps back out of settings and then resumes.
    if ((e.key !== 'Escape' && !isKey(e, this.settings.values.pauseKey)) || e.repeat) return;
    if (!this.paused) this.setPaused(true);
    else if (performance.now() - this.openedAt > 350 && !this.menu.back()) this.setPaused(false);
  };

  /** Scroll zooms between limits; once life is restored, out to the whole planet and back. */
  private readonly onWheel = (e: WheelEvent): void => {
    const far = ORBIT.max; // (Owner 2026-12-16: the whole planet at any time, not only once restored.)
    if (this.paused) return;
    // By how far the wheel turned (a notch is about 100), so touchpads' small steps zoom smoothly too.
    const turn = Math.max(-300, Math.min(300, e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY));
    this.zoomTo = Math.max(ZOOM.min, Math.min(far, this.zoomTo * Math.exp(turn * ZOOM.step * 0.01)));
  };

  private readonly resize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.post.setSize(w, h);
    this.cloudPass.setSize(Math.round(w * this.renderer.getPixelRatio()), Math.round(h * this.renderer.getPixelRatio()));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.handling.scale = Math.min(w, h) / 1000;
  };

  /** Dev panel pause (lab only): everything stands still (camera too); the picture still redraws as sliders move. */
  private readonly devPause = { value: false };
  private readonly monoliths: Monoliths;
  /** The game's own pause menu (as in ORIGIN), on a flat canvas over the planet, and whether it has the game stopped. */
  private menu!: Menu;
  private readonly menuCanvas = document.createElement('canvas');
  private readonly settings = new SettingsStore();
  private paused = false;
  /** When the menu last opened or closed, and when the mouse was last captured (one Esc must not count twice). */
  private openedAt = -1e9;
  private lockedAt = 0;
  /** The picture under the menu, taken just after the next frame is drawn. */
  private wantShot = false;

  private pauseMenu(): void {
    const fullscreen = new Fullscreen(this.settings);
    this.menuCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:none;z-index:5';
    this.root.appendChild(this.menuCanvas);
    this.menu = new Menu({
      input: this.input,
      settings: this.settings,
      version: gameVersion,
      popup: () => true,
      items: [
        { label: 'Resume', pick: () => this.setPaused(false) },
        { label: 'Settings', screen: 'settings', pick: () => this.menu.openSettings() },
        { label: 'Restart', pick: () => {
          // The same planet, bare again.
          const url = new URL(window.location.href);
          url.searchParams.set('seed', String(WORLD.seed));
          window.location.href = url.href;
        } },
        { label: 'Main menu', pick: () => (window.location.href = window.location.pathname) },
        { label: 'Quit', when: isDesktop, pick: () => fullscreen.quit() },
      ],
    });
    // While the mouse is captured the browser eats Esc and only releases it: open the menu then too (as the game does).
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement) this.lockedAt = performance.now();
      else if (!this.paused && performance.now() - this.lockedAt > 600) this.setPaused(true);
    });
    this.settings.watch((v) => {
      this.input.sensitivity = v.mouseSpeed;
      this.renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1) * v.resolution);
      this.resize();
    });
  }

  private setPaused(on: boolean): void {
    this.paused = on;
    this.openedAt = performance.now();
    if (on) {
      this.wantShot = true;
      if (document.pointerLockElement) document.exitPointerLock();
    } else {
      this.menu.hide();
      this.menuCanvas.style.display = 'none';
      this.input.capture();
    }
  }

  /** After the planet is drawn: take its picture as the menu opens, then draw the menu over it. */
  private drawMenu(dt: number): void {
    if (this.wantShot) {
      this.wantShot = false;
      const shot = document.createElement('canvas');
      shot.width = this.canvas.width;
      shot.height = this.canvas.height;
      shot.getContext('2d')!.drawImage(this.canvas, 0, 0);
      this.menuCanvas.style.display = 'block';
      this.menu.show(shot);
    }
    if (!this.menu.open) return;
    const w = window.innerWidth, h = window.innerHeight, pr = Math.min(1.5, window.devicePixelRatio || 1);
    if (this.menuCanvas.width !== Math.round(w * pr) || this.menuCanvas.height !== Math.round(h * pr)) {
      this.menuCanvas.width = Math.round(w * pr);
      this.menuCanvas.height = Math.round(h * pr);
    }
    const ctx = this.menuCanvas.getContext('2d')!;
    ctx.setTransform(pr, 0, 0, pr, 0, 0);
    this.menu.render(ctx, w, h, dt);
  }

  private step(dt: number): void {
    if (this.devPause.value || this.paused) dt = 0;
    if (!VIEW) this.time.value += dt;
    this.zoom += (this.zoomTo - this.zoom) * Math.min(1, dt * 4);
    this.orbit = smooth(ZOOM.max, ORBIT.max, this.zoom);
    // Shadows are not seen from orbit; skipping them halves the plants' cost there.
    this.sunLight.castShadow = this.orbit < 0.3;
    this.placeCamera(dt);
    const orbiting = this.zoom > ZOOM.max + 0.02;
    if (orbiting) this.dragOrbit();
    else {
      // Near a monolith the light locks on to it, and stays until the pointer is moved well away.
      const held = !this.paused && (this.input.buttons & 1) !== 0;
      if (!this.monoliths.locked) this.steerSpot(dt);
      const stone = this.monoliths.aim(this.spotDir, this.input.x, this.input.y, held);
      if (stone) {
        this.spotDir.copy(stone.dir);
        this.spot.copy(stone.foot);
      }
      this.followSpot(dt);
    }
    this.dragX = this.input.x;
    this.dragY = this.input.y;
    this.placeCamera(0);
    cullChunks(this.chunks, this.camera.position, R);
    this.detail.update(this.camDir, this.orbit < 0.05);
    this.stepSky(dt);
    this.wild.update(this.time.value, this.light.day, this.field, this.camera.position);
    this.placeSun();
    // (Owner 2026-12-16: the light always shines at what holding the left button used to give; no button action.)
    this.field.step(dt, [this.spotDir.x, this.spotDir.y, this.spotDir.z], ECO.boost);
    const q = this.field.waves[this.field.waves.length - 1];
    GROUND_U.uRipK.value = q && this.orbit === 0 ? Math.min(1, q.age * 3) * Math.max(0, 1 - (q.age * WAVE.speed) / WAVE.reach) : 0;
    if (q) GROUND_U.uRip.value.set(q.at[0], q.at[1], q.at[2], q.age * WAVE.speed);
    this.monoliths.update(dt, this.time.value, !orbiting && !this.paused && (this.input.buttons & 1) !== 0, (dir, radius, age) => {
      this.field.bloom([dir.x, dir.y, dir.z], radius, MONOLITH.reach);
      // Its bright ring runs out with the growth.
      GROUND_U.uRipK.value = 1.6 * (1 - age);
      GROUND_U.uRip.value.set(dir.x, dir.y, dir.z, radius);
    });
    this.stepGround();
    this.ui.show(this.field.progress());
    this.fpsFrames++;
    const now = performance.now();
    if (now - this.fpsSince > 500) {
      this.fps.textContent = `${Math.round((this.fpsFrames * 1000) / (now - this.fpsSince))} FPS · world ${WORLD.seed}`;
      this.fpsFrames = 0;
      this.fpsSince = now;
    }
    this.budget = CELL_BUDGET;
    this.grass.update(dt, this.spot, !VIEW && this.orbit < 0.2);
    this.drawLife();
    // The clouds: the wind turns the field, the fronts shape it, the real sun lights it and casts its shadows.
    this.wind.update(dt, this.weather.fronts, this.here.storm, this.shade);
    packFronts(this.shade, this.weather.fronts);
    this.shade.uCSun.value.copy(this.sun);
    this.cloudPass.haze.copy((this.scene.fog as THREE.Fog).color);
    this.cloudPass.gloom += (Math.max(this.here.rain * 0.35, this.here.storm * 0.5) - this.cloudPass.gloom) * Math.min(1, dt * 0.5);
    this.stepFall(dt);
    this.stepClimate(dt);
  }

  // --- Camera and sunlight ---------------------------------------------------------------------------

  /** The camera low over camDir, set back along camUp, looking across the land a little past the light (damped, lifted over high ground). */
  private placeCamera(dt: number): void {
    const c = this.camera;
    const z = Math.min(this.zoom, ZOOM.max);
    // Orbit rises away from the ground, turning to face the planet's middle.
    const o = this.orbit;
    const up = o;
    // Level in low flight, turning to the view's forward from orbit: seen from straight above, camDir lies along the
    // view and cannot be "up" (the planet wobbled).
    c.up.copy(this.camDir).lerp(this.camUp, smooth(0, 0.6, o)).normalize();
    // A deeper near plane from far out, so land and sea do not flicker through each other.
    const near = 0.1 + o * 6;
    if (c.near !== near) {
      c.near = near;
      c.updateProjectionMatrix();
    }
    // Low when zoomed in, the old high view when zoomed out.
    const t = smooth(ZOOM.min, ZOOM.max, z);
    const alt = LOW.alt + (ALT * ZOOM.max - LOW.alt) * t;
    const back = LOW.back + (BACK * ZOOM.max - LOW.back) * t;
    const side = this.camDir.clone().cross(this.camUp);
    const gh = (s: number, w = 0): number => {
      const p = this.camDir.clone().multiplyScalar(R).addScaledVector(this.camUp, s).addScaledVector(side, w).normalize();
      return Math.max(0, groundAt(p.x, p.y, p.z).h);
    };
    // (Smoothed: the ground under the view's middle jumps at every cliff, which shook the view.)
    this.lookH += (gh(0) - this.lookH) * Math.min(1, dt * 2.5);
    const lookH = this.lookH;
    // Ground under and round the camera (so a peak beside it never cuts the view), then the line to the lit place.
    let under = 0;
    for (const [s, w] of [[-back, 0], [-back, 0.45], [-back, -0.45], [-back - 0.4, 0], [-back + 0.5, 0]] as const) under = Math.max(under, gh(s, w));
    let want = under + alt;
    for (const f of [0.25, 0.45, 0.65]) want = Math.max(want, Math.min(under + alt + 3, (gh(-back * (1 - f)) + LOW.clear - lookH * f) / (1 - f)));
    // Rise quickly (never into a hill), sink slowly (no bobbing over every bump); never below the ground itself.
    this.camH += (want - this.camH) * Math.min(1, dt * (want > this.camH ? 3 : 0.8));
    // (Only a hard floor right over the ground: eased, so a cliff edge passing under is a quick rise, not a jump.)
    if (this.camH < under + 0.25) this.camH += (under + 0.25 - this.camH) * Math.min(1, dt * 12);
    c.position.copy(this.camDir).multiplyScalar(R + this.camH * (1 - o) + alt * o + o * o * ORBIT.lift).addScaledVector(this.camUp, -back * (1 - up));
    const look = this.camDir.clone().multiplyScalar(R + lookH * (1 - o) + 0.25).addScaledVector(this.camUp, AHEAD * z * (1 - o));
    c.lookAt(look.multiplyScalar(1 - smooth(0, 1, up * 1.5)));
    // Haze grows with distance, so near and far views keep the same depth (none from space).
    const dist = c.position.distanceTo(this.spot);
    const fog = this.scene.fog as THREE.Fog;
    // Fog banks and heavy weather draw the haze in close.
    const thick = Math.max(this.here.fog, this.here.rain * 0.15, this.clim.mist * 0.3);
    // (Low flight: never closer than the old high view's haze, so the low camera still sees far.)
    fog.near = Math.max(7.8, dist * 1.7) * (1 - 0.8 * thick);
    fog.far = Math.max(18, dist * 3.9) * (1 - 0.55 * thick);
    const sh = this.sunLight.shadow.camera;
    const ext = 15 * Math.max(1, z);
    if (sh.right !== ext) {
      sh.left = sh.bottom = -ext;
      sh.right = sh.top = ext;
      sh.updateProjectionMatrix();
    }
    c.updateMatrixWorld();
  }

  /**
   * The lit place is a body like ORIGIN's: it has the same flowing handling, and it moves over a FLAT planet (the sea-level
   * sphere, mountains ignored), so hills never catch it. Each frame the handling works in a flat frame centred on the
   * camera (1 unit of the planet's surface is about 100 screen units at zoom 1); the pointer's target is where its ray
   * meets the sea-level sphere. The body's place then becomes the lit place, and the camera follows it.
   */
  private steerSpot(dt: number): void {
    const k = (STEER_SCALE * this.handling.scale) / this.zoom;
    const right = new THREE.Vector3().crossVectors(this.camUp, this.camDir).normalize();
    const local = (v: THREE.Vector3): [number, number] => {
      const t = v.clone().addScaledVector(this.camDir, -v.dot(this.camDir));
      const l = t.length();
      if (l < 1e-9) return [0, 0];
      const arc = Math.acos(Math.max(-1, Math.min(1, v.dot(this.camDir)))) * R * k;
      return [(t.dot(right) / l) * arc, -(t.dot(this.camUp) / l) * arc];
    };
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((this.input.x / window.innerWidth) * 2 - 1, 1 - (this.input.y / window.innerHeight) * 2), this.camera);
    const o = ray.ray.origin, d = ray.ray.direction;
    const b = o.dot(d), disc = b * b - (o.lengthSq() - R * R);
    // Off the planet (pointing at the sky): the horizon in that heading, so steering ahead keeps going ahead.
    // (It was the point of the ray nearest the planet, which is close by: the light stalled near the top.)
    let hit: THREE.Vector3;
    if (disc > 0 && -b - Math.sqrt(disc) > 0) hit = o.clone().addScaledVector(d, -b - Math.sqrt(disc));
    else {
      const up = o.clone().normalize();
      const tan = d.clone().addScaledVector(up, -d.dot(up));
      const c = Math.min(1, R / o.length());
      hit = tan.lengthSq() < 1e-12 ? up : up.multiplyScalar(c).addScaledVector(tan.normalize(), Math.sqrt(1 - c * c));
    }
    const target = local(hit.normalize());
    const far = Math.hypot(target[0], target[1]), lim = REACH * k;
    if (far > lim) {
      target[0] *= lim / far;
      target[1] *= lim / far;
    }
    const s = this.handling.state;
    [s.x, s.y] = local(this.spotDir);
    this.handling.update(dt, target[0], target[1]);
    const arc = Math.hypot(s.x, s.y) / k / R;
    if (arc > 1e-9) {
      const t = right.clone().multiplyScalar(s.x).addScaledVector(this.camUp, -s.y).normalize();
      this.spotDir.copy(this.camDir).multiplyScalar(Math.cos(arc)).addScaledVector(t, Math.sin(arc)).normalize();
    } else this.spotDir.copy(this.camDir);
    const h = Math.max(0, groundAt(this.spotDir.x, this.spotDir.y, this.spotDir.z).h);
    this.spot.copy(this.spotDir).multiplyScalar(R + h);
  }

  /** In orbit, holding the left button and dragging turns the planet under the pointer (grab and turn). */
  private dragOrbit(): void {
    const dx = this.input.x - this.dragX, dy = this.input.y - this.dragY;
    if ((this.input.buttons & 1) !== 0 && (dx !== 0 || dy !== 0)) {
      const right = new THREE.Vector3().crossVectors(this.camUp, this.camDir).normalize();
      const k = ORBIT.turn * (0.4 + 0.6 * this.orbit);
      // Turning about camUp moves camDir toward `right`; about `right`, toward -camUp. Dragging right or down
      // pulls the planet that way, so the view moves the other way.
      const q = new THREE.Quaternion().setFromAxisAngle(this.camUp, -dx * k).multiply(new THREE.Quaternion().setFromAxisAngle(right, -dy * k));
      this.camDir.applyQuaternion(q).normalize();
      this.camUp.applyQuaternion(q);
      this.camUp.addScaledVector(this.camDir, -this.camUp.dot(this.camDir)).normalize();
    }
    this.spotDir.copy(this.camDir);
    const h = Math.max(0, groundAt(this.spotDir.x, this.spotDir.y, this.spotDir.z).h);
    this.spot.copy(this.spotDir).multiplyScalar(R + h);
  }

  /** Turn the camera (and its up) towards the lit place when it is away from the middle. */
  private followSpot(dt: number): void {
    const target = this.spotDir.clone().addScaledVector(this.camUp, -0.02).normalize();
    const ang = this.camDir.angleTo(target);
    if (ang <= STILL) return;
    const turn = Math.min(ang - STILL, Math.min(MAX_TURN, (ang - STILL) * FOLLOW) * dt);
    const axis = new THREE.Vector3().crossVectors(this.camDir, target).normalize();
    const q = new THREE.Quaternion().setFromAxisAngle(axis, turn);
    this.camDir.applyQuaternion(q).normalize();
    this.camUp.applyQuaternion(q);
    this.camUp.addScaledVector(this.camDir, -this.camUp.dot(this.camDir)).normalize();
  }

  /**
   * The sun and moon are where the world clock puts them (stepSky); the light, sky and atmosphere take their
   * colours from the sun's height over the place in view. (The divine light is separate: see DIVINE.)
   */
  private placeSun(): void {
    const L = this.light;
    const right = new THREE.Vector3().crossVectors(this.camUp, this.camDir).normalize();
    // The divine light: its own direction in the view's frame, nothing to do with the sun or the hour.
    this.divine.copy(this.camDir).multiplyScalar(DIVINE.up).addScaledVector(this.camUp, DIVINE.ahead).addScaledVector(right, -DIVINE.left).normalize();
    // Daylight from the sun when it is up, from the moon (behind, high) at night, blended through twilight.
    // (Kept a little above the ground, so the light never comes up through the land at a low sun.)
    const up = (v: THREE.Vector3): THREE.Vector3 => v.clone().addScaledVector(this.camDir, Math.max(0, 0.12 - v.dot(this.camDir))).normalize();
    this.dayDir.copy(up(this.moon)).lerp(up(this.sun), L.day).normalize();
    const overcast = this.here.cloud;
    this.sunLight.color.setRGB(...L.sun).lerp(new THREE.Color(0.55, 0.65, 0.95), 1 - L.day);
    this.sunLight.intensity = L.sunI * (1 - 0.3 * overcast) + this.flash * 1.2;
    this.hemi.color.setRGB(...L.sky);
    this.hemi.groundColor.setRGB(...L.ground);
    this.hemi.intensity = L.hemiI * (1 - 0.3 * overcast) + this.flash * 1.2;
    const haze = new THREE.Color(...L.haze).lerp(new THREE.Color(0.62, 0.66, 0.72).multiplyScalar(0.35 + 0.65 * L.day), Math.max(this.here.fog, overcast * 0.25));
    (this.scene.fog as THREE.Fog).color.copy(haze);
    this.seaSky.copy(haze);
    this.waterLight.value = 0.3 + 0.7 * L.day;
    this.air.uSun.value.copy(this.sun);
    // Sun and moon discs, far off in their real directions (seen only above the horizon: the land hides them).
    this.sunDisc.position.copy(this.camera.position).addScaledVector(this.sun, 300);
    // The disc reddens and fades as the sun sinks below the place in view (the camera, higher, may still see it).
    this.sunDisc.material.color.setRGB(...L.sun).lerp(new THREE.Color(1, 0.45, 0.25), 1 - L.day);
    this.sunDisc.material.opacity = 0.9 * smooth(-0.2, 0.05, L.elev);
    this.moonDisc.position.copy(this.camera.position).addScaledVector(this.moon, 300);
    this.moonDisc.material.opacity = 0.9 * (1 - L.day);
    this.air.uDay.value = L.day;
    this.air.uGold.value = L.gold;
    this.starMat.opacity = 0.85 * L.stars;
    // Daylight, its shadows centred on what the camera sees.
    const focus = this.camDir.clone().multiplyScalar(R).addScaledVector(this.camUp, AHEAD + 2);
    this.sunLight.position.copy(focus).addScaledVector(this.dayDir, 45);
    this.sunLight.target.position.copy(focus);
    this.sunLight.target.updateMatrixWorld();

    // The lit place: a soft-edged warm light from the sun's side, as wide as where things grow.
    const from = this.spot;
    this.pool.position.copy(from).addScaledVector(this.divine, 14);
    this.pool.angle = Math.atan((WORLD.light * 1.6) / 14);
    // (The gathered light that holding the button gave is now the normal look.)
    const k = 1;
    // A little dimmer at night, never gone.
    const fade = 0.75 + 0.25 * L.day;
    // No bright pool of light on the ground: just a faint warmth and the falling sparks.
    this.pool.intensity = (0.4 + 0.5 * k) * fade;
    this.pool.target.position.copy(from);
    this.pool.target.updateMatrixWorld();
    this.stepSparks(fade);
  }

  /**
   * The light under the cursor: sparks born high over it, each falling straight down to the place it was born over
   * (moving the cursor never moves one already born), drawing in to a narrow funnel and brightening as it lands.
   */
  private stepSparks(fade: number): void {
    const dt = Math.min(0.1, Math.max(0, this.time.value - this.prevT));
    this.prevT = this.time.value;
    const up = this.spotDir;
    const a1 = new THREE.Vector3().crossVectors(up, this.camUp).normalize();
    const a2 = new THREE.Vector3().crossVectors(up, a1);
    const pos = this.motes.geometry.attributes.position as THREE.BufferAttribute;
    const col = this.motes.geometry.attributes.color as THREE.BufferAttribute;
    if (this.orbit < 0.05) this.moteSpawn = Math.min(40, this.moteSpawn + dt * 260);
    for (let i = 0; i < SPARKS; i++) {
      if (this.moteAge[i]! >= this.moteDur[i]! && this.moteSpawn >= 1) {
        this.moteSpawn -= 1;
        const a = Math.random() * Math.PI * 2, rad = 0.45 * Math.sqrt(Math.random());
        for (let c = 0; c < 3; c++) {
          this.moteFoot[i * 3 + c] = this.spot.getComponent(c);
          this.moteOff[i * 3 + c] = (a1.getComponent(c) * Math.cos(a) + a2.getComponent(c) * Math.sin(a)) * rad;
        }
        this.moteAge[i] = 0;
        this.moteDur[i] = 1.6 + Math.random() * 0.8;
      }
      const t = Math.min(1, (this.moteAge[i]! += dt) / this.moteDur[i]!);
      const fx = this.moteFoot[i * 3]!, fy = this.moteFoot[i * 3 + 1]!, fz = this.moteFoot[i * 3 + 2]!;
      const len = Math.hypot(fx, fy, fz) || 1;
      // Falls faster as it goes, from 2.8 units up to just into the soil; the funnel draws in with the height.
      const h = 2.8 * (1 - Math.pow(t, 1.4)) - 0.05;
      const w = 0.12 + 0.88 * Math.pow(Math.max(0, h) / 2.8, 0.7);
      // Spiral down: the offset turns about the fall line, two and a half turns on the way.
      const nx = fx / len, ny = fy / len, nz = fz / len;
      const ox = this.moteOff[i * 3]!, oy = this.moteOff[i * 3 + 1]!, oz = this.moteOff[i * 3 + 2]!;
      const cs = Math.cos(t * 5 * Math.PI) * w, sn = Math.sin(t * 5 * Math.PI) * w;
      pos.setXYZ(i, fx + nx * h + ox * cs + (ny * oz - nz * oy) * sn, fy + ny * h + oy * cs + (nz * ox - nx * oz) * sn, fz + nz * h + oz * cs + (nx * oy - ny * ox) * sn);
      const b = t < 1 ? Math.min(1, t * 5) * (0.12 + 0.88 * t * t) * Math.min(1, (1 - t) * 14) * fade : 0;
      col.setXYZ(i, 0.9 * b, 0.72 * b, 0.45 * b);
    }
    col.needsUpdate = true;
    pos.needsUpdate = true;
  }

  // --- Sky and weather -------------------------------------------------------------------------------

  /** The day's clock, the fronts moving, the weather where the light falls; rain waters the ground; lightning. */
  private stepSky(dt: number): void {
    // The first time: start the sun so the place in view has a mid-morning sun, rising.
    if (this.sunA0 === null) this.sunA0 = Math.atan2(this.camDir.z, this.camDir.x) - 0.75;
    const s = sunDir(this.time.value, this.sunA0);
    this.sun.set(s[0], s[1], s[2]);
    const m = moonDir(s);
    this.moon.set(m[0], m[1], m[2]);
    const later = sunDir(this.time.value + 1, this.sunA0);
    const elev = this.camDir.dot(this.sun);
    const rising = this.camDir.x * later[0] + this.camDir.y * later[1] + this.camDir.z * later[2] > elev;
    this.light = daylightAt(elev, rising);
    this.weather.step(dt);
    this.here = this.weather.at([this.spotDir.x, this.spotDir.y, this.spotDir.z]);
    // Every half second, rain over each cell wets its ground (growth runs faster while it is wet).
    this.waterAt -= dt;
    if (this.waterAt <= 0) {
      this.waterAt = 0.5;
      for (let c = 0; c < this.cellDir.length; c++) {
        if (this.field.weight[c]! <= 0) continue;
        const cd = this.cellDir[c]!;
        const rain = this.weather.at([cd.x, cd.y, cd.z]).rain;
        this.cellRain[c] = rain;
        if (rain > 0) this.field.water(c, rain);
      }
    }
    // Storms flash now and then, a jagged bolt to the ground somewhere near.
    this.flash = Math.max(0, this.flash - dt * 5);
    if (this.here.storm > 0.25 && Math.random() < dt * 0.45 * this.here.storm) {
      this.flash = 1;
      const right = new THREE.Vector3().crossVectors(this.camUp, this.camDir).normalize();
      const at = this.spot.clone().addScaledVector(right, (Math.random() - 0.5) * 10).addScaledVector(this.camUp, (Math.random() - 0.2) * 8).normalize();
      const pos = this.bolt.geometry.attributes.position as THREE.BufferAttribute;
      const g = R + Math.max(0, groundAt(at.x, at.y, at.z).h);
      for (let i = 0; i < 10; i++) {
        const k = i / 9;
        const jag = i === 0 || i === 9 ? 0 : 0.35;
        const p = at.clone().multiplyScalar(g + (1 - k) * Math.max(0.8, R + CLOUD_H - g)).addScaledVector(right, (Math.random() - 0.5) * jag).addScaledVector(this.camUp, (Math.random() - 0.5) * jag);
        pos.setXYZ(i, p.x, p.y, p.z);
      }
      pos.needsUpdate = true;
    }
    this.bolt.visible = this.flash > 0.45;
  }

  /** Rain and snow round the view: drops fall to the ground and start again above; shown where it rains. */
  /**
   * Climate effects (proposal): heat shimmer over hot dry land by day, frost and a cold grade in the arctic and up
   * high, and low mist banks over cloud forest, marsh, wetland, jungle and cold country, thicker at dawn and night.
   */
  private stepClimate(dt: number): void {
    this.climAt -= dt;
    if (this.climAt <= 0) {
      this.climAt = 0.4;
      const g = groundAt(this.spotDir.x, this.spotDir.y, this.spotDir.z);
      const ice = g.biome === 'ice';
      const W = this.climWant;
      W.heat = ice ? 0 : smooth(0.5, 0.68, g.temp) * Math.min(1, g.w.desert + g.w.savanna * 0.5 + g.volcanic * 0.3) * this.light.day;
      W.cold = ice ? 1 : smooth(0.22, 0.04, g.temp);
      // Blended by the biomes here; boreal cool, volcanic smoky.
      const a = this.airWant.set(1, 1, 1);
      for (const b of Object.keys(AIR) as Biome[]) a.add(new THREE.Vector3(...AIR[b]!).subScalar(1).multiplyScalar(g.w[b]));
      a.add(new THREE.Vector3(-0.07, -0.01, 0.05).multiplyScalar(g.boreal)).add(new THREE.Vector3(0.05, -0.06, -0.1).multiplyScalar(g.volcanic));
      W.mist = Math.min(1, g.cloud + (g.w.wetland + g.marsh) * 0.7 + g.w.rainforest * 0.35 + g.foreland * 0.5 + W.cold * 0.4) * (1 - 0.45 * this.light.day);
    }
    const k = Math.min(1, dt * 0.5);
    for (const key of ['heat', 'cold', 'mist'] as const) this.clim[key] += (this.climWant[key] - this.clim[key]) * k;
    this.post.heat = this.clim.heat;
    // (Owner 2026-12-16: the close ground looked blurry.) The miniature blur only from high up, never in low flight.
    this.post.tilt = 0.3 * this.orbit;
    this.post.cold = this.clim.cold * 0.8;
    this.post.time = this.time.value;
    this.post.tint.lerp(this.airWant, k);
    const mat = this.mist.material as THREE.PointsMaterial;
    mat.opacity = this.clim.mist * 0.16;
    this.mist.visible = mat.opacity > 0.005;
    if (!this.mist.visible) return;
    // Each bank drifts slowly downwind across the view and wraps round; it floats a little over the ground.
    const right = new THREE.Vector3().crossVectors(this.camUp, this.camDir).normalize();
    const arr = this.mist.geometry.attributes.position!.array as Float32Array;
    const p = new THREE.Vector3();
    for (let i = 0; i < MIST; i++) {
      const wrap = (v: number): number => ((((v + MIST_REACH) % (2 * MIST_REACH)) + 2 * MIST_REACH) % (2 * MIST_REACH)) - MIST_REACH;
      const a = wrap(this.mistOff[i * 2]! + this.time.value * 0.06), b = wrap(this.mistOff[i * 2 + 1]!) + 2;
      p.copy(this.camDir).multiplyScalar(R).addScaledVector(right, a).addScaledVector(this.camUp, b).normalize();
      const gh = Math.max(0, groundAt(p.x, p.y, p.z).h);
      p.multiplyScalar(R + gh + 0.3 + 0.15 * Math.sin(this.time.value * 0.3 + i));
      arr.set([p.x, p.y, p.z], i * 3);
    }
    this.mist.geometry.attributes.position!.needsUpdate = true;
  }

  private stepFall(dt: number): void {
    // Nothing to move while none falls (drops in the air finish their fall first).
    this.fallLeft = this.here.rain > 0.01 ? 7 : this.fallLeft - dt;
    this.rain.visible = this.snow.visible = this.fallLeft > 0;
    if (this.fallLeft <= 0) return;
    const look = this.camDir.clone().multiplyScalar(R).addScaledVector(this.camUp, AHEAD);
    const right = new THREE.Vector3().crossVectors(this.camUp, this.camDir).normalize();
    const lightK = 0.35 + 0.65 * this.light.day;
    const spawn = (arr: Float32Array, i: number, snow: boolean): void => {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 9;
      const d = look.clone().addScaledVector(right, Math.cos(a) * r).addScaledVector(this.camUp, Math.sin(a) * r).normalize();
      const g = groundAt(d.x, d.y, d.z);
      const ground = R + Math.max(0, g.h);
      const fall = this.weather.at([d.x, d.y, d.z]).rain;
      // Over cold ground the rain is snow; each pool shows only its own.
      const shown = (g.temp < SNOW_COLD) === snow && Math.random() < fall ? 1 : 0;
      // They start in the clouds (the cloud layer's height), not in the empty air.
      const h = Math.max(R + CLOUD_H + Math.random() * 0.6, ground + 0.5);
      arr.set([d.x * h, d.y * h, d.z * h, ground, shown], i * 5);
    };
    // Rain: quick streaks along the fall.
    const rp = this.rain.geometry.attributes.position as THREE.BufferAttribute;
    const rc = this.rain.geometry.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < RAIN; i++) {
      const o = i * 5;
      let x = this.drops[o]!, y = this.drops[o + 1]!, z = this.drops[o + 2]!;
      let len = Math.hypot(x, y, z);
      if (len < 1 || len - 11 * dt <= this.drops[o + 3]!) {
        spawn(this.drops, i, false);
        x = this.drops[o]!;
        y = this.drops[o + 1]!;
        z = this.drops[o + 2]!;
        len = Math.hypot(x, y, z);
      } else {
        const k = (len - 11 * dt) / len;
        x *= k;
        y *= k;
        z *= k;
        this.drops.set([x, y, z], o);
      }
      const s = 1 + 0.3 / len;
      rp.setXYZ(i * 2, x, y, z);
      rp.setXYZ(i * 2 + 1, x * s, y * s, z * s);
      const b = this.drops[o + 4]! * 0.3 * lightK;
      rc.setXYZ(i * 2, b, b * 1.05, b * 1.15);
      rc.setXYZ(i * 2 + 1, 0, 0, 0);
    }
    rp.needsUpdate = rc.needsUpdate = true;
    // Snow: slow flakes, drifting a little sideways.
    const sp = this.snow.geometry.attributes.position as THREE.BufferAttribute;
    const sc = this.snow.geometry.attributes.color as THREE.BufferAttribute;
    const t = this.time.value;
    for (let i = 0; i < SNOW; i++) {
      const o = i * 5;
      let x = this.flakes[o]!, y = this.flakes[o + 1]!, z = this.flakes[o + 2]!;
      const len = Math.hypot(x, y, z);
      if (len < 1 || len - 1.3 * dt <= this.flakes[o + 3]!) {
        spawn(this.flakes, i, true);
        x = this.flakes[o]!;
        y = this.flakes[o + 1]!;
        z = this.flakes[o + 2]!;
      } else {
        const k = (len - 1.3 * dt) / len;
        const sway = Math.sin(t * 1.3 + i) * 0.25 * dt;
        x = x * k + right.x * sway;
        y = y * k + right.y * sway;
        z = z * k + right.z * sway;
        this.flakes.set([x, y, z], o);
      }
      sp.setXYZ(i, x, y, z);
      const b = this.flakes[o + 4]! * 0.8 * lightK;
      sc.setXYZ(i, b, b, b);
    }
    sp.needsUpdate = sc.needsUpdate = true;
  }

  // --- The ground ------------------------------------------------------------------------------------

  private buildGround(): { mesh: THREE.Object3D; colour: THREE.BufferAttribute; grassGround: GrassGround; surf: THREE.BufferAttribute; snowBase: Float32Array; dirs: Float32Array; bare: Float32Array; alive: Float32Array; lives: Uint8Array; weight: Float32Array; grid: Float32Array; moist: Float32Array; fert: Float32Array; temp: Float32Array } {
    // An icosphere, its shared corners merged so each corner is one vertex (one life, one colour).
    const raw = new THREE.IcosahedronGeometry(1, DETAIL).attributes.position!.array as Float32Array;
    const ids = new Map<number, number>();
    const dirs: number[] = [];
    const index = new Uint32Array(raw.length / 3);
    const K = 1 << 17;
    for (let i = 0; i < raw.length; i += 3) {
      const key = (Math.round((raw[i]! + 1) * 60000) * K + Math.round((raw[i + 1]! + 1) * 60000)) * K + Math.round((raw[i + 2]! + 1) * 60000);
      let id = ids.get(key);
      if (id === undefined) {
        id = dirs.length / 3;
        ids.set(key, id);
        const l = Math.hypot(raw[i]!, raw[i + 1]!, raw[i + 2]!);
        dirs.push(raw[i]! / l, raw[i + 1]! / l, raw[i + 2]! / l);
      }
      index[i / 3] = id;
    }
    const n = dirs.length / 3;
    // Nudge each corner a little along the surface (about a third of an edge) so the triangles are not a regular grid.
    const jit = (i: number, k: number): number => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return (s - Math.floor(s)) - 0.5; };
    for (let i = 0; i < n; i++) {
      const x = dirs[i * 3]!, y = dirs[i * 3 + 1]!, z = dirs[i * 3 + 2]!;
      const a = jit(i, 1) * 0.0045, b = jit(i, 2) * 0.0045;
      // two tangents: x cross up (or y cross up near the poles), and the other one
      let tx = y * 0 - z * 1, ty = z * 0 - x * 0, tz = x * 1 - y * 0;
      let tl = Math.hypot(tx, ty, tz);
      if (tl < 1e-3) { tx = 1; ty = 0; tz = 0; tl = 1; }
      tx /= tl; ty /= tl; tz /= tl;
      const bx = y * tz - z * ty, by = z * tx - x * tz, bz = x * ty - y * tx;
      const nx = x + tx * a + bx * b, ny = y + ty * a + by * b, nz = z + tz * a + bz * b, nl = Math.hypot(nx, ny, nz);
      dirs[i * 3] = nx / nl;
      dirs[i * 3 + 1] = ny / nl;
      dirs[i * 3 + 2] = nz / nl;
    }
    const pos = new Float32Array(n * 3);
    const hs = new Float32Array(n);
    const mountains = new Float32Array(n);
    const forests = new Float32Array(n);
    const biomes: Biome[] = new Array(n);
    const shares: Weights[] = new Array(n);
    const moists = new Float32Array(n);
    const ferts = new Float32Array(n);
    const temps = new Float32Array(n);
    const rivers = new Float32Array(n);
    const levels = new Float32Array(n);
    const banks = new Float32Array(n);
    const moors = new Float32Array(n);
    const meadows = new Float32Array(n);
    // Regional variants per corner: cloud, marsh, foreland, oasis, karst, volcanic (World.Ground).
    const VARS = ['cloud', 'marsh', 'foreland', 'oasis', 'karst', 'volcanic', 'boreal'] as const;
    const vars = new Float32Array(n * VARS.length);
    for (let i = 0; i < n; i++) {
      const g = groundAt(dirs[i * 3]!, dirs[i * 3 + 1]!, dirs[i * 3 + 2]!);
      const r = R + g.h;
      hs[i] = g.h;
      mountains[i] = g.mountain;
      forests[i] = g.forest;
      biomes[i] = g.biome;
      shares[i] = g.w;
      moists[i] = g.moist;
      ferts[i] = g.fert;
      temps[i] = g.temp;
      rivers[i] = g.river;
      levels[i] = g.level;
      banks[i] = g.bank;
      moors[i] = g.moor;
      meadows[i] = g.meadow;
      VARS.forEach((k, j) => (vars[i * VARS.length + j] = g[k]));
      pos.set([dirs[i * 3]! * r, dirs[i * 3 + 1]! * r, dirs[i * 3 + 2]! * r], i * 3);
    }
    // Hollows darker, ridges lighter: each corner against the mean height of its neighbours.
    const nSum = new Float32Array(n);
    const nCount = new Uint16Array(n);
    for (let t = 0; t < index.length; t += 3) {
      const a = index[t]!, b = index[t + 1]!, c = index[t + 2]!;
      nSum[a]! += hs[b]! + hs[c]!;
      nSum[b]! += hs[a]! + hs[c]!;
      nSum[c]! += hs[a]! + hs[b]!;
      nCount[a]! += 2;
      nCount[b]! += 2;
      nCount[c]! += 2;
    }
    const water = waterSurface(dirs, index, hs, levels, rivers, Float32Array.from(shares, (w) => w.wetland), R, this.time, this.seaSky, this.shade);
    this.scene.add(water.group);
    this.chunks.push(...water.chunks);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    geo.computeVertexNormals();
    const nor = geo.attributes.normal as THREE.BufferAttribute;
    const bare = new Float32Array(n * 3);
    const alive = new Float32Array(n * 3);
    const lives = new Uint8Array(n);
    const weight = new Float32Array(GRID.rows * GRID.cols);
    const moist = new Float32Array(GRID.rows * GRID.cols);
    const fert = new Float32Array(GRID.rows * GRID.cols);
    const grid = new Float32Array(n * 2);
    // Which detail textures each corner wears (dry, wet, cold, snow) and how volcanic it is (texture pass).
    const mat = new Float32Array(n * 4);
    // Rock, sand and snow are laid over the soil in the shader with height-based blending (polish plan C), so
    // their edges are crisp and natural instead of following the triangles: their colours and weights per corner.
    const surfRock = new Float32Array(n * 3), surfSand = new Float32Array(n * 3), surf = new Float32Array(n * 4);
    const volc = new Float32Array(n);
    // Each palette's shade drifts in broad patches (not a new one at every corner, which speckled the ground).
    const tones = new Noise(WORLD.seed + 5);
    const pick = (list: THREE.Color[], i: number, salt: number): THREE.Color => {
      const v = tones.at(dirs[i * 3]! * 13 + salt * 17, dirs[i * 3 + 1]! * 13, dirs[i * 3 + 2]! * 13);
      const k = Math.max(0, Math.min(1, 0.5 + v * 0.8)) * (list.length - 1);
      return list[Math.floor(k)]!.clone().lerp(list[Math.min(list.length - 1, Math.floor(k) + 1)]!, k - Math.floor(k));
    };
    // Landslide scars and fallen rock (step 3): how much higher the land stands within two corners of each, so the
    // ground at the foot of a cliff is strewn with broken stone.
    let above = Float32Array.from(hs);
    for (let pass = 0; pass < 2; pass++) {
      const next = above.slice();
      for (let t = 0; t < index.length; t += 3) {
        const a = index[t]!, b = index[t + 1]!, c = index[t + 2]!;
        const top = Math.max(above[a]!, above[b]!, above[c]!);
        if (top > next[a]!) next[a] = top;
        if (top > next[b]!) next[b] = top;
        if (top > next[c]!) next[c] = top;
      }
      above = next;
    }
    for (let i = 0; i < n; i++) {
      const dx = dirs[i * 3]!, dy = dirs[i * 3 + 1]!, dz = dirs[i * 3 + 2]!;
      const slope = 1 - (nor.getX(i) * dx + nor.getY(i) * dy + nor.getZ(i) * dz);
      const jit = hash3(Math.round(dx * 400), Math.round(dy * 400), Math.round(dz * 400), 3) - 0.5;
      const h = hs[i]!;
      const line = snowLine(temps[i]!);
      const s: Surface = surfaceOf(h, Math.min(1, slope * 2.2), mountains[i]!, jit, line);
      // The biomes' colours blended by their shares here, so one climate fades into the next.
      const wb = shares[i]!;
      const cBare = new THREE.Color(0, 0, 0), cAlive = new THREE.Color(0, 0, 0), cTint = new THREE.Color(0, 0, 0);
      for (const bm of BIOMES) {
        const k = wb[bm];
        if (k <= 0) continue;
        const cl = CLIMATE[bm];
        cBare.add(cl.bare.clone().multiplyScalar(cl.b * k));
        cAlive.add(cl.alive.clone().multiplyScalar(cl.a * k));
        cTint.add(new THREE.Color(cl.b * k, cl.a * k, 0));
      }
      let b: THREE.Color, a: THREE.Color;
      if ((s === 'deep' || s === 'shallow') && biomes[i] === 'ice') {
        // Under the floes: pale blue ice shelving into dark water, no beach sand.
        b = a = col(0x8fbfd6).lerp(PALETTE.deep, smooth(0, 0.14, -h));
      } else if (s === 'deep' || s === 'shallow') {
        // The sea floor seen through the water: wet sand by the shore, sea-green, then dark deep water (owner: less cyan).
        b = PALETTE.sand.clone().multiplyScalar(0.72).lerp(PALETTE.shallow, smooth(0, 0.12, -h)).lerp(PALETTE.deep, smooth(0.1, 0.9, -h));
        a = b;
      } else if (levels[i]! > 0.02 && h < levels[i]!) {
        // A riverbed or lake floor above sea level: pale sand and pebbles, darker where it is deep.
        b = a = PALETTE.sand.clone().lerp(PALETTE.rock[2]!, 0.45).multiplyScalar(0.62 + jit * 0.08).lerp(col(0x3a4a3a), smooth(0, 0.3, levels[i]! - h) * 0.6);
      } else if (biomes[i] === 'ice') {
        // Arctic ice: white snow on the domes, glassy blue ice in the hollows and at the melting edge.
        const blue = Math.min(1, smooth(0.2, 0.12, h) * 0.8 + smooth(0.15, 0.4, tones.at(dx * 16 + 90, dy * 16, dz * 16)) * 0.35);
        b = a = col(0xe9f2f7).lerp(col(0x8fbfd6), blue).multiplyScalar(0.95 + jit * 0.06);
        mat.set([0, 0, 1, 1 - blue], i * 4);
      } else {
        // Land: soil and grass, blended gradually (world plan phase 5) toward rock on steep or high mountain ground,
        // sand at the shore and snow up high, by weights rather than hard borders between surfaces.
        const st = Math.min(1, slope * 2.2);
        // (Alpine meadows keep their turf on the gentler ground between the peaks.)
        const rockW = Math.max(smooth(0.3, 0.55, st), smooth(0.25, 0.45, mountains[i]!) * smooth(WORLD.rock - 0.25, WORLD.rock + 0.25, h + jit * 0.4) * (1 - meadows[i]! * (1 - smooth(0.2, 0.4, st))));
        // (Low river flats are wet soil, not beach: terrain roadmap v2, no universal sand ring.)
        // Water remembers its path: a rim of damp sand and silt along rivers and lakes, and on the bars between channels.
        const damp = levels[i]! > 0.02 ? (1 - smooth(0.02, 0.075, h - levels[i]! + jit * 0.02)) * (1 - rockW) : 0;
        const sandW = Math.max((1 - smooth(0.03, 0.12, h + jit * 0.04)) * (1 - rockW) * (1 - banks[i]! * 0.85), damp * 0.9);
        // Snow by the place's own snow line (lower where cold), and not on steep faces.
        // (and patchy snow on the cold tundra round the ice caps, thickening toward the ice, so the land fades into it).
        const snowW = Math.max(smooth(line - 0.15, line + 0.25, h + jit * 0.3), smooth(0.13, -0.02, temps[i]! + jit * 0.08) * 0.85) * (1 - smooth(0.3, 0.55, st) * 0.85);
        // Scree: pale gravel on the middling slopes under mountain faces.
        const screeW = smooth(0.18, 0.32, st) * (1 - smooth(0.42, 0.58, st)) * smooth(0.08, 0.3, mountains[i]!) * (1 - rockW) * 0.8;
        b = pick(PALETTE.dirt, i, 2).multiplyScalar(1 - cTint.r).add(cBare);
        // Woods darker, meadows lighter; a little yellower on the hills; then the climate's own green.
        a = pick(PALETTE.grass, i, 4)
          .lerp(PALETTE.grass[1]!.clone().multiplyScalar(0.8), smooth(0.45, 0.7, forests[i]!))
          .lerp(col(0xa3b45a), smooth(0.4, 1.4, h) * 0.3)
          .multiplyScalar(1 - cTint.g)
          .add(cAlive);
        // Rock: warm sandstone in dry lands, red in the desert, pale limestone in karst, grey elsewhere.
        const rock = pick(PALETTE.rock, i, 1).lerp(col(0xb5835c), Math.min(0.75, wb.desert * 0.75 + wb.savanna * 0.35 + wb.mediterranean * 0.25)).lerp(col(0xa85b3b), wb.desert * 0.45).lerp(col(0xcfc6b2), Math.min(0.8, vars[i * VARS.length + 4]! * 1.5)).multiplyScalar(0.95 + 0.05 * jit);
        const rockAlive = rock.clone().lerp(PALETTE.grass[1]!, h < WORLD.rock ? 0.2 * (1 - wb.desert) : 0);
        const sand = PALETTE.sand.clone().multiplyScalar(0.98 + jit * 0.04);
        const sandAlive = sand.clone().lerp(PALETTE.grass[0]!, 0.12 * (1 - wb.desert - wb.savanna));
        const snow = PALETTE.snow.clone().multiplyScalar(0.98 + jit * 0.02);
        // (Terrain brief, materials.) Damp ground: darker, richer soil and lusher grass by rivers and in wet
        // lowlands. Bare earth showing through the grass on middling slopes, where soil is thin.
        const wetW = Math.max(banks[i]!, smooth(0.6, 0.9, moists[i]!) * (1 - smooth(0.15, 0.45, h))) * (1 - rockW) * (1 - sandW * 0.7);
        // Grass follows the moisture: straw-tinged where it is dry, deep green where it is wet.
        a.lerp(col(0xa9a355), (1 - smooth(0.3, 0.62, moists[i]!)) * 0.4).lerp(col(0x4c8738), smooth(0.62, 0.9, moists[i]!) * 0.3);
        b.multiplyScalar(1 - 0.22 * wetW);
        // Moorland: peaty earth, heath of straw and heather purple. Alpine meadow: fresh short turf.
        const moor = moors[i]!;
        if (moor > 0) {
          b.lerp(col(0x54463a), moor * 0.5);
          a.lerp(col(0x8d7d58).lerp(col(0x7a5f78), smooth(-0.1, 0.4, tones.at(dx * 9 + 70, dy * 9, dz * 9)) * 0.7), moor * 0.6);
        }
        a.lerp(col(0x79a84a), meadows[i]! * (1 - st) * 0.45);
        // The other variants' soils and greens (proposal colours).
        const vo = i * VARS.length;
        const vCloud = vars[vo]!, vMarsh = vars[vo + 1]!, vFore = vars[vo + 2]!, vOasis = vars[vo + 3]!, vKarst = vars[vo + 4]!, vVolc = vars[vo + 5]!;
        if (vCloud > 0) { b.lerp(col(0x4a3f30), vCloud * 0.5); a.lerp(col(0x355f32), vCloud * 0.55); }
        if (vMarsh > 0) { b.lerp(col(0x6b604c), vMarsh * 0.7); a.lerp(col(0x7e8c52).lerp(col(0x3f6236), smooth(0.45, 0.6, temps[i]!)), vMarsh * 0.6); }
        if (vFore > 0) { b.lerp(col(0x9a978d), vFore * 0.7); a.lerp(col(0x8c9a72), vFore * 0.5); }
        if (vOasis > 0) a.lerp(col(0x5c9a42), vOasis * 0.55);
        if (vKarst > 0) { const lime = col(0xc9c3b4); b.lerp(lime, vKarst * Math.max(rockW, 0.25)); a.lerp(lime, vKarst * rockW * 0.8); }
        const vBor = vars[vo + 6]!;
        if (vBor > 0) { b.lerp(col(0x4a3c2c), vBor * 0.7); a.lerp(col(0x34603f), vBor * 0.75); }
        // Desert: broad patches of dark desert pebbles.
        const pave = wb.desert * smooth(0.12, 0.35, tones.at(dx * 14 + 33, dy * 14, dz * 14));
        if (pave > 0) { b.lerp(col(0x8a5638), pave * 0.6); a.lerp(col(0x8a5638), pave * 0.55); }
        if (vVolc > 0) {
          // Dark basalt, rusty cinder patches up the cones.
          const basalt = col(0x3b3634).lerp(col(0x6e3d2c), smooth(0.1, 0.5, tones.at(dx * 11 + 40, dy * 11, dz * 11)) * smooth(0.6, 1.4, h));
          b.lerp(basalt, vVolc * 0.85);
          a.lerp(col(0x55703c), vVolc * 0.35).lerp(basalt, vVolc * rockW * 0.8);
        }
        a.lerp(PALETTE.grass[1]!.clone().multiplyScalar(0.85), wetW * 0.35);
        const earthW = smooth(0.12, 0.28, st) * (1 - rockW) * (1 - wetW) * 0.4 * (0.6 + jit);
        a.lerp(b, earthW);
        const scree = rock.clone().lerp(col(0xb4aca2), 0.4);
        b.lerp(scree, screeW);
        a.lerp(scree, screeW * 0.7);
        const rc = rock.clone().lerp(rockAlive, 0.5), sc = sand.clone().lerp(sandAlive, 0.5).multiplyScalar(1 - 0.28 * damp);
        surfRock.set([rc.r, rc.g, rc.b], i * 3);
        surfSand.set([sc.r, sc.g, sc.b], i * 3);
        const talus = smooth(0.14, 0.34, above[i]! - h) * (1 - smooth(0.25, 0.5, st)) * (h > 0.05 ? 1 : 0);
        const stones = talus * smooth(-0.15, 0.2, tones.at(dx * 90 + 51, dy * 90, dz * 90));
        if (stones > 0) {
          const fallen = rock.clone().lerp(col(0xb4aca2), 0.25).multiplyScalar(0.85 + 0.3 * jit);
          b.lerp(fallen, stones * 0.8);
          a.lerp(fallen, stones * 0.55);
        }
        surf.set([Math.max(rockW, stones * 0.55), sandW, snowW, 1], i * 4);
        if (s !== 'snow') lives[i] = 1;
        mat.set([
          wb.desert + wb.savanna * 0.6 + wb.mediterranean * 0.4,
          wb.rainforest * 0.6 + wb.wetland + vCloud + vMarsh + banks[i]! * 0.5 + moor * 0.5,
          wb.alpine * 0.7 + vFore + smooth(0.2, 0.08, temps[i]!),
          snowW,
        ], i * 4);
        volc[i] = vVolc;
      }
      if (VIEW && VIEW !== 'plain' && h >= 0 && !(levels[i]! > 0.02 && h < levels[i]!)) {
        b = a = diagnostic(VIEW, h, Math.min(1, slope * 2.2));
        surf.fill(0, i * 4, i * 4 + 3);
      }
      const hollow = nCount[i] ? nSum[i]! / nCount[i]! - h : 0;
      const shade = 1 - Math.max(-0.1, Math.min(0.22, hollow * 1.6));
      b.multiplyScalar(shade);
      if (a !== b) a.multiplyScalar(shade);
      surf[i * 4 + 3] = shade;
      bare.set([b.r, b.g, b.b], i * 3);
      alive.set([a.r, a.g, a.b], i * 3);
      // Habitable land counts for Life Progress (not sea, snow, ice or the bare peaks).
      if (lives[i] && !(s === 'rock' && h >= WORLD.rock)) {
        const cell = cellOf([dx, dy, dz]);
        weight[cell]! += 1;
        moist[cell]! += moists[i]!;
        fert[cell]! += ferts[i]!;
      }
      grid.set(gridPos([dx, dy, dz]), i * 2);
    }
    for (let c = 0; c < weight.length; c++)
      if (weight[c]! > 0) {
        moist[c]! /= weight[c]!;
        fert[c]! /= weight[c]!;
      }
    geo.setAttribute('color', new THREE.BufferAttribute(bare.slice(), 3).setUsage(THREE.DynamicDrawUsage));
    const groundMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    groundMat.onBeforeCompile = (s) => {
      addCloudShade(s, this.shade);
      groundGrain(s, this.hide);
    };
    // The fine patch near the view (Detail.ts): the same look, drawn over the coarse ground where they touch.
    const detailMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    const never: PatchUniforms = { uPatchC: { value: new THREE.Vector3(0, 1, 0) }, uPatchCos: { value: 2 } };
    detailMat.onBeforeCompile = (s) => {
      addCloudShade(s, this.shade);
      groundGrain(s, never);
    };
    detailMat.customProgramCacheKey = () => 'ground-detail';
    // The coarse ground's shadow leaves out the patch's place too (the patch casts its own).
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    depth.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.hide);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform vec3 uPatchC; uniform float uPatchCos;').replace('void main() {', 'void main() {\n  if (dot(normalize(vWP), uPatchC) > uPatchCos) discard;');
    };
    // Drawn in chunks that share these buffers, so only the ground in view (and this side of the planet) is drawn.
    const colour = geo.attributes.color as THREE.BufferAttribute;
    const surfAttr = new THREE.BufferAttribute(surf, 4).setUsage(THREE.DynamicDrawUsage);
    const looks = { color: colour, aMat: new THREE.BufferAttribute(mat, 4), aVolc: new THREE.BufferAttribute(volc, 1), aRock: new THREE.BufferAttribute(surfRock, 3), aSand: new THREE.BufferAttribute(surfSand, 3), aSurf: surfAttr };
    const split = chunked({ position: geo.attributes.position as THREE.BufferAttribute, normal: nor, ...looks }, index, dirs, hs, groundMat, true);
    for (const c of split.chunks) c.mesh.customDepthMaterial = depth;
    this.chunks.push(...split.chunks);
    this.detail = new GroundDetail({ dirs: new Float32Array(dirs), pos: geo.attributes.position!.array as Float32Array, normal: nor.array as Float32Array, attrs: looks, chunks: split.chunks.map((c) => ({ dir: c.dir, ang: c.ang, index: c.mesh.geometry.index!.array })), R, edge: (1.107 / DETAIL) * R } satisfies DetailSource, detailMat);
    this.hide = this.detail.hide;
    this.scene.add(this.detail.mesh);
    const grassGround: GrassGround = { pos: geo.attributes.position!.array as Float32Array, bare, alive, surf, mat, chunks: split.chunks.map((c) => ({ dir: c.dir, ang: c.ang, index: c.mesh.geometry.index!.array })) };
    return { mesh: split.group, colour, grassGround, surf: surfAttr, snowBase: surf.filter((_, k) => k % 4 === 2), dirs: new Float32Array(dirs), bare, alive, lives, weight, grid, moist, fert, temp: temps };
  }

  /** The ground takes its colour from the life field: bare earth turns to grass as life comes (a chunk a frame). */
  private stepGround(): void {
    const attr = this.groundColour;
    const arr = attr.array as Float32Array;
    const surf = this.gSurf.array as Float32Array;
    const n = this.lives.length;
    const end = Math.min(n, this.groundNext + GROUND_CHUNK);
    // Time since this chunk was last coloured, for snow settling and melting.
    const chunk = Math.floor(this.groundNext / GROUND_CHUNK);
    const since = Math.max(0, Math.min(1, this.time.value - (this.chunkSeen[chunk] ?? this.time.value)));
    this.chunkSeen[chunk] = this.time.value;
    const { rows, cols } = GRID;
    for (let i = this.groundNext; i < end; i++) {
      // Snow settles where it falls on cold ground and melts away after (looks only: it never harms life).
      const fr = this.gGrid[i * 2]!, fc = this.gGrid[i * 2 + 1]!;
      const cell = Math.max(0, Math.min(rows - 1, Math.round(fr))) * cols + ((Math.round(fc) % cols) + cols) % cols;
      const cold = this.gTemp[i]! < SNOW_COLD;
      const fall = cold ? this.cellRain[cell]! : 0;
      const s0 = this.gSnow[i]!;
      const s = Math.max(0, Math.min(1, s0 + since * (fall > 0 ? 0.025 * fall : -(cold ? 0.004 : 0.03))));
      this.gSnow[i] = s;
      if (!this.lives[i] && s === 0 && s0 === 0) continue;
      const e = this.lives[i] ? smooth(0, 0.35, this.field.sample(fr, fc, COVER)) : 0;
      // Fallen snow joins the shader's height-blended snow, so it settles in natural drifts.
      surf[i * 4 + 2] = Math.max(this.snowBase[i]!, smooth(0.05, 0.6, s));
      for (let c = 0; c < 3; c++) arr[i * 3 + c] = this.bare[i * 3 + c]! + (this.alive[i * 3 + c]! - this.bare[i * 3 + c]!) * e;
    }
    attr.clearUpdateRanges();
    attr.addUpdateRange(this.groundNext * 3, (end - this.groundNext) * 3);
    attr.needsUpdate = true;
    this.gSurf.clearUpdateRanges();
    this.gSurf.addUpdateRange(this.groundNext * 4, (end - this.groundNext) * 4);
    this.gSurf.needsUpdate = true;
    this.groundNext = end >= n ? 0 : end;
  }

  // --- Life ------------------------------------------------------------------------------------------

  /** A cell's plants and stones, made the first time they are wanted (stones there from the start). */
  private cell(c: number): Cell {
    const have = this.cells[c];
    if (have) return have;
    // Waterfalls are drawn along their own course down the cliff, not as models.
    const spots = scatterCell(c, PER_AREA, VARIANTS).filter((p) => {
      if (p.kind !== 'waterfall') return true;
      const course = fallCourse(p.dir);
      if (course) {
        const fall = new THREE.Mesh(waterfallGeometry(course, R, hash3(c, Math.round(p.dir[0] * 1e4), 7)), this.fallMat);
        fall.renderOrder = 2;
        this.scene.add(fall);
      }
      return false;
    });
    const n = spots.length;
    const cell: Cell = { n, pos: new Float32Array(n * 3), dir: new Float32Array(n * 3), basis: new Float32Array(n * 9), thr: new Float32Array(n), layer: new Int8Array(n), shade: new Uint8Array(n), wid: new Float32Array(n), grid: new Float32Array(n * 2), model: new Uint16Array(n), hue: new Float32Array(n * 3) };
    const up = new THREE.Vector3(), t = new THREE.Vector3(), b = new THREE.Vector3();
    const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
    for (let i = 0; i < n; i++) {
      const p = spots[i]!;
      const d = p.dir;
      const r = p.kind === 'lily' ? R + 0.006 : R + p.h - 0.015;
      cell.dir.set(d, i * 3);
      cell.pos.set([d[0] * r, d[1] * r, d[2] * r], i * 3);
      up.set(d[0], d[1], d[2]);
      t.crossVectors(up, Math.abs(d[1]) < 0.9 ? Y : X).normalize().applyAxisAngle(up, p.yaw);
      b.crossVectors(t, up);
      // Its own proportions: width across, height up, and a lean (the up axis sheared, its foot staying put).
      const kw = p.size * p.wide, kd = p.size * p.deep, kh = p.size * p.tall;
      const ux = up.x + t.x * p.lean[0] + b.x * p.lean[1], uy = up.y + t.y * p.lean[0] + b.y * p.lean[1], uz = up.z + t.z * p.lean[0] + b.z * p.lean[1];
      cell.basis.set([t.x * kw, t.y * kw, t.z * kw, ux * kh, uy * kh, uz * kh, b.x * kd, b.y * kd, b.z * kd], i * 9);
      // Flowers come in patches (their place's noise picks when), the rest one by one.
      const [thr, wid] = sproutOf(p.kind, p.kind === 'flower' ? hash3(Math.floor(d[0] * 60), Math.floor(d[1] * 60), Math.floor(d[2] * 60), 4) : hash3(c, i, 9));
      cell.thr[i] = thr;
      cell.layer[i] = layerOf(p.kind);
      cell.shade[i] = SHADE_LOVING.has(p.kind) ? 1 : 0;
      cell.wid[i] = wid;
      cell.grid.set(gridPos(d), i * 2);
      cell.model[i] = this.modelOf.get(`${p.kind}:${p.variant}`) ?? 0;
      // Each plant its own shade, a little lighter or warmer than the next.
      // (and its region's: warmer, yellower woods here, cooler, deeper ones there).
      const j = hash3(c, i, 1) - 0.5, o = p.tone;
      cell.hue.set([1 + j * 0.14 + o * 0.1, 1 + j * 0.06 + o * 0.03, 1 - j * 0.12 - o * 0.14], i * 3);
      if (p.kind === 'rock' || p.kind === 'boulder' || p.kind === 'crag') cell.hue.set(stoneCover(groundAt(d[0], d[1], d[2])), i * 3);
      // Grass takes its land's colour (polish plan E): gold savanna, dark boreal and jungle, grey-green heights.
      if (p.kind === 'grass' || p.kind === 'drygrass') {
        const g = groundAt(d[0], d[1], d[2]);
        for (let k = 0; k < 3; k++) cell.hue[i * 3 + k]! *= 1 + g.w.savanna * (SAVANNA_GRASS[k]! - 1) + g.boreal * (BOREAL_GRASS[k]! - 1) + g.w.rainforest * (JUNGLE_GRASS[k]! - 1) + g.w.alpine * (ALPINE_GRASS[k]! - 1);
      }
    }
    this.cells[c] = cell;
    return cell;
  }

  private makeBucket(geo: THREE.BufferGeometry, mat: THREE.Material, shadow: boolean): Bucket {
    const b: Bucket = { mesh: null as unknown as THREE.InstancedMesh, cap: 0, count: 0 };
    this.resizeBucket(b, 1024, geo, mat, shadow);
    return b;
  }

  /** A bucket's mesh made (or remade) to hold `cap` instances, keeping what is already written this frame. */
  private resizeBucket(b: Bucket, cap: number, geo: THREE.BufferGeometry, mat: THREE.Material, shadow: boolean): void {
    const mesh = new THREE.InstancedMesh(geo, mat, cap);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.count = 0;
    if (b.mesh) {
      (mesh.instanceMatrix.array as Float32Array).set((b.mesh.instanceMatrix.array as Float32Array).subarray(0, b.count * 16));
      (mesh.instanceColor.array as Float32Array).set((b.mesh.instanceColor!.array as Float32Array).subarray(0, b.count * 3));
      this.scene.remove(b.mesh);
      b.mesh.dispose();
    }
    this.scene.add(mesh);
    b.mesh = mesh;
    b.cap = cap;
  }

  /** Send every visible plant and stone to its mesh: the right detail for its distance, sized by its growth. */
  private drawLife(): void {
    if (VIEW) return;
    for (const b of [...this.near, ...this.mid, ...this.far, this.blobs]) if (b) b.count = 0;
    const cam = this.camera.position;
    const camLen = cam.length();
    const cx = cam.x / camLen, cy = cam.y / camLen, cz = cam.z / camLen;
    // Past the horizon from the camera (a little margin for mountains and cell size).
    // (Peaks up to about 3 high stand above the horizon from further away: their plants must be there too.)
    const horizon = Math.cos(Math.acos(R / camLen) + Math.acos(R / (R + 3)) + 0.05);
    this.frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
    const sphere = new THREE.Sphere(new THREE.Vector3(), (Math.PI / GRID.rows) * R * 0.8 + 3);
    // Beyond the fog's far edge everything is hazed away, so nothing past it is drawn.
    // In orbit the view is far off: plant ranges stretch with it (trees and shrubs only: small cover would be
    // under a pixel), and more cells are made per frame so the planet fills in.
    const s = 1 + this.orbit * 5;
    if (this.orbit > 0) this.budget = Math.round(CELL_BUDGET * (1 + this.orbit));
    const cutoff = Math.min(40 * s, (this.scene.fog as THREE.Fog).far + 1.5);
    const reach = cutoff;
    const tint = new THREE.Color();
    const own = new THREE.Color();
    for (let c = 0; c < this.cells.length; c++) {
      const cd = this.cellDir[c]!;
      if (cd.x * cx + cd.y * cy + cd.z * cz < horizon) continue;
      sphere.center.copy(cd).multiplyScalar(R);
      if (sphere.center.distanceTo(cam) > reach + sphere.radius || !this.frustum.intersectsSphere(sphere)) {
        // Out of view but close: made ahead of time with any budget left, so it is ready before it turns into view.
        if (!this.cells[c] && this.budget > CELL_BUDGET / 2 && sphere.center.distanceTo(cam) < reach) {
          this.budget--;
          this.cells[c] = this.cell(c);
        }
        continue;
      }
      let cell = this.cells[c];
      if (!cell) {
        if (this.budget <= 0) continue;
        this.budget--;
        cell = this.cell(c);
      }
      // Where life is the same all round the cell, no need to sample it plant by plant.
      const ranges = [this.field.range(c, 0), this.field.range(c, 1), this.field.range(c, 2)];
      for (let i = 0; i < cell.n; i++) {
        // Where it is first (cheap), so what is out of range or fogged away costs nothing more.
        const px = cell.pos[i * 3]!, py = cell.pos[i * 3 + 1]!, pz = cell.pos[i * 3 + 2]!;
        const real = Math.hypot(px - cam.x, py - cam.y, pz - cam.z);
        if (real > cutoff) continue;
        const mi = cell.model[i]!;
        const model = this.models[mi]!;
        if (s > 1.5 && !model.far) continue;
        // Far out in orbit, only some of the trees (each a few pixels there): keeps the frame light.
        if (s > 2 && i % Math.ceil(s / 2) !== 0) continue;
        const dist = real / s;
        let b: Bucket | null;
        // Full detail round the lit place, simpler leaf clumps a little further, the light copy beyond.
        if (dist < Math.min(MID_DIST, model.nearDist)) b = this.near[mi]!;
        else if (dist < model.nearDist) b = this.mid[mi] ?? this.near[mi]!;
        else if (dist < model.farDist && this.far[mi]) b = this.far[mi]!;
        else continue;
        if (!b) continue;
        const l = cell.layer[i]!;
        let g = 1;
        if (l >= 0) {
          const [lo, hi] = ranges[l]!;
          const fr = cell.grid[i * 2]!, fc = cell.grid[i * 2 + 1]!;
          const life = hi - lo < 1e-4 ? lo : this.field.sample(fr, fc, l);
          // Shade-lovers come earlier under the canopy.
          const thr = cell.shade[i] ? cell.thr[i]! - SHADE_HEAD_START * this.field.sample(fr, fc, TREE) : cell.thr[i]!;
          g = growthAt(life, thr, cell.wid[i]!);
        }
        if (g <= 0) continue;
        // Grows from a sprout; small things without a far mesh shrink away at the edge of their range.
        const e = 1 - (1 - g) ** 3;
        const lim = model.far ? model.farDist : model.nearDist;
        const fade = 1 - smooth(lim * 0.75, lim, dist);
        const size = (0.08 + 0.92 * e) * fade;
        if (size <= 0.01) continue;
        if (b.count >= b.cap) this.resizeBucket(b, b.cap * 2, b.mesh.geometry, b.mesh.material as THREE.Material, b.mesh.castShadow);
        const o = b.count * 16;
        const m = b.mesh.instanceMatrix.array as Float32Array;
        const q = i * 9;
        for (let k = 0; k < 3; k++) {
          m[o + k] = cell.basis[q + k]! * size;
          m[o + 4 + k] = cell.basis[q + 3 + k]! * size;
          m[o + 8 + k] = cell.basis[q + 6 + k]! * size;
        }
        m[o + 3] = m[o + 7] = m[o + 11] = 0;
        m[o + 12] = px;
        m[o + 13] = py;
        m[o + 14] = pz;
        m[o + 15] = 1;
        own.setRGB(cell.hue[i * 3]!, cell.hue[i * 3 + 1]!, cell.hue[i * 3 + 2]!);
        tint.copy(DRY).lerp(own, smooth(0.15, 0.85, g));
        (b.mesh.instanceColor!.array as Float32Array).set([tint.r, tint.g, tint.b], b.count * 3);
        b.count++;
        const ft = this.foot[mi]!;
        if (ft > 0 && dist < BLOB_DIST) this.blob(px, py, pz, q, cell.basis, ft * size, 1 - smooth(BLOB_DIST * 0.7, BLOB_DIST, dist));
      }
    }
    for (const b of [...this.near, ...this.mid, ...this.far, this.blobs]) {
      if (!b) continue;
      b.mesh.count = b.count;
      b.mesh.visible = b.count > 0;
      if (b.count > 0) {
        b.mesh.instanceMatrix.clearUpdateRanges();
        b.mesh.instanceMatrix.addUpdateRange(0, b.count * 16);
        b.mesh.instanceMatrix.needsUpdate = true;
        b.mesh.instanceColor!.clearUpdateRanges();
        b.mesh.instanceColor!.addUpdateRange(0, b.count * 3);
        b.mesh.instanceColor!.needsUpdate = true;
      }
    }
  }

  /** One contact-shadow disc: flat on the ground (the tree's own across axes and size, not its lean), as wide as its crown (r: footprint times growth). */
  private blob(px: number, py: number, pz: number, q: number, basis: Float32Array, r: number, k: number): void {
    const b = this.blobs;
    if (b.count >= b.cap) this.resizeBucket(b, b.cap * 2, b.mesh.geometry, b.mesh.material as THREE.Material, false);
    const m = b.mesh.instanceMatrix.array as Float32Array, o = b.count * 16;
    const rl = Math.hypot(px, py, pz);
    for (let i = 0; i < 3; i++) {
      m[o + i] = basis[q + i]! * r * 2;
      m[o + 8 + i] = basis[q + 6 + i]! * r * 2;
    }
    m.set([px / rl, py / rl, pz / rl], o + 4);
    m[o + 3] = m[o + 7] = m[o + 11] = 0;
    m.set([px + (px / rl) * 0.05, py + (py / rl) * 0.05, pz + (pz / rl) * 0.05, 1], o + 12);
    (b.mesh.instanceColor!.array as Float32Array).set([k, k, k], b.count * 3);
    b.count++;
  }

  // --- Sky -------------------------------------------------------------------------------------------

  private stars(): THREE.Points {
    const n = 2400;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const z = hash3(i, 1, 0) * 2 - 1, a = hash3(i, 2, 0) * Math.PI * 2, r = Math.sqrt(1 - z * z);
      const d = 400 * (0.9 + 0.1 * hash3(i, 3, 0));
      p.set([Math.cos(a) * r * d, z * d, Math.sin(a) * r * d], i * 3);
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    return new THREE.Points(g, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 1.1, sizeAttenuation: true, fog: false, transparent: true, opacity: 0.8 }));
  }

  /** A soft blue glow round the planet's edge, seen against space. */

}

/**
 * Atmospheric perspective (world generation plan, step 1): before land fades into the sky's haze it turns blue, so
 * each further ridge reads as its own paler, bluer layer. (Changes three's fog for the page; leaving the stage reloads it.)
 */
function layeredHaze(): void {
  THREE.ShaderChunk.fog_fragment = [
    '#ifdef USE_FOG',
    '  float air = smoothstep(fogNear * 0.7, fogFar * 0.75, vFogDepth);',
    '  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * vec3(0.6, 0.77, 1.08), air * 0.55);',
    '  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(fogNear, fogFar, vFogDepth));',
    '#endif',
  ].join('\n');
}

/** Contact shadows: which kinds get one, and how far from the camera they are drawn. */
const BLOB_KINDS: ReadonlySet<string> = new Set(['willow', 'baobab', 'pine', 'fir', 'oak', 'birch', 'blossom', 'palm', 'acacia', 'jungle', 'bush', 'cactus', 'broadleaf', 'cypress']);
const BLOB_DIST = 16;

/** A flat disc (in its x-z plane) whose corners carry darkness: full in the middle, none at the rim. */
function blobGeometry(): THREE.BufferGeometry {
  const n = 16, pos: number[] = [0, 0, 0], a: number[] = [1], idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    pos.push(Math.cos(t) * 0.55, 0, Math.sin(t) * 0.55, Math.cos(t), 0, Math.sin(t));
    a.push(0.45, 0);
  }
  for (let i = 0; i < n; i++) {
    const i0 = 1 + i * 2, i1 = 1 + ((i + 1) % n) * 2;
    idx.push(0, i1, i0, i0, i1, i1 + 1, i0, i1 + 1, i0 + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aDark', new THREE.Float32BufferAttribute(a, 1));
  g.setIndex(idx);
  return g;
}

/** Darkens what is beneath (multiply), never written to depth, pulled towards the camera so the ground does not hide it. */
function blobMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: 'attribute float aDark; varying float vD; void main() { vD = aDark * instanceColor.r; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float vD; void main() { float d = smoothstep(0.0, 1.0, vD); gl_FragColor = vec4(vec3(1.0 - 0.38 * d), 1.0); }',
    blending: THREE.MultiplyBlending,
    premultipliedAlpha: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8,
  });
}

/**
 * The ground's detail (polish plan C): a stylized set drawn in the shader from noise, in place of the photo textures it
 * had until 0.183.0: grass tufts, bare soil spots, soft moss, cracked mud, layered rock with lichen, dark volcanic rock,
 * fine sand with wind ripples and snow drifts. Laid over the vertex colours as brightness only, so biome colours stay.
 */
const GROUND_U = {
  /** The newest restoration ripple: its middle (unit) and radius; and how strong it shows. */
  uRip: { value: new THREE.Vector4(0, 1, 0, 0) },
  uRipK: { value: 0 },
  uWAxis: { value: new THREE.Vector3(...WIND_AXIS) },
  uR: { value: R },
  ...DEV,
};

function groundGrain(s: THREE.WebGLProgramParametersWithUniforms, hide: PatchUniforms): void {
  Object.assign(s.uniforms, GROUND_U, hide);
  const glsl = [
    'uniform vec3 uPatchC; uniform float uPatchCos; uniform vec4 uRip; uniform float uRipK;',
    'uniform float uR; uniform vec3 uWAxis; uniform float uTex; uniform float uEdge; uniform float uRock; uniform float uSand; uniform float uSnow; uniform float uStrata;',
    'varying vec3 vGN; varying vec4 vMat; varying float vVolc; varying vec3 vRock; varying vec3 vSand; varying vec4 vSurf;',
    // Height-based blend (polish plan C): a surface shows where its weight plus its own height pattern wins, so
    // edges follow pebbles, rock lumps and drifts rather than the triangles.
    'float hb(float w, float h) { return smoothstep(0.5 - uEdge, 0.5 + uEdge, w + (h - 0.5) * 0.6) * step(0.01, w); }',
    'float gDet = 1.0; float gFlat = 1.0;',
    'float gh(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }',
    'float gn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(mix(gh(i), gh(i + vec3(1,0,0)), f.x), mix(gh(i + vec3(0,1,0)), gh(i + vec3(1,1,0)), f.x), f.y),',
    '             mix(mix(gh(i + vec3(0,0,1)), gh(i + vec3(1,0,1)), f.x), mix(gh(i + vec3(0,1,1)), gh(i + vec3(1,1,1)), f.x), f.y), f.z); }',
    'float fb(vec3 p) { return gn(p) * 0.6 + gn(p * 2.7 + 1.7) * 0.4; }',
    // Cracks: distance between the two nearest random points (cell edges), small along a crack.
    'float crack(vec3 x) { vec3 i = floor(x), f = fract(x); float d1 = 8.0, d2 = 8.0;',
    '  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int k = -1; k <= 1; k++) {',
    '    vec3 b = vec3(float(k), float(y), float(z)); vec3 r = b + vec3(gh(i + b), gh(i + b + 11.3), gh(i + b + 23.7)) - f;',
    '    float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }',
    '  return sqrt(d2) - sqrt(d1); }',
  ].join('\n');
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vGN; attribute vec4 aMat; attribute float aVolc; varying vec4 vMat; varying float vVolc; attribute vec3 aRock; attribute vec3 aSand; attribute vec4 aSurf; varying vec3 vRock; varying vec3 vSand; varying vec4 vSurf;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGN = normalize(mat3(modelMatrix) * normal); vMat = aMat; vVolc = aVolc; vRock = aRock; vSand = aSand; vSurf = aSurf;');
  s.fragmentShader = s.fragmentShader
    .replace('void main() {', glsl + '\nvoid main() {\n  if (dot(normalize(vCloudP), uPatchC) > uPatchCos) discard;')
    .replace('#include <color_fragment>', [
      '#include <color_fragment>',
      '{',
      '  float vd = length(vViewPosition);',
      '  float near = 1.0 - smoothstep(9.0, 26.0, vd);',
      '  vec3 up = normalize(vCloudP);',
      '  vec3 n = normalize(vGN);',
      '  vec3 w = pow(abs(n), vec3(4.0)); w /= (w.x + w.y + w.z);',
      '  float h = length(vCloudP) - uR;',
      '  float flat_ = dot(n, up);',
      '  float hn = gn(vCloudP * 3.0 + 3.0) * 0.5 + gn(vCloudP * 11.0) * 0.5 + (flat_ - 0.85) * 1.5;',
      '  {',
      '    float hr = gn(vCloudP * 4.0 + 7.0) * 0.6 + gn(vCloudP * 13.0) * 0.4;',
      '    float hs = 1.0 - (gn(vCloudP * 9.0 + 2.0) * 0.6 + gn(vCloudP * 26.0) * 0.4);',
      '    diffuseColor.rgb = mix(diffuseColor.rgb, vRock * vSurf.w, hb(vSurf.x + uRock * step(0.01, vSurf.x), hr));',
      '    diffuseColor.rgb = mix(diffuseColor.rgb, vSand * vSurf.w, hb(vSurf.y + uSand * step(0.01, vSurf.y), hs));',
      '    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.94) * vSurf.w, hb(vSurf.z + uSnow * step(0.01, vSurf.z), hn));',
      '  }',
      '  float rockW = smoothstep(0.86, 0.68, flat_);',
      '  float sandW = (1.0 - smoothstep(0.04, 0.2, h)) * (1.0 - rockW);',
      '  vec3 P = vCloudP;',
      '  vec4 m = clamp(vMat, 0.0, 1.0);',
      // Grass: tufts over soft clumps, with small bare soil spots between.
      '  float g = (0.86 + 0.28 * smoothstep(0.35, 0.75, gn(P * 7.0) * 0.5 + gn(P * 19.0) * 0.5)) * (0.94 + 0.12 * fb(P * 1.8));',
      '  g = mix(g, 0.8 + 0.1 * gn(P * 23.0), smoothstep(0.64, 0.72, fb(P * 1.4)) * 0.7);',
      // Moss (wet) and cracked mud (dry) come in with a height blend too, not a fade.
      '  float moss = 0.9 + 0.2 * smoothstep(0.3, 0.7, fb(P * 4.0));',
      '  float mud = 1.05 - (m.x > 0.05 ? 0.28 * (1.0 - smoothstep(0.02, 0.07, crack(P * 4.5 + gn(P * 3.0) * 0.6))) : 0.0);',
      '  float gnd = mix(g, moss, hb(m.y * 0.8, fb(P * 3.0)));',
      '  gnd = mix(gnd, mud, hb(m.x * 0.75, 1.0 - fb(P * 2.0)));',
      '  float rk = 0.86 + 0.28 * fb(P * 2.2);',
      '  rk *= 1.0 + 0.16 * m.z * smoothstep(0.62, 0.7, gn(P * 6.0));',
      '  rk = mix(rk, 0.78 + 0.2 * gn(P * 5.0), clamp(vVolc, 0.0, 1.0));',
      // Rock faces (polish plan H): soft layers across the slope (bent by noise) and faint streaks running downhill.
      '  vec3 downhill = normalize(n - up * flat_ + vec3(1e-5));',
      '  vec3 across = normalize(cross(up, downhill) + vec3(1e-5));',
      '  float streak = gn(vec3(dot(P, across) * 26.0, h * 1.5, 0.0));',
      '  rk *= 0.94 + 0.08 * streak;',
      // (Owner 2026-12-16: no rock layering.)
      '  gFlat = flat_;',
      '  float sd = 1.0 + 0.08 * (gn(P * 24.0) - 0.5);',
      '  vec3 wd = normalize(cross(uWAxis, up) + vec3(1e-4));',
      '  sd *= 1.0 + 0.2 * m.x * sin(dot(P, wd) * 36.0 + gn(P * 2.0) * 5.0);',
      '  float det = mix(mix(gnd, rk, rockW), sd, sandW);',
      // Snow: soft drifts.
      '  det = mix(det, 0.95 + 0.08 * fb(P * 2.5), hb(vSurf.z + uSnow * step(0.01, vSurf.z), hn));',
      '  det = mix(1.0, det, (0.45 * near + 0.3 + 0.25 * rockW) * uTex);',
      // Wind ripples (world generation plan, step 3): fine ridges across the wind on snow, desert sand and dry soil.
      '  float ripW = max(clamp(vSurf.z, 0.0, 1.0), m.x * 0.85) * smoothstep(0.8, 0.95, flat_) * (1.0 - smoothstep(8.0, 18.0, vd));',
      '  if (ripW > 0.01) det *= 1.0 + ripW * 0.09 * sin(dot(P, wd) * 30.0 + gn(P * 1.7) * 7.0) * smoothstep(0.25, 0.7, gn(P * 0.9 + 4.0));',
      '  float gT = gn(P * 1.1) * 0.6 + gn(P * 4.0) * 0.4;',
      '  det *= 0.97 + 0.06 * gT;',
      // Fine grain right by the camera (blades, pebbles), so the closest ground is never smooth.
      '  det *= 1.0 + (0.1 + 0.1 * rockW) * (fb(P * 70.0) - 0.5) * (1.0 - smoothstep(2.0, 7.0, vd)) * min(1.0, uTex * 2.5);',
      '  gDet = det;',
      '  diffuseColor.rgb *= det;',
      // The ripple itself, a faint warm ring running over the ground.
      '  float ro = (acos(clamp(dot(up, uRip.xyz), -1.0, 1.0)) * uR - uRip.w) / 0.45;',
      '  diffuseColor.rgb *= 1.0 + uRipK * exp(-ro * ro) * vec3(0.3, 0.34, 0.16);',
      // Glints on snow and ice, close by.
      '  diffuseColor.rgb += step(0.993, gh(floor(vCloudP * 90.0))) * m.w * near * 0.7;',
      '}',
    ].join('\n'))
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec3 fn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); if (dot(fn, normal) < 0.0) fn = -fn; normal = normalize(mix(normal, fn, smoothstep(0.8, 0.55, gFlat))); }\n{ vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition); float hb = (gDet - 1.0) * 0.015 * (1.0 - smoothstep(8.0, 22.0, length(vViewPosition)));\nfloat bx = dFdx(hb), by = dFdy(hb); vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float det2 = dot(dx, r1);\nnormal = normalize(abs(det2) * normal - sign(det2) * (bx * r1 + by * r2)); }');
}

function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.2, 'rgba(255,255,255,0.7)');
  gr.addColorStop(0.5, 'rgba(255,255,255,0.18)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Life Progress (owner brief 2026-12-15, the stage's one piece of UI): a leaf, the words, a bar and a
 * percentage, top left, quiet. Once the target is reached it says how to see the whole planet.
 */
class LifeUi {
  private readonly box = document.createElement('div');
  private readonly bar = document.createElement('div');
  private readonly pct = document.createElement('span');
  private readonly note = document.createElement('div');
  private shown = -1;

  constructor(root: HTMLElement) {
    const font = 'font-family:system-ui,"Segoe UI",sans-serif;color:#f4f1e6;text-shadow:0 1px 3px rgba(0,0,0,0.55)';
    this.box.style.cssText = `position:absolute;left:22px;top:20px;width:220px;padding:10px 14px 12px;border-radius:12px;background:rgba(10,18,28,0.32);backdrop-filter:blur(4px);pointer-events:none;${font};transition:opacity 1.2s`;
    const head = document.createElement('div');
    head.style.cssText = 'display:flex;align-items:center;gap:8px;font-size:13px;letter-spacing:0.04em';
    head.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19c0-8 6-14 15-14 0 9-6 15-14 15" fill="none" stroke="#cfe8a0" stroke-width="2" stroke-linecap="round"/><path d="M5 19 13 11" stroke="#cfe8a0" stroke-width="2" stroke-linecap="round"/></svg><span style="flex:1">Life Progress</span>';
    head.appendChild(this.pct);
    this.pct.style.cssText = 'font-variant-numeric:tabular-nums;font-size:13px';
    const track = document.createElement('div');
    track.style.cssText = 'position:relative;margin-top:8px;height:6px;border-radius:3px;background:rgba(255,255,255,0.18)';
    this.bar.style.cssText = 'height:100%;width:0;border-radius:3px;background:linear-gradient(90deg,#9cc95a,#e9d88a)';
    // The target: a thin mark on the track.
    const mark = document.createElement('div');
    mark.style.cssText = `position:absolute;left:${ECO.target * 100}%;top:-2px;width:2px;height:10px;background:rgba(255,255,255,0.7)`;
    track.append(this.bar, mark);
    this.note.style.cssText = 'margin-top:8px;font-size:12px;opacity:0;transition:opacity 1.5s';
    this.note.textContent = 'Life restored.';
    this.box.append(head, track, this.note);
    root.append(this.box);
  }

  show(progress: number): void {
    const p = Math.floor(progress * 100);
    if (p === this.shown) return;
    this.shown = p;
    this.bar.style.width = `${Math.min(100, progress * 100)}%`;
    this.pct.textContent = `${p}%`;
    this.note.style.opacity = progress >= ECO.target ? '0.9' : '0';
  }
}

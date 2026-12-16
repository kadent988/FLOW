/**
 * BREATHE demo (owner 2026-12-15, with concept art and a visual brief): a low-poly planet in space with
 * mountains, rivers, lakes, coasts and climates (ice, cold, temperate, dry, tropic), bare at first. Sunlight
 * falls through soft god rays onto the place under the cursor; there it really lights the ground (a spot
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
import { COVER, ECO, gridPos, growthAt, layerOf, LifeField, SHADE_HEAD_START, SHADE_LOVING, sproutOf, TREE } from './Ecology.js';
import { Post } from './Post.js';
import { Wildlife } from './Wildlife.js';
import { DAY, daylight, daylightAt, moonDir, sunDir, Weather, type Daylight, type WeatherHere } from './Sky.js';
import { BIOMES, cellCentre, cellOf, fallCourse, GRID, groundAt, hash3, scatterCell, smooth, snowLine, surfaceOf, WORLD, type Biome, type Surface, type Weights } from './World.js';

const R = WORLD.radius;
/**
 * The camera (owner's world plan, phase 1): low over the land, set back behind the divine light and looking across
 * the surface, so the planet's curve and horizon sit in the upper part of the screen and the lit place in the lower
 * third. Its height over the surface, how far it sits back, and how far past the light it looks (all times the zoom).
 */
const ALT = 2.2;
const BACK = 3.0;
const AHEAD = 1.0;
/** Least clearance over the ground right under the camera (so hills behind never cut through the view). */
const CLEAR = 0.9;
/** Scroll zoom between limits (never close enough to inspect single plants). */
const ZOOM = { min: 1.175, max: 1.9, step: 0.12 };
/** The cloud layer's base over sea level (rain and snow start there). */
const CLOUD_H = CLOUDS.base;
/**
 * The divine light (the player's light, not the sun): where it shines from, in the camera's frame. It is fixed to the
 * view (high, ahead and a little left), so its rays always fall the same way whatever the time of day.
 */
const DIVINE = { up: 1.0, ahead: 0.3, left: 0.35 };
/** The ending: seconds rising out to space, then when its card shows. */
const ENDING_RISE = 7;
const ENDING_CARD = 6;
/** Ground vertices recoloured from the life field per frame (all of them every few frames). */
const GROUND_CHUNK = 25000;
/** Turning towards the lit place: rate per second, the still zone round the middle (radians), top speed. */
const FOLLOW = 1.4;
const STILL = 0.02;
const MAX_TURN = 0.5;
/** The farthest the light is steered from the middle of the view (world units): the low camera sees far, and a pointer near the horizon must not fling it there. */
const REACH = 3.5;
/** BREATHE's handling (owner: drag like ORIGIN, precise short moves, not heavy). Defaults: 1060, 18000, 90, 0, 32, 0.6. */
const STEER = { maxSpeed: 580, acceleration: 5000, arriveRadius: 180, drag: 0.65, turnRate: 12, precision: 0.75 };
/** Handling units per world unit (at zoom 1, per 1000 px of screen): higher = the light moves shorter distances. */
const STEER_SCALE = 140;
/** The planet's mesh detail (icosahedron subdivisions); tries per square unit when scattering life. */
const DETAIL = 200;
const PER_AREA = 160;
/** Cells made per frame as the camera travels (each a fraction of a millisecond). */
const CELL_BUDGET = 10;
/** Plants nearer than this (world units from the camera, which hovers about 9-10 from the lit place) get full detail. */
const MID_DIST = 10.5;
/** Rain and snow drops kept falling round the view. */
/** Ground colder than this gets snow instead of rain. */
const SNOW_COLD = 0.2;
const RAIN = 1400;
const SNOW = 800;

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
  alpine: { bare: col(0x8f8a86), b: 0.4, alive: col(0x6f8458), a: 0.5 },
  temperate: { bare: col(0xb08c78), b: 0, alive: col(0x77a243), a: 0 },
  rainforest: { bare: col(0x7a5238), b: 0.35, alive: col(0x2f8a36), a: 0.6 },
  savanna: { bare: col(0xd0a05e), b: 0.5, alive: col(0xd9b95a), a: 0.75 },
  desert: { bare: col(0xe0a870), b: 0.85, alive: col(0xd8b078), a: 0.9 },
  wetland: { bare: col(0x4f4030), b: 0.6, alive: col(0x5d7f3e), a: 0.5 },
  mediterranean: { bare: col(0xc9a77c), b: 0.55, alive: col(0x9aab5c), a: 0.7 },
  coral: { bare: col(0xe8d6ac), b: 0.85, alive: col(0x7fb35a), a: 0.4 },
};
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
  private camGround = 0;
  /** Where the light falls (unit direction and point), and the direction towards the sun. */
  private readonly spotDir = new THREE.Vector3(0, 1, 0);
  private readonly spot = new THREE.Vector3(0, R, 0);
  /** Unit vector from the lit place towards the divine light's source (see DIVINE). */
  private readonly divine = new THREE.Vector3(0, 1, 0);
  private camLift = 0;

  // The ground: per vertex its direction, life, and colours when bare and when alive.
  private readonly ground: THREE.Object3D;
  /** The ground's colour buffer (shared by all its chunks) and every ground and water chunk, for horizon culling. */
  private readonly groundColour: THREE.BufferAttribute;
  private readonly chunks: Chunk[] = [];
  private readonly gDir: Float32Array;
  private readonly gGrid: Float32Array;
  private groundNext = 0;
  /** The planet's life (Ecology.ts), how much the sunlight is held (0..1), the zoom, the ending's clock. */
  private readonly field: LifeField;
  private boost = 0;
  private zoom = 1.3;
  private zoomTo = 1.3;
  private ending = -1;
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
  private readonly mid: (Bucket | null)[] = [];
  private budget = 0;

  private readonly sunLight = new THREE.DirectionalLight(0xfff0d8, 2.2);
  private readonly hemi = new THREE.HemisphereLight(0xc4dcff, 0x6a5440, 1.35);
  /** The sunlight on the cursor's place: real light, warm, with a soft edge. */
  private readonly pool = new THREE.SpotLight(0xffe0b0, 1.2, 0, 0.2, 1, 0);
  private readonly rays: THREE.Mesh;
  private readonly spotGlow: THREE.Sprite;
  private readonly motes: THREE.Points;
  /** Dust motes: each has its own place in the world (pos, drift), an age and a life, so old ones stay where they were. */
  private readonly motePos: Float32Array;
  private readonly moteVel: Float32Array;
  private readonly moteAge: Float32Array;
  private moteSpawn = 0;
  /** Rays left behind where the cursor was: they dissolve slowly. */
  private readonly ghosts: THREE.Mesh[] = [];
  private readonly ghostAge = new Float32Array(10).fill(99);
  private readonly ghostStr = new Float32Array(10);
  private ghostNext = 0;
  private readonly lastDrop = new THREE.Vector3(0, 99, 0);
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
    this.post.overlay = (r, cam, main) => this.cloudPass.draw(r, cam as THREE.PerspectiveCamera, main.depthTexture!, main);
    this.input = new MouseInput(this.canvas);
    // Keep the mouse in the window (owner: it slipped onto the second monitor): captured on a click, as in the game.
    this.input.lockPointer = true;
    // The shared handling, with some of ORIGIN's drag back: halfway between the default and 0.151.1's too-heavy set,
    // and precise for small moves (precision kept high).
    this.handling = new HandlingModel(0, 0, STEER);

    this.scene.background = new THREE.Color(0x070b18);
    this.scene.fog = new THREE.Fog(0xaccbe8, 16, 38);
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
    this.gDir = g.dirs;
    this.gGrid = g.grid;
    this.gTemp = g.temp;
    this.gSnow = new Float32Array(g.temp.length);
    this.field = new LifeField(g.weight, g.moist, g.fert);
    this.bare = g.bare;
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
    }

    // Start over open temperate country near woods.
    for (let i = 0; i < 4000; i++) {
      const z = 1 - (2 * (i + 0.5)) / 4000, a = i * 2.399963, r = Math.sqrt(1 - z * z);
      const gr = groundAt(Math.cos(a) * r, z, Math.sin(a) * r);
      if (gr.w.temperate < 0.7 || gr.h < 0.15 || gr.h > 0.6 || gr.forest < 0.55) continue;
      const sd = new THREE.Vector3(Math.cos(a) * r, z, Math.sin(a) * r);
      // Gentle country all round (no peaks or sea within view), so the first view is calm.
      let calm = true;
      for (let k = 0; k < 8 && calm; k++) {
        const e = 0.1, ang = (k / 8) * Math.PI * 2;
        const n = sd.clone().add(new THREE.Vector3(Math.cos(ang) * e, Math.sin(ang) * e, Math.cos(ang * 2) * e)).normalize();
        const hh = groundAt(n.x, n.y, n.z).h;
        calm = hh > 0.05 && hh < 0.8;
      }
      if (!calm) continue;
      const q = new THREE.Quaternion().setFromUnitVectors(this.camDir, sd);
      this.camDir.copy(sd);
      this.camUp.applyQuaternion(q).addScaledVector(sd, -this.camUp.dot(sd)).normalize();
      this.spotDir.copy(sd);
      break;
    }


    // The god rays, the halo where they land, and dust in the light.
    this.rays = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 1.25, 1, 48, 1, true).translate(0, 0.5, 0), raysMaterial(this.time));
    this.rays.frustumCulled = false;
    const soft = glowTexture();
    this.spotGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: 0xffd890, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.3, fog: false }));
    this.spotGlow.scale.setScalar(4);
    this.scene.add(this.rays, this.spotGlow);
    this.sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: 0xfff2e0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.9, fog: false }));
    this.sunDisc.scale.setScalar(26);
    this.moonDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: 0xdfe6ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, fog: false }));
    this.moonDisc.scale.setScalar(12);
    this.scene.add(this.sunDisc, this.moonDisc);
    const mn = 220;
    this.motePos = new Float32Array(mn * 3);
    this.moteVel = new Float32Array(mn * 3);
    this.moteAge = new Float32Array(mn).fill(99);
    const mg = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(mn * 3), 3));
    mg.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(mn * 3), 3));
    this.motes = new THREE.Points(mg, new THREE.PointsMaterial({ map: soft, size: 0.07, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    for (let i = 0; i < 10; i++) {
      const g = new THREE.Mesh(this.rays.geometry, raysMaterial(this.time));
      g.frustumCulled = false;
      g.visible = false;
      this.ghosts.push(g);
      this.scene.add(g);
    }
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
    this.wild = new Wildlife(this.scene, R, this.time);

    // Make the first view's cells now, so the planet opens complete.
    this.placeCamera(0);
    this.budget = Infinity;
    this.drawLife();
  }

  open(): void {
    document.body.appendChild(this.root);
    window.addEventListener('resize', this.resize);
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    this.root.addEventListener('click', this.onClick);
    this.resize();
    this.last = performance.now();
    const loop = (now: number): void => {
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      this.step(dt);
      const p = this.spot.clone().project(this.camera);
      this.post.render(this.scene, this.camera, p.y * 0.5 + 0.5);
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
    // Esc leaves for the title (the demo keeps nothing).
    if (e.key === 'Escape') window.location.href = window.location.pathname;
  };

  /** Scroll zooms between limits; once life is restored, scrolling out past the farthest begins the ending. */
  private readonly onWheel = (e: WheelEvent): void => {
    if (this.ending >= 0) return;
    const out = e.deltaY > 0;
    if (out && this.zoomTo >= ZOOM.max && this.field.progress() >= ECO.target) {
      this.ending = 0;
      return;
    }
    // By how far the wheel turned (a notch is about 100), so touchpads' small steps zoom smoothly too.
    const turn = Math.max(-300, Math.min(300, e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY));
    this.zoomTo = Math.max(ZOOM.min, Math.min(ZOOM.max, this.zoomTo * Math.exp(turn * ZOOM.step * 0.01)));
  };

  private readonly onClick = (): void => {
    // After the ending's card, a click goes to the title.
    if (this.ending > ENDING_CARD) window.location.href = window.location.pathname;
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

  private step(dt: number): void {
    this.time.value += dt;
    this.zoom += (this.zoomTo - this.zoom) * Math.min(1, dt * 4);
    if (this.ending >= 0) {
      this.ending += dt;
      this.ui.end(this.ending);
    }
    this.placeCamera(dt);
    if (this.ending < 0) {
      this.steerSpot(dt);
      this.followSpot(dt);
    }
    this.placeCamera(0);
    cullChunks(this.chunks, this.camera.position, R);
    this.stepSky(dt);
    this.wild.update(this.time.value, this.light.day, this.field, this.camera.position);
    this.placeSun();
    const held = this.ending < 0 && (this.input.buttons & 1) !== 0;
    this.boost += ((held ? 1 : 0) - this.boost) * Math.min(1, dt * 5);
    this.field.step(dt, [this.spotDir.x, this.spotDir.y, this.spotDir.z], 1 + (ECO.boost - 1) * this.boost);
    this.stepGround();
    this.ui.show(this.field.progress(), this.ending >= 0);
    this.fpsFrames++;
    const now = performance.now();
    if (now - this.fpsSince > 500) {
      this.fps.textContent = `${Math.round((this.fpsFrames * 1000) / (now - this.fpsSince))} FPS`;
      this.fpsFrames = 0;
      this.fpsSince = now;
    }
    this.budget = CELL_BUDGET;
    this.drawLife();
    // The clouds: the wind turns the field, the fronts shape it, the real sun lights it and casts its shadows.
    this.wind.update(dt, this.weather.fronts, this.here.storm, this.shade);
    packFronts(this.shade, this.weather.fronts);
    this.shade.uCSun.value.copy(this.sun);
    this.cloudPass.haze.copy((this.scene.fog as THREE.Fog).color);
    this.cloudPass.gloom += (Math.max(this.here.rain * 0.35, this.here.storm * 0.5) - this.cloudPass.gloom) * Math.min(1, dt * 0.5);
    this.stepFall(dt);
  }

  // --- Camera and sunlight ---------------------------------------------------------------------------

  /** The camera low over camDir, set back along camUp, looking across the land a little past the light (damped, lifted over high ground). */
  private placeCamera(dt: number): void {
    // The highest ground under the view's middle and a little ahead of it, so the low camera rises over hills it looks at.
    let under = 0;
    for (const s of [0, 1, 2]) {
      const p = this.camDir.clone().multiplyScalar(R).addScaledVector(this.camUp, s * this.zoom).normalize();
      under = Math.max(under, groundAt(p.x, p.y, p.z).h * (1 - s * 0.15));
    }
    this.camGround += (under - this.camGround) * Math.min(1, dt * 1.5);
    // Ground under the camera itself (it sits back from camDir): lift it gently if a hill there would come too close.
    const back = this.camDir.clone().multiplyScalar(R).addScaledVector(this.camUp, -BACK * this.zoom).normalize();
    const behind = Math.max(0, groundAt(back.x, back.y, back.z).h);
    const need = Math.max(0, behind + CLEAR - (ALT * this.zoom + this.camGround * 0.9));
    this.camLift += (need - this.camLift) * Math.min(1, dt * 2);
    const c = this.camera;
    c.up.copy(this.camDir);
    // The ending rises straight out to space, turning to face the whole planet.
    const rise = this.ending < 0 ? 0 : smooth(0, ENDING_RISE, this.ending);
    const z = this.zoom;
    c.position.copy(this.camDir).multiplyScalar(R + ALT * z + this.camGround * 0.9 + this.camLift + rise * rise * 70).addScaledVector(this.camUp, -BACK * z * (1 - rise));
    const look = this.camDir.clone().multiplyScalar(R + this.camGround * 0.5).addScaledVector(this.camUp, AHEAD * z);
    c.lookAt(look.multiplyScalar(1 - smooth(0, 1, rise * 1.5)));
    // Haze grows with distance, so near and far views keep the same depth (none from space).
    const dist = c.position.distanceTo(this.spot);
    const fog = this.scene.fog as THREE.Fog;
    // Fog banks and heavy weather draw the haze in close.
    const thick = Math.max(this.here.fog, this.here.rain * 0.15);
    fog.near = dist * 1.7 * (1 - 0.8 * thick) + rise * 200;
    fog.far = dist * 3.9 * (1 - 0.55 * thick) + rise * 400;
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
    // Off the planet: the nearest point of its edge.
    const hit = disc > 0 && -b - Math.sqrt(disc) > 0 ? o.clone().addScaledVector(d, -b - Math.sqrt(disc)) : o.clone().addScaledVector(d, -b);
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
    // Holding the mouse gathers the light: a little brighter on the ground, a fuller shimmer.
    const k = this.ending < 0 ? this.boost : 0;
    // A little dimmer at night, never gone.
    const fade = (this.ending < 0 ? 1 : 1 - smooth(0, 1.5, this.ending)) * (0.75 + 0.25 * L.day);
    // No bright pool of light on the ground: just a faint warmth, the rays, the small halo and the dust.
    this.pool.intensity = (0.4 + 0.5 * k) * fade;
    const rayStr = (0.085 + 0.1 * k) * fade;
    (this.rays.material as THREE.ShaderMaterial).uniforms.uStrength!.value = rayStr;
    this.spotGlow.material.opacity = (0.07 + 0.05 * k) * fade;
    this.spotGlow.scale.setScalar(3 + 0.6 * k);
    this.pool.target.position.copy(from);
    this.pool.target.updateMatrixWorld();

    // God rays: a wide faint shaft from the place towards the sun.
    this.rays.position.copy(from);
    this.rays.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), this.divine);
    this.rays.scale.set(1, 40, 1);
    (this.rays.material as THREE.ShaderMaterial).uniforms.uFloor!.value = from.length();
    const dt = Math.min(0.1, Math.max(0, this.time.value - this.prevT));
    this.prevT = this.time.value;
    // Where the cursor has been, a ray stays and dissolves (a new one every so often along the path).
    if (from.distanceTo(this.lastDrop) > 0.5) {
      const g = this.ghosts[this.ghostNext]!;
      g.position.copy(this.rays.position);
      g.quaternion.copy(this.rays.quaternion);
      g.scale.copy(this.rays.scale);
      (g.material as THREE.ShaderMaterial).uniforms.uFloor!.value = from.length();
      this.ghostAge[this.ghostNext] = 0;
      this.ghostStr[this.ghostNext] = rayStr * 0.45;
      this.ghostNext = (this.ghostNext + 1) % this.ghosts.length;
      this.lastDrop.copy(from);
    }
    this.ghosts.forEach((g, i) => {
      this.ghostAge[i]! += dt;
      const u = Math.max(0, 1 - this.ghostAge[i]! / 3.5);
      g.visible = u > 0;
      (g.material as THREE.ShaderMaterial).uniforms.uStrength!.value = this.ghostStr[i]! * u * u;
    });
    const lift = this.spotDir.clone().multiplyScalar(0.08);
    this.spotGlow.position.copy(from).add(lift);
    // Dust in the light: each mote is born in the shaft where the cursor is, then drifts on its own and fades, so the
    // cursor leaves a trail of it behind (the colour is its brightness).
    const pos = this.motes.geometry.attributes.position as THREE.BufferAttribute;
    const col = this.motes.geometry.attributes.color as THREE.BufferAttribute;
    const side = new THREE.Vector3().crossVectors(this.divine, this.spotDir).normalize();
    const side2 = new THREE.Vector3().crossVectors(this.divine, side).normalize();
    const n = pos.count;
    this.moteSpawn += dt * 55 * (1 + k) * fade;
    for (let i = 0; i < n; i++) {
      if (this.moteAge[i]! >= 4 && this.moteSpawn >= 1) {
        this.moteSpawn -= 1;
        const along = Math.pow(Math.random(), 2) * 12;
        const a = Math.random() * Math.PI * 2, rad = (1.25 + along * 0.05) * Math.sqrt(Math.random());
        const ca = Math.cos(a) * rad, sa = Math.sin(a) * rad;
        for (let c = 0; c < 3; c++) {
          this.motePos[i * 3 + c] = from.getComponent(c) + this.divine.getComponent(c) * along + side.getComponent(c) * ca + side2.getComponent(c) * sa;
          this.moteVel[i * 3 + c] = (Math.random() - 0.5) * 0.12 - this.divine.getComponent(c) * 0.08;
        }
        this.moteAge[i] = 0;
      }
      const age = (this.moteAge[i]! += dt);
      const life = age < 4 ? Math.min(1, age / 0.5) * Math.pow(1 - age / 4, 1.5) : 0;
      for (let c = 0; c < 3; c++) this.motePos[i * 3 + c]! += this.moteVel[i * 3 + c]! * dt;
      pos.setXYZ(i, this.motePos[i * 3]!, this.motePos[i * 3 + 1]!, this.motePos[i * 3 + 2]!);
      const b = life * (0.5 + 0.35 * k);
      col.setXYZ(i, 1 * b, 0.9 * b, 0.69 * b);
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
    if (this.here.storm > 0.25 && this.ending < 0 && Math.random() < dt * 0.45 * this.here.storm) {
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

  private buildGround(): { mesh: THREE.Object3D; colour: THREE.BufferAttribute; dirs: Float32Array; bare: Float32Array; alive: Float32Array; lives: Uint8Array; weight: Float32Array; grid: Float32Array; moist: Float32Array; fert: Float32Array; temp: Float32Array } {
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
    const water = waterSurface(dirs, index, hs, levels, rivers, R, this.time, this.seaSky, this.shade);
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
    const pick = (list: THREE.Color[], i: number, salt: number): THREE.Color => {
      const k = hash3(Math.round(dirs[i * 3]! * 500), Math.round(dirs[i * 3 + 1]! * 500), Math.round(dirs[i * 3 + 2]! * 500), salt) * (list.length - 1);
      return list[Math.floor(k)]!.clone().lerp(list[Math.min(list.length - 1, Math.floor(k) + 1)]!, k - Math.floor(k));
    };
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
        const blue = Math.min(1, smooth(0.2, 0.12, h) * 0.8 + smooth(0.15, 0.4, jit + 0.2) * 0.35);
        b = a = col(0xe9f2f7).lerp(col(0x8fbfd6), blue).multiplyScalar(0.95 + jit * 0.06);
      } else {
        // Land: soil and grass, blended gradually (world plan phase 5) toward rock on steep or high mountain ground,
        // sand at the shore and snow up high, by weights rather than hard borders between surfaces.
        const st = Math.min(1, slope * 2.2);
        const rockW = Math.max(smooth(0.3, 0.55, st), smooth(0.25, 0.45, mountains[i]!) * smooth(WORLD.rock - 0.25, WORLD.rock + 0.25, h + jit * 0.4));
        const sandW = (1 - smooth(0.03, 0.12, h + jit * 0.04)) * (1 - rockW);
        // Snow by the place's own snow line (lower where cold), and not on steep faces.
        // (and patchy snow on the cold tundra round the ice caps, thickening toward the ice, so the land fades into it).
        const snowW = Math.max(smooth(line - 0.15, line + 0.25, h + jit * 0.3), smooth(0.2, 0.04, temps[i]! + jit * 0.08) * 0.85) * (1 - smooth(0.3, 0.55, st) * 0.85);
        // Scree: pale gravel on the middling slopes under mountain faces.
        const screeW = smooth(0.18, 0.32, st) * (1 - smooth(0.42, 0.58, st)) * smooth(0.08, 0.3, mountains[i]!) * (1 - rockW) * 0.8;
        b = pick(PALETTE.dirt, i, 2).multiplyScalar(1 - cTint.r).add(cBare);
        // Woods darker, meadows lighter; a little yellower on the hills; then the climate's own green.
        a = pick(PALETTE.grass, i, 4)
          .lerp(PALETTE.grass[1]!.clone().multiplyScalar(0.8), smooth(0.45, 0.7, forests[i]!))
          .lerp(col(0xa3b45a), smooth(0.4, 1.4, h) * 0.3)
          .multiplyScalar(1 - cTint.g)
          .add(cAlive);
        // Rock: warm sandstone in dry lands, grey elsewhere, banded in strata up a cliff.
        const rock = pick(PALETTE.rock, i, 1).lerp(col(0xb5835c), Math.min(0.75, wb.desert * 0.75 + wb.savanna * 0.35 + wb.mediterranean * 0.25)).multiplyScalar(0.9 + 0.1 * Math.sin(h * 26 + jit * 1.5));
        const rockAlive = rock.clone().lerp(PALETTE.grass[1]!, h < WORLD.rock ? 0.2 * (1 - wb.desert) : 0);
        const sand = PALETTE.sand.clone().multiplyScalar(0.95 + jit * 0.1);
        const sandAlive = sand.clone().lerp(PALETTE.grass[0]!, 0.12 * (1 - wb.desert - wb.savanna));
        const snow = PALETTE.snow.clone().multiplyScalar(0.96 + jit * 0.06);
        // (Terrain brief, materials.) Damp ground: darker, richer soil and lusher grass by rivers and in wet
        // lowlands. Bare earth showing through the grass on middling slopes, where soil is thin.
        const wetW = Math.max(banks[i]!, smooth(0.6, 0.9, moists[i]!) * (1 - smooth(0.15, 0.45, h))) * (1 - rockW) * (1 - sandW * 0.7);
        b.multiplyScalar(1 - 0.22 * wetW);
        a.lerp(PALETTE.grass[1]!.clone().multiplyScalar(0.85), wetW * 0.35);
        const earthW = smooth(0.12, 0.28, st) * (1 - rockW) * (1 - wetW) * 0.4 * (0.6 + jit);
        a.lerp(b, earthW);
        const scree = rock.clone().lerp(col(0xb4aca2), 0.4);
        b.lerp(scree, screeW).lerp(rock, rockW).lerp(sand, sandW).lerp(snow, snowW);
        a.lerp(scree, screeW * 0.7).lerp(rockAlive, rockW).lerp(sandAlive, sandW).lerp(snow, snowW);
        if (s !== 'snow') lives[i] = 1;
      }
      const hollow = nCount[i] ? nSum[i]! / nCount[i]! - h : 0;
      const shade = 1 - Math.max(-0.1, Math.min(0.22, hollow * 1.6));
      b.multiplyScalar(shade);
      if (a !== b) a.multiplyScalar(shade);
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
      groundGrain(s);
    };
    // Drawn in chunks that share these buffers, so only the ground in view (and this side of the planet) is drawn.
    const colour = geo.attributes.color as THREE.BufferAttribute;
    const split = chunked({ position: geo.attributes.position as THREE.BufferAttribute, normal: nor, color: colour }, index, dirs, hs, groundMat, true);
    this.chunks.push(...split.chunks);
    return { mesh: split.group, colour, dirs: new Float32Array(dirs), bare, alive, lives, weight, grid, moist, fert, temp: temps };
  }

  /** The ground takes its colour from the life field: bare earth turns to grass as life comes (a chunk a frame). */
  private stepGround(): void {
    const attr = this.groundColour;
    const arr = attr.array as Float32Array;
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
      const white = smooth(0.1, 0.7, s) * 0.85;
      for (let c = 0; c < 3; c++) {
        const base = this.bare[i * 3 + c]! + (this.alive[i * 3 + c]! - this.bare[i * 3 + c]!) * e;
        arr[i * 3 + c] = base + (0.93 - base) * white;
      }
    }
    attr.clearUpdateRanges();
    attr.addUpdateRange(this.groundNext * 3, (end - this.groundNext) * 3);
    attr.needsUpdate = true;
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
    for (const b of [...this.near, ...this.mid, ...this.far]) if (b) b.count = 0;
    const cam = this.camera.position;
    const camLen = cam.length();
    const cx = cam.x / camLen, cy = cam.y / camLen, cz = cam.z / camLen;
    // Past the horizon from the camera (a little margin for mountains and cell size).
    // (Peaks up to about 3 high stand above the horizon from further away: their plants must be there too.)
    const horizon = Math.cos(Math.acos(R / camLen) + Math.acos(R / (R + 3)) + 0.05);
    this.frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
    const sphere = new THREE.Sphere(new THREE.Vector3(), (Math.PI / GRID.rows) * R * 0.8 + 3);
    // Beyond the fog's far edge everything is hazed away, so nothing past it is drawn.
    const cutoff = Math.min(40, (this.scene.fog as THREE.Fog).far + 1.5);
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
        const dist = Math.hypot(px - cam.x, py - cam.y, pz - cam.z);
        if (dist > cutoff) continue;
        const mi = cell.model[i]!;
        const model = this.models[mi]!;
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
      }
    }
    for (const b of [...this.near, ...this.mid, ...this.far]) {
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
 * God rays: a faint widening shaft, streaked into separate beams that drift slowly; strongest a little above
 * the ground and fading towards the sun, and softest at its edges, so it reads as light in the air.
 */
function raysMaterial(time: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: time, uColor: { value: new THREE.Color(0xffd590) }, uStrength: { value: 0.16 }, uFloor: { value: 0 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vL; varying float vR;\nvoid main() { vL = position; vR = length((modelMatrix * vec4(position, 1.0)).xyz); vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: [
      'uniform float uTime; uniform vec3 uColor; uniform float uStrength; uniform float uFloor; varying vec3 vN; varying vec3 vV; varying vec3 vL; varying float vR;',
      'void main() {',
      '  float edge = pow(abs(dot(vN, vV)), 1.6);',
      '  float ang = atan(vL.z, vL.x);',
      '  float s = 0.5 + 0.5 * sin(ang * 5.0 + uTime * 0.21) * sin(ang * 9.0 - uTime * 0.13 + 1.7);',
      '  s = 0.35 + 0.65 * smoothstep(0.2, 0.9, s);',
      '  float d = vL.y * 40.0;',
      '  float along = smoothstep(0.0, 3.0, d) * exp(-d / 3.0) * (1.0 - smoothstep(3.5, 7.0, d));',
      // (Owner: no line where the shaft meets the ground.) Faded by height over the ground it lands on, so on a slope
      // the cone's wall fades out before it reaches the hillside.
      '  along *= smoothstep(0.15, 1.8, vR - uFloor);',
      '  gl_FragColor = vec4(uColor * edge * s * along * uStrength, 1.0);',
      '}',
    ].join('\n'),
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
}

/**
 * The ground's detail: real photo textures (Poly Haven, CC0, assets/textures: grass and soil, rock, sand) projected from
 * three sides onto the sphere, laid over the vertex colours as brightness detail only (so the biome colours stay as they
 * are), rock on steep slopes and sand by the shore, plus a little noise to break up repeats. Subtle, and faded with distance.
 */
const GROUND_U = {
  tGround: { value: null as THREE.Texture | null },
  tRock: { value: null as THREE.Texture | null },
  tSand: { value: null as THREE.Texture | null },
  /** Each texture's mean brightness (linear), so only its detail is added. */
  uAvg: { value: new THREE.Vector3(0.4, 0.4, 0.4) },
  uR: { value: R },
  /** 0 until all three have loaded (an unloaded one would read black). */
  uReady: { value: 0 },
};
let texturesLoaded = 0;
let texturesLoading = false;
function loadGroundTextures(): void {
  if (texturesLoading) return;
  texturesLoading = true;
  const loader = new THREE.TextureLoader();
  (['ground', 'rock', 'sand'] as const).forEach((k, i) => {
    loader.load(`assets/textures/${k}.jpg`, (tex) => {
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      const c = document.createElement('canvas');
      c.width = c.height = 1;
      const g = c.getContext('2d')!;
      g.drawImage(tex.image as CanvasImageSource, 0, 0, 1, 1);
      const d = g.getImageData(0, 0, 1, 1).data;
      const l = (0.2126 * d[0]! + 0.7152 * d[1]! + 0.0722 * d[2]!) / 255;
      GROUND_U.uAvg.value.setComponent(i, Math.max(0.05, Math.pow(l, 2.2)));
      (k === 'ground' ? GROUND_U.tGround : k === 'rock' ? GROUND_U.tRock : GROUND_U.tSand).value = tex;
      if (++texturesLoaded === 3) GROUND_U.uReady.value = 1;
    });
  });
}

function groundGrain(s: THREE.WebGLProgramParametersWithUniforms): void {
  loadGroundTextures();
  Object.assign(s.uniforms, GROUND_U);
  const glsl = [
    'uniform sampler2D tGround; uniform sampler2D tRock; uniform sampler2D tSand; uniform vec3 uAvg; uniform float uR; uniform float uReady;',
    'varying vec3 vGN;',
    'float gDet = 1.0;',
    'float gh(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }',
    'float gn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(mix(gh(i), gh(i + vec3(1,0,0)), f.x), mix(gh(i + vec3(0,1,0)), gh(i + vec3(1,1,0)), f.x), f.y),',
    '             mix(mix(gh(i + vec3(0,0,1)), gh(i + vec3(1,0,1)), f.x), mix(gh(i + vec3(0,1,1)), gh(i + vec3(1,1,1)), f.x), f.y), f.z); }',
    // Brightness of a texture projected along the three axes, blended by the surface's facing.
    'float lumTri(sampler2D t, vec3 p, vec3 w) {',
    '  vec3 c0 = texture2D(t, p.zy).rgb, c1 = texture2D(t, p.xz).rgb, c2 = texture2D(t, p.xy).rgb;',
    '  vec3 c = c0 * w.x + c1 * w.y + c2 * w.z;',
    '  return dot(c, vec3(0.2126, 0.7152, 0.0722)); }',
  ].join('\n');
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vGN;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGN = normalize(mat3(modelMatrix) * normal);');
  s.fragmentShader = s.fragmentShader
    .replace('void main() {', glsl + '\nvoid main() {')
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
      '  float rockW = smoothstep(0.86, 0.68, flat_);',
      '  float sandW = (1.0 - smoothstep(0.04, 0.2, h)) * (1.0 - rockW);',
      // Two scales of the ground texture (the second turned a little) so it does not visibly repeat.
      '  vec3 p1 = vCloudP * 0.55, p2 = vCloudP * 0.16 + vec3(3.7, 1.3, 5.1);',
      '  float g = (lumTri(tGround, p1, w) + lumTri(tGround, p2, w)) * 0.5 / uAvg.x;',
      '  float r = lumTri(tRock, vCloudP * 0.4, w) / uAvg.y;',
      '  float sd = lumTri(tSand, vCloudP * 0.7, w) / uAvg.z;',
      '  float det = mix(mix(g, r, rockW), sd, sandW);',
      '  det = mix(1.0, clamp(det, 0.35, 2.2), (0.2 * near + 0.04) * uReady);',
      '  float gT = gn(vCloudP * 1.1) * 0.6 + gn(vCloudP * 4.0) * 0.4;',
      '  det *= 0.97 + 0.06 * gT;',
      '  gDet = det;',
      '  diffuseColor.rgb *= det;',
      '}',
    ].join('\n'))
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition); float hb = (gDet - 1.0) * 0.015 * (1.0 - smoothstep(8.0, 22.0, length(vViewPosition)));\nfloat bx = dFdx(hb), by = dFdy(hb); vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float det2 = dot(dx, r1);\nnormal = normalize(abs(det2) * normal - sign(det2) * (bx * r1 + by * r2)); }');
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
 * percentage, top left, quiet. Once the target is reached it says so and how to leave; the ending's card
 * follows the rise to space.
 */
class LifeUi {
  private readonly box = document.createElement('div');
  private readonly bar = document.createElement('div');
  private readonly pct = document.createElement('span');
  private readonly note = document.createElement('div');
  private readonly card = document.createElement('div');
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
    this.note.textContent = 'Life restored. Scroll out to rise.';
    this.box.append(head, track, this.note);
    this.card.style.cssText = `position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;padding-bottom:9vh;gap:14px;opacity:0;pointer-events:none;${font};transition:opacity 2s`;
    this.card.innerHTML = '<div style="font-size:42px;letter-spacing:0.5em;padding-left:0.5em">BREATHE</div><div style="font-size:15px;opacity:0.85">The planet breathes. CIVILIZATION comes next (not built yet).</div><div style="font-size:13px;opacity:0.6">Click or press Esc for the title.</div>';
    root.append(this.box, this.card);
  }

  show(progress: number, ending: boolean): void {
    const p = Math.floor(progress * 100);
    if (p === this.shown || ending) return;
    this.shown = p;
    this.bar.style.width = `${Math.min(100, progress * 100)}%`;
    this.pct.textContent = `${p}%`;
    this.note.style.opacity = progress >= ECO.target ? '0.9' : '0';
  }

  end(t: number): void {
    this.box.style.opacity = '0';
    if (t > ENDING_CARD) this.card.style.opacity = '1';
  }
}

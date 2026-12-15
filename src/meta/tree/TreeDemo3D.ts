/**
 * The three.js plant demo (owner 2026-12-09; rebuilt the same day after the owner's brief: one plant growing
 * organically in a simple setting; growth controlled by one progress value; individual 3D leaves that unfold;
 * wind; instancing; custom shaders; save and restore; controls for growth speed, branching density, shape and
 * leaf density. Later passes: a full crown and stylised light; then kinds of plant, a studio with soft window
 * light and floor shadows, detailed leaves, many pots). Opened from the lab. Every look here is a proposal.
 *
 * The rules are in TreeBranches / Houseplants / SmallPlants / TreeRecord (pure); the look in TreeLook3D and
 * TreePots3D.
 */
import * as THREE from 'three';
import { along as alongLimb, buildArchitecture, PLANTS, type Limb, type Plant } from './TreeBranches.js';
import { LAB_ROOM_KEY as LAB_KEY, ROOM_KEY as SAVE_KEY, addRun, chooseSapling, currentSapling, giveSapling, loadText, newRecord, progressOf, saveText, treeAt, withProgress, withSapling, type Sapling, type TreeRecord, type TreeView } from './TreeRecord.js';
import { maturity } from './TreeGrowth.js';
import { CURSOR, CURSOR_OVER, markOverlay } from '../../ui/Overlay.js';
import { SONG_TITLES } from '../../core/audio/PocketSongs.js';
import { ROOM_SONGS, type RoomSong } from './PlantChoices.js';

/** What the game offers the plant room's pause menu. */
export interface RoomHost {
  /** Open the game's pause menu over `still` (a picture of the room); `resume` brings the room back, `leave` closes it. */
  pause?: (still: HTMLCanvasElement, resume: () => void, leave: () => void) => void;
  /** Play a song in the room (null: silence); `leave` hands the music back to the game. */
  music?: (song: RoomSong | null) => void;
  leave?: () => void;
}
import type { Vec3 } from './TreeGrowth.js';
import { addLayer, DIALS, heightField, onHeightsLoaded, PARTICLES, repeatsRound, SETS, type LayerDials } from './MaterialLibrary.js';
import { BACKDROP_LOOKS, bladeExtent, colourCove, contactShadow, environmentScene, leafGeometry, leafTextures, PLANT_LOOKS, soilGroup, softSprite, stemTextures, STUDIO, studioCove, swaying, WIND, type Palette3, type PlantLook } from './TreeLook3D.js';
import { outerRadiusAt, POT_FAMILIES, POTS3, potMesh, squareAt } from './TreePots3D.js';
import type { V3 } from './SmallPlants.js';
import { mandrakeMesh } from './Mandrake.js';
import { snapjawMesh } from './Snapjaw.js';
import type { Rim } from './Houseplants.js';
import { mulberry32 } from '../../core/painting/Random.js';
import { bladeHits, bury, clearBlade, clearOf, clearStem, footAt, BURY, type Bowl, type Foot } from './Ground.js';
import { leanTowards, ROSETTE_DEFAULTS, settle, succulentStem, type LeafMotion, type RosetteLeaf, type RosetteSettings, FORM_SHAPES } from './Rosette.js';
import { applySucculentPalette, FERN_PALETTES, FLOWER_LEAVES, FLOWER_PALETTES, LILY_SPATHE, ZEBRA_BRACT, SUCCULENT_FX, SUCCULENT_PALETTES, SucculentMesh, succulentMaterials, type SucculentPalette } from './SucculentLook3D.js';
import { rosetteInstances, type LeafInstance, type StemPath } from './SmallPlants.js';
import { potTier } from './Rewards.js';
import { BACKDROPS, COLOURING_NAMES, kindOf, potId, SAPLING_KINDS, SOIL_NAMES, SOILS, unlockPots, type Backdrop, type Soil } from './PlantChoices.js';
import { POST, PostFX, type PostKey } from './PostFX3D.js';
import { speciesFor, type SpeciesDef } from './Species.js';

/** The closest the camera comes (a share of the distance that frames the whole plant and pot). */
const ZOOM_MIN = 0.72;
/** How grown a 0% sapling looks in the player's room. */
const SPROUT = 0.05;
/** The look settings (effects and their strengths), kept apart from the plant's save. */
const FX_KEY = 'flow.tree3d.fx2';
const MAX_LEAVES = 14000;

type RGB = readonly [number, number, number];
const col = (c: RGB): THREE.Color => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace);

type Shown = HTMLElement & { show?: () => void };

export class TreeDemo3D {
  private readonly root = document.createElement('div');
  private readonly canvas = document.createElement('canvas');
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(32, 1, 0.01, 60);
  private readonly key: THREE.DirectionalLight;
  private readonly world = new THREE.Group();
  private readonly tree = new THREE.Group();
  private readonly potGroup = new THREE.Group();
  private readonly cove: THREE.Mesh;
  private readonly contact: THREE.Mesh;
  private readonly wood: THREE.Mesh;
  private readonly woodMat: THREE.MeshStandardMaterial;
  private readonly stopHeights: () => void;
  private readonly leaves: THREE.InstancedMesh;
  private readonly leafMat: THREE.MeshStandardMaterial;
  private readonly leafAttr: THREE.InstancedBufferAttribute;
  private readonly crownAttr: THREE.InstancedBufferAttribute;
  private readonly dust: THREE.Points[] = [];
  private readonly fill: THREE.DirectionalLight;
  private readonly hemi: THREE.HemisphereLight;
  /** The succulent: its leaves (one instanced mesh), their springs, and the plant's lean towards the light. */
  private readonly succ: SucculentMesh;
  private readonly fronds: SucculentMesh;
  private readonly succMat: THREE.MeshPhysicalMaterial;
  private readonly succStem = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }));
  private readonly post: PostFX;
  private motion = new Map<number, LeafMotion>();
  private lean: [number, number] = [0, 0];
  private shownLeaves: LeafInstance[] = [];
  /** The fern's and flowering plant's petals, flower centres and stems (the leaves share the succulent's mesh). */
  private readonly petals: SucculentMesh;
  private readonly petalMat: THREE.MeshPhysicalMaterial;
  private readonly eyes = new THREE.InstancedMesh(flowerDisc(), new THREE.MeshStandardMaterial({ roughness: 0.85, vertexColors: true, side: THREE.DoubleSide }), 24);
  /** The green cup under each flower head, so head and stem are one piece. */
  private readonly calyx = new THREE.InstancedMesh(calyxCup(), new THREE.MeshStandardMaterial({ roughness: 0.7, side: THREE.DoubleSide }), 24);
  private readonly smallStems = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
  /** Effect strengths that are not post-processing (lights and the succulent's surface), saved with POST. */
  private readonly look3 = { key: 1, ambient: 1, shadows: 1, farina: 1, post: 1 };
  private record: TreeRecord;
  private arch: Limb[];
  private view: TreeView | null = null;
  /** The progress shown (eases to the record's). */
  private shown = 0;
  private lastBuild = 0;
  private dirty = true;
  private auto = false;
  /** Progress per second for the auto-grow and the easing after runs. */
  private speed = 0.02;
  private footY = -0.25;
  private rimR = 0.2;
  private creature?: THREE.Object3D;
  /** The pot and soil as the plant sees them, so no part of it goes into either. */
  private bowl: Bowl | undefined;
  /** The pot's soil surface (mounded round the plant's feet). */
  private soilMesh: THREE.Mesh | undefined;
  private yaw = 0.5;
  private pitch = 0.18;
  private zoom = 1;
  private spin = 0;
  private idle = 9;
  private aimY = 0.2;
  private dist = 1.6;
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  private time = 0;
  private lastT = 0;
  private frame = 0;
  private flash = '';
  private wasAuto = false;
  private status!: HTMLDivElement;
  private progressInput!: Shown;
  private refresh: () => void = () => undefined;
  private refillPots: () => void = () => undefined;
  private paintChooser: () => void = () => undefined;
  /** The selection open from the bottom-right icons (null: closed). */
  private chooserTab: 'sapling' | 'pot' | 'style' | 'music' | null = null;
  private chooserEl?: HTMLElement;
  private readonly host: RoomHost;
  private readonly onKey = (e: KeyboardEvent): void => {
    e.stopImmediatePropagation();
    if (e.key !== 'Escape' || e.type !== 'keydown' || e.repeat) return;
    // Testing closes at once; the player's room pauses (Esc again resumes).
    if (this.testing) this.close();
    else if (this.chooserTab) this.openTab(null);
    else this.pause();
  };

  /** Plant testing (the lab): the left panel of every setting, its own save. Otherwise the player's plant room. */
  private readonly testing: boolean;
  private readonly saveKey: string;

  constructor(opts: { testing?: boolean; host?: RoomHost } = {}) {
    this.testing = opts.testing ?? false;
    this.host = opts.host ?? {};
    this.saveKey = this.testing ? LAB_KEY : SAVE_KEY;
    const saved = loadText(localStorage.getItem(this.saveKey));
    this.record = saved ?? newRecord(1 + Math.floor(Math.random() * 1e6));
    this.loadFx();
    this.shown = progressOf(this.record);
    this.arch = buildArchitecture(this.sap.settings);

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    // PCF with a wide radius: soft-edged shadows, as under a big window (PCFSoftShadowMap is gone from three).
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    const wall = col(STUDIO.wall);
    this.scene.background = wall;
    this.scene.fog = new THREE.FogExp2(wall, 0.05);

    // A studio: one big soft window light from the front left (the key, with soft shadows on the floor), the
    // room's light for reflections (glossy leaves and glazes catch the window in it), a cool fill from the
    // right and a rim from behind.
    const keyDir = new THREE.Vector3(-2.4, 3.2, 2.0);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(environmentScene(keyDir), 0.03).texture;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();
    this.hemi = new THREE.HemisphereLight(0xdde8ec, 0x6b6458, 0.35);
    this.scene.add(this.hemi);
    this.key = new THREE.DirectionalLight(0xfff0dc, 3.0);
    this.key.position.copy(keyDir);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.bias = -0.0002;
    this.key.shadow.normalBias = 0.0025;
    this.key.shadow.radius = 5;
    this.key.shadow.blurSamples = 12;
    // A tight depth range round the plant (the default 0.5..500 is too coarse and drew a false ring on the floor).
    this.key.shadow.camera.near = 1.5;
    this.key.shadow.camera.far = 8;
    this.scene.add(this.key, this.key.target);
    this.fill = new THREE.DirectionalLight(0xbcd6e8, 0.45);
    this.fill.position.set(2.6, 1.0, 1.4);
    const rim = new THREE.DirectionalLight(0xe4f0ff, 1.0);
    rim.position.set(1.2, 2.2, -3.0);
    this.scene.add(this.fill, rim);
    this.post = new PostFX(this.renderer);

    this.cove = studioCove();
    this.contact = contactShadow();
    this.scene.add(this.cove, this.contact);

    // Stems: one geometry rebuilt as the plant grows, textured, swaying in the shader.
    const wood = swaying('wood', { roughness: 0.85, vertexColors: true });
    this.woodMat = wood.material;
    this.wood = new THREE.Mesh(new THREE.BufferGeometry(), this.woodMat);
    this.wood.customDepthMaterial = wood.depth;
    this.wood.castShadow = this.wood.receiveShadow = true;
    // The photographed bark under the stems' own colour: mature bark on old wood, young skin on shoots.
    addLayer(this.woodMat, { a: SETS.barkMature, b: SETS.barkYoung, dials: DIALS.bark, coords: 'attr', plain: 'diffuse * vColor.rgb' });
    // Height maps arrive after the room opens: rebuild the stems and soil with their relief.
    this.stopHeights = onHeightsLoaded(() => {
      this.dirty = true;
      this.buildPot();
    });

    // Leaves and buds: one instanced mesh; the shader unfolds, curls and flutters them.
    this.leafAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_LEAVES * 4), 4);
    this.crownAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_LEAVES * 4), 4);
    const leaf = swaying('leaf', { side: THREE.FrontSide, roughness: 0.55 });
    this.leafMat = leaf.material;
    this.leaves = new THREE.InstancedMesh(new THREE.BufferGeometry(), this.leafMat, MAX_LEAVES);
    this.leaves.customDepthMaterial = leaf.depth;
    this.leaves.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_LEAVES * 3), 3);
    this.leaves.castShadow = this.leaves.receiveShadow = true;
    this.leaves.count = 0;


    const succ = succulentMaterials();
    this.succMat = succ.material;
    this.succ = new SucculentMesh(succ.material, succ.depth, 480, [36, 36], 0.42);
    // Fern leaflets and the flowering plant's leaves: many and small, so a lighter mesh with room for a full fern.
    this.fronds = new SucculentMesh(succ.material, succ.depth, 1400, [14, 12]);

    const pet = succulentMaterials();
    this.petalMat = pet.material;
    this.petals = new SucculentMesh(pet.material, pet.depth, 420);
    this.eyes.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(24 * 3), 3);
    this.eyes.count = 0;
    this.eyes.castShadow = this.eyes.receiveShadow = true;
    this.calyx.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(24 * 3), 3);
    this.calyx.count = 0;
    this.calyx.castShadow = this.calyx.receiveShadow = true;
    // Thin stems cast shadow but take none, so a leaf's hard shadow never cuts a stem in two tones.
    this.smallStems.castShadow = true;
    this.succStem.castShadow = this.succStem.receiveShadow = true;
    this.tree.add(this.wood, this.leaves, this.succ.mesh, this.fronds.mesh, this.succStem, this.petals.mesh, this.eyes, this.calyx, this.smallStems);
    this.world.add(this.potGroup, this.tree);
    this.scene.add(this.world);

    // A little dust in the window light.
    // Many fine motes and a few larger, all faint (owner 2026-12-09: more, more subtle).
    for (const [count, size, opacity] of [[300, 0.0055, 0.26], [45, 0.009, 0.2]] as const) {
      const dustPos: number[] = [];
      for (let i = 0; i < count; i++) dustPos.push((Math.random() - 0.5) * 2.4, -0.2 + Math.random() * 1.8, (Math.random() - 0.5) * 2.4);
      const dg = new THREE.BufferGeometry();
      dg.setAttribute('position', new THREE.Float32BufferAttribute(dustPos, 3));
      const motes = new THREE.Points(dg, new THREE.PointsMaterial({ map: softSprite(), size, color: 0xfffbf2, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
      this.dust.push(motes);
      this.scene.add(motes);
    }
    this.applyBackdrop();

    this.applyPlant();
    this.buildPot();

    this.root.style.cssText = 'position:fixed;inset:0;z-index:9000;user-select:none;-webkit-user-select:none;font:13px Georgia,"Times New Roman",serif;color:#eef3f4;background:#6f8086';
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
    // A soft vignette over the picture, centred on the plant.
    // The game's little circle cursor, wider over anything that can be clicked.
    this.root.style.cursor = CURSOR;
    const cursors = document.createElement('style');
    cursors.textContent = `.flow-room button, .flow-room input { cursor: ${CURSOR_OVER} !important; }`;
    this.root.classList.add('flow-room');
    this.root.append(cursors);
    const vignette = document.createElement('div');
    vignette.style.cssText = 'position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse 75% 85% at 63% 50%, rgba(10,20,26,0) 60%, rgba(10,20,26,0.3) 100%)';
    // The settings panel is built either way (the frame code reads its status line) but only shown for testing.
    const panel = this.panel();
    this.root.append(this.canvas, vignette, ...(this.testing ? [panel] : []), this.chooser());
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.chooserTab) this.openTab(null);
      this.dragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.canvas.setPointerCapture(e.pointerId);

    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastX;
      this.yaw -= dx * 0.008;
      this.spin = -dx * 0.25;
      this.pitch = Math.max(-0.05, Math.min(1.2, this.pitch + (e.clientY - this.lastY) * 0.005));
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.idle = 0;
    });
    const up = (): void => {
      this.dragging = false;

    };
    this.canvas.addEventListener('pointerup', up);
    this.canvas.addEventListener('pointercancel', up);
    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      // Owner 2026-12-09: not so close (was 0.35).
      this.zoom = Math.max(ZOOM_MIN, Math.min(2.2, this.zoom * Math.exp(e.deltaY * 0.001)));
    }, { passive: false });
  }

  /** Middle click pauses and resumes, like Escape (owner 2026-12-11). */
  private readonly onMiddle = (e: PointerEvent): void => {
    if (e.button !== 1 || this.testing) return;
    e.preventDefault();
    e.stopPropagation();
    if (this.chooserTab) this.openTab(null);
    this.pause();
  };

  open(): void {
    document.body.append(this.root);
    this.root.addEventListener('pointerdown', this.onMiddle, true);
    // The game and its menu leave the mouse to the room while it is open.
    markOverlay(this.root, true);
    window.addEventListener('keydown', this.onKey, true);
    window.addEventListener('keyup', this.onKey, true);
    this.lastT = performance.now();
    const loop = (t: number): void => {
      this.step(Math.min(0.05, (t - this.lastT) / 1000));
      this.lastT = t;
      this.render();
      this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
    this.host.music?.(this.record.song);
  }

  close(): void {
    markOverlay(this.root, false);
    this.host.leave?.();
    this.save();
    cancelAnimationFrame(this.frame);
    this.stopHeights();
    window.removeEventListener('keydown', this.onKey, true);
    window.removeEventListener('keyup', this.onKey, true);
    this.root.remove();
    this.wood.geometry.dispose();
    this.post.dispose();
    this.renderer.dispose();
  }

  private save(): void {
    localStorage.setItem(this.saveKey, saveText(this.testing ? withProgress(this.record, this.shown) : this.record));
    this.saveFx();
  }

  private look(): PlantLook {
    return PLANT_LOOKS[this.sap.settings.plant];
  }

  private species(): SpeciesDef {
    return speciesFor(this.sap);
  }

  /**
   * The growth the plant is drawn at: a new sapling (0%) shows as a small sprout, not an empty pot (proposal).
   * Testing draws the slider's value as it is.
   */
  private drawn(): number {
    return this.testing ? this.shown : SPROUT + (1 - SPROUT) * this.shown;
  }

  /** The sapling on display. */
  private get sap(): Sapling {
    return currentSapling(this.record);
  }

  private palette(): Palette3 {
    return this.look().palette;
  }

  /** The current plant's colouring (an index into its own list), and choosing one. */
  private colour(): number {
    return this.sap.colouring;
  }

  /** A new colouring is a new species: the lab takes on its rosette too. */
  private setColour(i: number): void {
    this.record = withSapling(this.record, { colouring: i });
    const sp = this.species();
    // A succulent's form comes from its species, so leaving Moonstones for the echeveria gives the rosette back.
    if (sp.rosette) this.record = withSapling(this.record, { rosette: { ...this.sap.rosette, form: ROSETTE_DEFAULTS.form, ...sp.rosette } });
    this.arch = buildArchitecture(this.sap.settings);
    this.dirty = true;
    this.applyPlant();
  }

  private setSoil(k: Soil): void {
    this.record = { ...this.record, soil: k };
    this.buildPot();
    this.dirty = true;
  }

  private setBackdrop(b: Backdrop): void {
    this.record = { ...this.record, backdrop: b };
    this.applyBackdrop();
  }

  /** The room's style: wall, fog and haze colour, the floor's colours, the motes. */
  private applyBackdrop(): void {
    const b = BACKDROP_LOOKS[this.record.backdrop];
    const wall = col(b.wall);
    (this.scene.background as THREE.Color).copy(wall);
    (this.scene.fog as THREE.FogExp2).color.copy(wall);
    colourCove(this.cove, b.floor, b.wall);
    for (const m of this.dust) (m.material as THREE.PointsMaterial).color.set(b.dust);
  }

  // --- The player's chooser ------------------------------------------------------------------------

  /**
   * What the player sees (owner 2026-12-09): three icons at the bottom right (Saplings, Pots, Style); a click
   * opens that selection above them, a second click (or a click on the picture, or Esc) closes it. Locked pots
   * show dimmed, with a lock and the word Locked (never colour alone). Layout is a proposal.
   */
  private chooser(): HTMLElement {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:absolute;right:24px;bottom:22px;display:flex;flex-direction:column;align-items:flex-end;gap:10px;pointer-events:none';
    const box = document.createElement('div');
    box.style.cssText = `max-width:min(760px, calc(100vw - ${this.testing ? 420 : 48}px));display:none;flex-direction:column;gap:10px;background:rgba(20,32,38,.55);backdrop-filter:blur(8px);padding:12px 16px 14px;border-radius:4px;border:1px solid rgba(238,243,244,.18);box-shadow:0 10px 40px rgba(0,0,0,.2);pointer-events:auto`;
    const heading = document.createElement('div');
    heading.style.cssText = 'font-size:11px;letter-spacing:.3em;opacity:.7';
    const strip = document.createElement('div');
    strip.style.cssText = 'display:flex;gap:8px;overflow-x:auto;scrollbar-width:thin;scrollbar-color:rgba(238,243,244,.3) transparent;padding-bottom:4px;min-height:96px;align-items:stretch';
    box.append(heading, strip);
    const icons = document.createElement('div');
    icons.style.cssText = 'display:flex;gap:14px;pointer-events:auto';
    wrap.append(box, icons);
    const TABS = [['sapling', 'Plants', ICON_SAPLING], ['pot', 'Pots', ICON_POT], ['style', 'Style', ICON_STYLE], ...(this.host.music ? [['music', 'Music', ICON_MUSIC] as const] : [])] as const;
    const card = (o: { name: string; sub?: string; rarity?: string; icon: string; on: boolean; locked: boolean; pick: () => void }): HTMLElement => {
      const c = document.createElement('button');
      const lit = o.on && !o.locked;
      c.style.cssText = `flex:0 0 auto;width:92px;display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 4px 7px;font:inherit;color:#eef3f4;background:${lit ? 'rgba(238,243,244,.16)' : 'transparent'};border:1px ${o.locked ? 'dashed' : 'solid'} rgba(238,243,244,${lit ? 0.85 : o.locked ? 0.2 : 0.3});border-radius:3px;opacity:${o.locked ? 0.45 : 1}`;
      c.innerHTML = `<span style="height:34px;display:flex;align-items:center">${o.locked ? LOCK_ICON : o.icon}</span><span style="font-size:12px;line-height:1.2;text-align:center">${o.name}</span><span style="font-size:10px;opacity:.65;font-style:italic">${o.locked ? (o.rarity ? `Locked · ${o.rarity}` : 'Locked') : lit && !o.sub ? 'Chosen' : (o.sub ?? '')}</span>`;
      c.dataset.locked = o.locked ? '1' : '0';
      c.dataset.chosen = lit ? '1' : '0';
      c.title = o.locked ? `${o.name}: ${o.rarity ? `${o.rarity.toLowerCase()}, ` : ''}locked (unlocked later)` : o.name;
      if (o.locked) c.style.setProperty('cursor', CURSOR, 'important');
      else c.addEventListener('click', () => {
        o.pick();
        // The player's choices are kept at once (testing saves only on its Save button).
        if (!this.testing) this.save();
        this.refresh();
        paint();
      });
      return c;
    };
    const has = (id: string): boolean => this.record.pots.includes(id);
    const paint = (): void => {
      icons.replaceChildren(...TABS.map(([k, label, svgIcon]) => {
        const t = document.createElement('button');
        const on = this.chooserTab === k;
        t.title = label;
        t.style.cssText = `display:flex;flex-direction:column;align-items:center;gap:3px;font:inherit;font-size:10px;letter-spacing:.25em;color:#eef3f4;background:none;border:none;padding:0;opacity:${on ? 1 : 0.72}`;
        t.innerHTML = `<span style="width:46px;height:46px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(20,32,38,${on ? 0.7 : 0.45});backdrop-filter:blur(6px);border:1px solid rgba(238,243,244,${on ? 0.85 : 0.3})">${svgIcon}</span><span>${label.toUpperCase()}</span>`;
        t.addEventListener('click', () => this.openTab(on ? null : k));
        return t;
      }));
      box.style.display = this.chooserTab ? 'flex' : 'none';
      if (!this.chooserTab) return;
      heading.textContent = TABS.find(([k]) => k === this.chooserTab)![1].toUpperCase();
      const cards: HTMLElement[] = [];
      if (this.chooserTab === 'sapling') {
        // The saplings the player owns, each at its own growth.
        this.record.saplings.forEach((sp, i) => {
          const pl = sp.settings.plant;
          const colours = colourChoices(pl)[sp.colouring]?.colours;
          const icon = `<span style="position:relative;display:block">${PLANT_ICONS[pl]}${colours ? `<span style="position:absolute;right:-6px;bottom:-2px">${swatch(colours, 13)}</span>` : ''}</span>`;
          const grown = Math.round(maturity(i === this.record.current ? withProgress(this.record, this.shown).saplings[i]!.points : sp.points) * 100);
          cards.push(card({ name: kindOf(sp.kind)?.name ?? PLANT_LOOKS[pl].name, sub: `${grown}% grown`, icon, on: i === this.record.current, locked: false, pick: () => this.showSapling(i) }));
        });
      } else if (this.chooserTab === 'pot') {
        POTS3.forEach((pot, i) => cards.push(card({ name: pot.name, sub: potTier(pot) === 'Common' ? pot.family : potTier(pot), rarity: potTier(pot) === 'Common' ? undefined : potTier(pot), icon: swatch([pot.surface(0.2, 0.8, false).c, pot.surface(0.6, 0.45, false).c, pot.surface(0.9, 0.1, false).c]), on: this.record.pot === i, locked: !has(potId(pot.family, pot.name)), pick: () => {
          this.setPot(i);
          this.refillPots();
        } })));
      } else if (this.chooserTab === 'music') {
        // Owner 2026-12-10: Stronghold, Umbra and Sludgeworks to start; the rest locked until unlocked.
        cards.push(card({ name: 'Silence', icon: ICON_SILENCE, on: this.record.song === null, locked: false, pick: () => this.setSong(null) }));
        for (const sg of ROOM_SONGS) {
          const owned = this.record.songs.includes(sg);
          cards.push(card({ name: SONG_TITLES[sg], sub: this.record.song === sg ? 'Playing' : '', icon: ICON_NOTE, on: this.record.song === sg, locked: !owned, pick: () => this.setSong(sg) }));
        }
      } else {
        for (const b of BACKDROPS) {
          const l = BACKDROP_LOOKS[b];
          cards.push(card({ name: l.name, icon: swatch([l.floor, l.wall]), on: this.record.backdrop === b, locked: false, pick: () => this.setBackdrop(b) }));
        }
        // What the pot is topped with (from the start, a proposal).
        for (const k of SOILS) {
          const tones: readonly (readonly [number, number, number])[] = k === 'stones' ? [[196, 188, 172], [112, 108, 104], [172, 146, 118]] : [[96, 76, 60], [60, 48, 40]];
          cards.push(card({ name: SOIL_NAMES[k], sub: this.record.soil === k ? 'Chosen' : 'Soil', icon: swatch(tones), on: this.record.soil === k, locked: false, pick: () => this.setSoil(k) }));
        }
      }
      strip.replaceChildren(...cards.filter((c) => c.dataset.locked !== '1'), ...cards.filter((c) => c.dataset.locked === '1'));
      // Keep the chosen card in view.
      const chosen = cards.find((c) => c.dataset.chosen === '1');
      if (chosen) strip.scrollLeft = Math.max(0, chosen.offsetLeft - strip.offsetLeft - strip.clientWidth / 2 + chosen.offsetWidth / 2);
    };
    this.paintChooser = paint;
    paint();
    return wrap;
  }

  private setSong(song: RoomSong | null): void {
    this.record = { ...this.record, song };
    this.host.music?.(song);
  }

  private openTab(tab: 'sapling' | 'pot' | 'style' | 'music' | null): void {
    this.chooserTab = tab;
    this.paintChooser();
  }

  // --- The pause menu (the player's room) ------------------------------------------------------------

  /**
   * Esc or middle click in the room: the game's own pause menu (owner 2026-12-11: it must match ORIGIN's
   * exactly), over a still of the room, which is set aside until the menu closes.
   */
  private pause(): void {
    if (!this.host.pause) {
      this.close();
      return;
    }
    this.save();
    this.render();
    const shot = document.createElement('canvas');
    shot.width = this.canvas.width;
    shot.height = this.canvas.height;
    shot.getContext('2d')?.drawImage(this.canvas, 0, 0); // same task as the render, so the picture is still there
    this.root.style.display = 'none';
    markOverlay(this.root, false);
    window.removeEventListener('keydown', this.onKey, true);
    window.removeEventListener('keyup', this.onKey, true);
    this.host.pause(shot, () => {
      this.root.style.display = '';
      markOverlay(this.root, true);
      window.addEventListener('keydown', this.onKey, true);
      window.addEventListener('keyup', this.onKey, true);
    }, () => this.close());
  }


  // --- Panel -----------------------------------------------------------------------------------------

  private panel(): HTMLElement {
    const p = document.createElement('div');
    p.style.cssText = 'position:absolute;left:24px;top:24px;bottom:24px;overflow:auto;width:340px;display:flex;flex-direction:column;gap:8px;background:rgba(20,32,38,.62);backdrop-filter:blur(8px);padding:16px 18px;border-radius:4px;border:1px solid rgba(238,243,244,.18);box-shadow:0 10px 40px rgba(0,0,0,.25);cursor:default';
    const title = document.createElement('div');
    title.innerHTML = '<span style="letter-spacing:.35em;font-size:15px">THE PLANT</span><div style="opacity:.55;font-style:italic;margin-top:2px">three.js · drag to turn, wheel to zoom, Esc closes</div>';
    this.status = document.createElement('div');
    this.status.style.cssText = 'opacity:.8;font-size:12px;line-height:1.5';
    p.append(title, this.status);
    const buttons: { b: HTMLButtonElement; on?: () => boolean }[] = [];
    const paint = (): void => {
      for (const { b, on } of buttons) {
        if (!b.isConnected && b.parentElement === null) continue;
        const lit = on?.() ?? false;
        b.style.cssText = `font:inherit;font-size:12px;color:${lit ? '#14222a' : '#eef3f4'};background:${lit ? '#eef3f4' : 'transparent'};border:1px solid rgba(238,243,244,${lit ? 0.9 : 0.3});border-radius:2px;padding:3px 9px;cursor:pointer`;
      }
      const plant = this.sap.settings.plant;
      succBox.style.display = plant === 'succulent' || plant === 'fern' || plant === 'flower' ? 'flex' : 'none';
      succPal.style.display = plant === 'succulent' ? 'flex' : 'none';
      fernPal.style.display = plant === 'fern' ? 'flex' : 'none';
      flowerPal.style.display = plant === 'flower' ? 'flex' : 'none';
      const names = plant === 'fern' ? ['Fronds', 'Spread', 'Frond length', 'Leaflet width', 'Warmth'] : plant === 'flower' ? ['Flowers', 'Spread', 'Height', 'Petals', 'Blush'] : ['Leaves', 'Openness', 'Leaf length', 'Plumpness', 'Blush'];
      rosLabels.forEach((l, k) => (l.textContent = names[k]!));
    };
    this.refresh = (): void => {
      paint();
      // The sliders show the plant's own values (a new colouring brings its own).
      for (const input of p.querySelectorAll('input')) (input as Shown).show?.();
      this.paintChooser();
    };
    const button = (label: string, run: () => void, on?: () => boolean): HTMLButtonElement => {
      const b = document.createElement('button');
      b.textContent = label;
      b.addEventListener('click', () => {
        run();
        this.refresh();
      });
      buttons.push({ b, on });
      return b;
    };
    const heading = (text: string, into: HTMLElement = p): void => {
      const h = document.createElement('div');
      h.textContent = text;
      h.style.cssText = 'margin-top:6px;opacity:.55;font-style:italic;border-top:1px solid rgba(238,243,244,.15);padding-top:6px';
      into.append(h);
    };
    const row = (items: HTMLElement[], into: HTMLElement = p): HTMLDivElement => {
      const r = document.createElement('div');
      r.style.cssText = 'display:flex;gap:5px;align-items:center;flex-wrap:wrap';
      r.append(...items);
      into.append(r);
      return r;
    };
    const slider = (label: string, min: number, max: number, value: () => number, set: (v: number) => void, fmt: (v: number) => string, into: HTMLElement = p): Shown => {
      const wrap = document.createElement('label');
      wrap.style.cssText = 'display:flex;gap:8px;align-items:center';
      const name = document.createElement('span');
      name.style.cssText = 'width:96px';
      const out = document.createElement('span');
      out.style.cssText = 'width:44px;text-align:right;opacity:.7;font-variant-numeric:tabular-nums';
      const input = document.createElement('input') as HTMLInputElement & { show?: () => void };
      input.type = 'range';
      input.min = '0';
      input.max = '1000';
      input.style.cssText = 'flex:1;accent-color:#eef3f4';
      input.show = (): void => {
        input.value = String(Math.round(((value() - min) / (max - min)) * 1000));
        out.textContent = fmt(value());
      };
      input.addEventListener('input', () => {
        set(min + (Number(input.value) / 1000) * (max - min));
        out.textContent = fmt(value());
      });
      name.textContent = label;
      input.show();
      wrap.append(name, input, out);
      into.append(wrap);
      return input;
    };

    heading('Growth');
    this.progressInput = slider('Progress', 0, 1, () => this.shown, (v) => {
      this.record = withProgress(this.record, v);
      this.shown = v;
      this.dirty = true;
    }, (v) => `${Math.round(v * 100)}%`);
    slider('Growth speed', 0.002, 0.08, () => this.speed, (v) => (this.speed = v), (v) => `${(v * 100).toFixed(1)}/s`);
    row([
      button('Grow', () => (this.auto = !this.auto), () => this.auto),
      button('From seed', () => {
        this.record = withProgress(this.record, 0);
        this.shown = 0;
        this.auto = true;
        this.dirty = true;
      }),
    ]);
    heading('Runs (simulated)');
    row([button('Play a run', () => this.play(1)), button('+10', () => this.play(10)), button('+50', () => this.play(50)), button('Beat a boss', () => this.play(1, true))]);

    heading('Plant');
    row(PLANTS.map((pl) => button(PLANT_LOOKS[pl].name, () => {
      this.setPlant(pl);
      this.setColour(0);
    }, () => this.sap.settings.plant === pl)));
    // The rosette's, fern's and flowers' own settings and colours.
    const succBox = document.createElement('div');
    succBox.style.cssText = 'display:flex;flex-direction:column;gap:8px';
    p.append(succBox);
    // One palette choice per record, read by each small plant from its own list.
    const palRow = (plant: Plant): HTMLDivElement => row(COLOURING_NAMES[plant].map((name, i) => button(name, () => this.setColour(i), () => this.colour() === i)), succBox);
    const succPal = palRow('succulent');
    const fernPal = palRow('fern');
    const flowerPal = palRow('flower');
    const rosLabels: HTMLElement[] = [];
    const ros = (key: Exclude<keyof RosetteSettings, 'form'>, label: string, lo: number, hi: number, fmt: (v: number) => string): void => {
      slider(label, lo, hi, () => this.sap.rosette[key], (v) => this.setRosette({ [key]: key === 'leaves' ? Math.round(v) : v }), fmt, succBox);
      rosLabels.push(succBox.lastElementChild!.firstElementChild as HTMLElement);
    };
    ros('leaves', 'Leaves', 14, 60, (v) => String(Math.round(v)));
    ros('openness', 'Openness', 0.5, 1.5, (v) => v.toFixed(2));
    ros('length', 'Leaf length', 0.6, 1.5, (v) => v.toFixed(2));
    ros('plumpness', 'Plumpness', 0.6, 1.6, (v) => v.toFixed(2));
    ros('blush', 'Blush', 0, 1, (v) => v.toFixed(2));
    slider('Wind', 0, 2.5, () => WIND.uWind.value, (v) => (WIND.uWind.value = v), (v) => v.toFixed(2));
    row([
      button('New seed', () => this.setSettings({ seed: 1 + Math.floor(Math.random() * 1e6) })),
      // Turning the pot shows the plant slowly leaning back towards the window.
      button('Turn the pot', () => (this.world.rotation.y += Math.PI)),
    ]);

    heading('Pot');
    const familyOf = (): string => (POTS3[this.record.pot] ?? POTS3[0]!).family;
    const variants = document.createElement('div');
    const fillVariants = (): void => {
      variants.replaceChildren();
      const list = POTS3.map((pot, i) => ({ pot, i })).filter(({ pot }) => pot.family === familyOf());
      row(list.map(({ pot, i }) => button(pot.name, () => this.setPot(i), () => this.record.pot === i)), variants);
    };
    row(POT_FAMILIES.map((f) => button(f, () => {
      if (familyOf() === f) return;
      this.setPot(POTS3.findIndex((pot) => pot.family === f));
      fillVariants();
    }, () => familyOf() === f)));
    p.append(variants);
    fillVariants();
    this.refillPots = fillVariants;

    // The lab can unlock everything (how a player unlocks things is not decided yet), and pick the room.
    heading('Room and unlocks (lab)');
    row(BACKDROPS.map((b) => button(BACKDROP_LOOKS[b].name, () => this.setBackdrop(b), () => this.record.backdrop === b)));
    row(SOILS.map((k) => button(SOIL_NAMES[k], () => this.setSoil(k), () => this.record.soil === k)));
    row([
      button('Every plant and pot', () => {
        this.record = giveEverything(this.record);
        this.paintChooser();
      }),
      button('Back to the start', () => {
        this.record = newRecord(1 + Math.floor(Math.random() * 1e6));
        this.showSapling(0);
        this.buildPot();
        this.paintChooser();
      }),
    ]);
    // The player's own plant room (its save, not this one).
    row([
      button("Player: every plant and pot", () => {
        const r = loadText(localStorage.getItem(SAVE_KEY)) ?? newRecord(1 + Math.floor(Math.random() * 1e6));
        localStorage.setItem(SAVE_KEY, saveText(giveEverything(r)));
        this.flash = "The player's room has every plant and pot.";
      }),
      button("Player: reset", () => {
        localStorage.removeItem(SAVE_KEY);
        this.flash = "The player's room is back to the start: a grown money tree, the classic pot and Kaden's Pot.";
      }),
    ]);

    // Every effect on its own slider (0 = off), to compare them one at a time.
    heading('Light and surface');
    const pct = (v: number): string => `${Math.round(v * 100)}%`;
    const fx = (label: string, max: number, get: () => number, set: (v: number) => void): void => {
      slider(label, 0, max, get, (v) => {
        set(v);
        this.applyFx();
      }, pct);
    };
    fx('Window light', 2, () => this.look3.key, (v) => (this.look3.key = v));
    fx('Ambient', 2, () => this.look3.ambient, (v) => (this.look3.ambient = v));
    fx('Shadows', 1, () => this.look3.shadows, (v) => (this.look3.shadows = v));
    fx('Translucency', 2, () => SUCCULENT_FX.uTrans.value, (v) => (SUCCULENT_FX.uTrans.value = v));
    fx('Backlight', 2, () => SUCCULENT_FX.uBack.value, (v) => (SUCCULENT_FX.uBack.value = v));
    fx('Occlusion', 1.5, () => SUCCULENT_FX.uAO.value, (v) => (SUCCULENT_FX.uAO.value = v));
    fx('Variation', 2, () => SUCCULENT_FX.uVar.value, (v) => (SUCCULENT_FX.uVar.value = v));
    fx('Powder', 1.5, () => this.look3.farina, (v) => (this.look3.farina = v));
    heading('Post-processing');
    row([button('Post-processing', () => {
      this.look3.post = this.look3.post > 0 ? 0 : 1;
      this.applyFx();
    }, () => this.look3.post > 0)]);
    const postFx = (key: PostKey, label: string, max: number): void => fx(label, max, () => POST[key], (v) => (POST[key] = v));
    postFx('bloom', 'Bloom', 1.5);
    postFx('dof', 'Depth of field', 1.5);
    postFx('back', 'Background blur', 1.5);
    postFx('grain', 'Grain', 1.5);
    postFx('grade', 'Grading', 1.5);
    postFx('haze', 'Haze', 1.5);
    postFx('vignette', 'Vignette', 1.5);
    row([button('Default look', () => {
      this.resetFx();
      for (const input of p.querySelectorAll('input')) (input as Shown).show?.();
    })]);

    // Owner 2026-12-11: compare the photographed materials and their procedural layers, one effect at a time.
    heading('Materials (lab)');
    const specimen = (plant: Plant, colour: number, pot: number): void => {
      this.setPlant(plant);
      this.setColour(colour);
      this.setPot(pot);
      this.record = withProgress(this.record, 1);
      this.shown = 1;
      this.dirty = true;
    };
    row([
      button('Money tree · terracotta', () => specimen('money', 0, 0)),
      button('Fern · glazed', () => specimen('fern', 1, 6)),
      button('Succulent · terracotta', () => specimen('succulent', 0, 32)),
    ]);
    const rebuildLook = (): void => {
      this.applyPlant();
      this.buildPot();
      this.dirty = true;
    };
    const layer = (name: string, d: LayerDials, relief: number): void => {
      const box = document.createElement('div');
      p.append(box);
      heading(name, box);
      const dial = (label: string, u: { value: number }, lo: number, hi: number, rebuild: boolean, fmt = (v: number): string => v.toFixed(2)): void => {
        slider(label, lo, hi, () => u.value, (v) => {
          u.value = v;
          if (rebuild) rebuildLook();
        }, fmt, box);
      };
      dial('Photo blend', d.blend, 0, 1, true);
      dial('Tile size', d.tile, 0.02, 0.4, true, (v) => v.toFixed(3));
      dial('Normal strength', d.normal, 0, 3, false);
      dial('Roughness', d.roughness, 0, 2, false);
      dial('Photo colour', d.colour, 0, 1, false);
      dial('Colour variation', d.variation, 0, 1.5, false);
      dial('Procedural noise', d.noise, 0, 1.5, false);
      if (relief > 0) dial('Displacement', d.displace, 0, relief, true, (v) => (v * 1000).toFixed(1));
    };
    layer('Bark', DIALS.bark, 0.012);
    layer('Soil', DIALS.soil, 0.012);
    layer('Pot: terracotta', DIALS.terracotta, 0);
    layer('Pot: concrete', DIALS.concrete, 0);
    layer('Pot: stone', DIALS.stone, 0);
    layer('Pot: painted ceramic', DIALS.ceramic, 0);
    layer('Pot: glaze', DIALS.glaze, 0);
    layer('Stones in the soil', DIALS.pebbles, 0);
    layer('Moss', DIALS.moss, 0);
    slider('Soil particles', 0, 2, () => PARTICLES.density, (v) => {
      PARTICLES.density = v;
      this.buildPot();
    }, (v) => `${Math.round(v * 100)}%`);

    heading('Save');
    row([
      button('Save', () => {
        this.save();
        this.flash = 'Saved.';
      }),
      button('Restore', () => {
        const r = loadText(localStorage.getItem(this.saveKey));
        if (!r) {
          this.flash = 'Nothing saved yet.';
          return;
        }
        this.record = r;
        this.shown = progressOf(r);
        this.arch = buildArchitecture(currentSapling(r).settings);
        this.auto = false;
        this.applyPlant();
        this.buildPot();
        this.applyBackdrop();
        fillVariants();
        this.paintChooser();
        this.dirty = true;
        this.flash = 'Restored.';
        for (const input of p.querySelectorAll('input')) (input as Shown).show?.();
      }),
      button('Close', () => this.close()),
    ]);
    paint();
    return p;
  }

  private play(n: number, boss = false): void {
    for (let i = 0; i < n; i++) {
      const finished = boss || Math.random() < 0.6;
      this.record = addRun(this.record, { finished, boss: boss || (finished && Math.random() < 0.15), finds: Math.random() < 0.3 ? 1 : 0 });
    }
    this.auto = false;
  }

  private setPlant(plant: Plant): void {
    this.setSettings({ plant });
    this.applyPlant();
  }

  /** Put an owned sapling on display: it shows at its own growth, and runs now grow it. */
  private showSapling(i: number): void {
    this.record = chooseSapling(this.record, i);
    this.arch = buildArchitecture(this.sap.settings);
    this.shown = progressOf(this.record);
    this.motion.clear();
    this.applyPlant();
    this.dirty = true;
    if (!this.testing) this.save();
  }

  private setSettings(change: Partial<Sapling['settings']>): void {
    this.record = withSapling(this.record, { settings: { ...this.sap.settings, ...change } });
    this.arch = buildArchitecture(this.sap.settings);
    this.dirty = true;
  }

  private setRosette(change: Partial<RosetteSettings>): void {
    this.record = withSapling(this.record, { rosette: { ...this.sap.rosette, ...change } });
    this.applyFx();
    this.dirty = true;
  }

  // --- Effects -----------------------------------------------------------------------------------------

  private static readonly FX_DEFAULTS = {
    post: { ...POST },
    look: { key: 1, ambient: 1, shadows: 1, farina: 1, post: 1 },
    succ: { uTrans: 1, uBack: 1, uAO: 1, uVar: 1 },
  };

  private resetFx(): void {
    const d = TreeDemo3D.FX_DEFAULTS;
    Object.assign(POST, d.post);
    Object.assign(this.look3, d.look);
    for (const [k, v] of Object.entries(d.succ)) SUCCULENT_FX[k as keyof typeof d.succ].value = v;
    this.applyFx();
  }

  private loadFx(): void {
    this.resetFx();
    try {
      const o = JSON.parse(localStorage.getItem(FX_KEY) ?? 'null') as Record<string, Record<string, unknown>> | null;
      if (!o) return;
      const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(2, v)) : d);
      for (const k of Object.keys(POST) as PostKey[]) POST[k] = num(o.post?.[k], POST[k]);
      for (const k of Object.keys(this.look3) as (keyof typeof this.look3)[]) this.look3[k] = num(o.look?.[k], this.look3[k]);
      for (const k of Object.keys(TreeDemo3D.FX_DEFAULTS.succ) as (keyof typeof TreeDemo3D.FX_DEFAULTS.succ)[]) SUCCULENT_FX[k].value = num(o.succ?.[k], SUCCULENT_FX[k].value);
    } catch {
      // A broken save keeps the defaults.
    }
  }

  private saveFx(): void {
    const succ: Record<string, number> = {};
    for (const k of Object.keys(TreeDemo3D.FX_DEFAULTS.succ) as (keyof typeof TreeDemo3D.FX_DEFAULTS.succ)[]) succ[k] = SUCCULENT_FX[k].value;
    localStorage.setItem(FX_KEY, JSON.stringify({ post: POST, look: this.look3, succ }));
  }

  /** Lights and surfaces from the effect sliders (called before the lights exist, at load: then skipped). */
  private applyFx(): void {
    if (!this.key) return;
    this.key.intensity = 3.0 * this.look3.key;
    this.fill.intensity = 0.45 * this.look3.ambient;
    this.hemi.intensity = 0.35 * this.look3.ambient;
    this.scene.environmentIntensity = 0.55 * this.look3.ambient;
    this.key.shadow.intensity = this.look3.shadows;
    (this.contact.material as THREE.Material).opacity = this.look3.shadows;
    const plant = this.sap.settings.plant;
    const i = this.colour();
    const blush = this.sap.rosette.blush;
    if (plant === 'fern') applySucculentPalette(pick(FERN_PALETTES, i), this.succMat, this.look3.farina, blush * 0.5);
    else if (plant === 'flower') {
      const fl = pick(FLOWER_PALETTES, i);
      applySucculentPalette(FLOWER_LEAVES, this.succMat, this.look3.farina, blush * 0.3);
      applySucculentPalette(fl.petal, this.petalMat, this.look3.farina, blush);
    } else if (plant === 'lily' || plant === 'japanlily' || plant === 'zebra') applySucculentPalette(plant === 'zebra' ? ZEBRA_BRACT : LILY_SPATHE, this.petalMat, this.look3.farina, 0);
    else applySucculentPalette(pick(SUCCULENT_PALETTES, plant === 'succulent' ? SUCCULENT_COLOUR[i] ?? 0 : FLESHY[plant] ?? 0), this.succMat, this.look3.farina, blush);
    // Veined leaves for fern and flowering plant (a succulent's skin has none); streaked petals that glow
    // softly, not a halo.
    const sc = this.succMat.userData.colours as { uVeins: { value: number } };
    sc.uVeins.value = plant === 'fern' || plant === 'flower' ? 1 : 0;
    const pc = this.petalMat.userData.colours as { uStreaks: { value: number }; uSSS: { value: THREE.Color } };
    pc.uStreaks.value = 1;
    pc.uSSS.value.multiplyScalar(0.55);
    this.petalMat.sheen *= 0.35;
  }

  private setPot(i: number): void {
    this.record = { ...this.record, pot: Math.max(0, i) };
    this.buildPot();
  }

  // --- Looks -----------------------------------------------------------------------------------------

  /** The plant's leaves, stems and light: its blade and surfaces, how it is lit, the stem colour. */
  private applyPlant(): void {
    const look = this.look();
    const leafTex = leafTextures(look.leaf);
    const stem = stemTextures();
    const blade = (attr: THREE.InstancedBufferAttribute, crown: THREE.InstancedBufferAttribute): THREE.BufferGeometry => {
      const g = leafGeometry(look.leaf);
      g.setAttribute('aLeaf', attr);
      g.setAttribute('aCrown', crown);
      return g;
    };
    this.leaves.geometry.dispose();
    this.leaves.geometry = blade(this.leafAttr, this.crownAttr);
    for (const m of [this.leafMat]) {
      m.map = leafTex.map;
      m.bumpMap = leafTex.bump;
      m.bumpScale = look.leafBump;
      m.roughness = look.roughness;
      // Leaves catch the window as a sheen, not a mirror.
      m.envMapIntensity = 0.5;
      m.needsUpdate = true;
    }
    this.woodMat.map = stem.map;
    this.woodMat.bumpMap = stem.bump;
    // The painted bark's bump gives way to the photographed bark's normal as it blends in.
    this.woodMat.bumpScale = look.stemBump * (1 - DIALS.bark.blend.value);
    this.woodMat.color.copy(col(this.palette().bark));
    this.woodMat.needsUpdate = true;
    WIND.uCrown.value = 0;
    WIND.uCurl.value = look.curl;
    this.applyFx();
    this.motion.clear();
    this.dirty = true;
  }

  private buildPot(): void {
    for (const c of [...this.potGroup.children]) {
      this.potGroup.remove(c);
      c.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
    }
    const def = POTS3[this.record.pot] ?? POTS3[0]!;
    const { mesh, soilY, soilR, footY, rimR, wall, top } = potMesh(def);
    const soil = soilGroup(soilR, 7 + this.record.pot, (a, y) => wall(a, soilY + y), this.record.soil);
    soil.position.y = soilY;
    this.potGroup.add(mesh, soil);
    this.soilMesh = soil.children[0] as THREE.Mesh;
    // The plant stands in the soil; the pot stands on the studio floor.
    this.tree.position.y = soilY + 0.004;
    this.footY = footY;
    this.rimR = rimR;
    // In the plant's frame (its stem enters the soil at y 0); the soil a little above its highest lumps.
    const lift = soilY + 0.004;
    const soilHeight = soil.userData.heightAt as (x: number, z: number) => number;
    this.bowl = {
      rimTop: top - lift,
      soil: (x, z) => soilHeight(x, z) + soilY - lift,
      inner: (a, y) => wall(a, y + lift),
      outer: (y, a = 0) => Math.max(def.girth?.(y + lift) ?? 0, outerRadiusAt(def.outer, Math.min(0, y + lift))) * squareAt(def, a) * (1 + def.wobble * 0.75) + 0.004 + (y + lift > -0.004 ? (def.flare ?? 0) : 0),
      floor: footY - lift,
    };
    this.dirty = true;
    this.cove.position.y = footY - 0.0005;
    this.contact.position.y = footY + 0.0008;
    const footR = def.outer[1]![0];
    // The foot sits at 0.72 of the shadow's radius, on its tight edge.
    this.contact.scale.setScalar(footR * 2.75);
  }

  // --- Building the plant ----------------------------------------------------------------------------


  /**
   * The soil itself rises a little, damp and darker, round each foot, so the plant comes up out of it. The same
   * surface, so nothing sits on top of it. Little stones are left as they lie.
   */
  private buildFeet(feet: readonly Foot[]): void {
    const g = this.soilMesh?.geometry;
    if (!g) return;
    const pos = g.getAttribute('position');
    const col = g.getAttribute('color');
    const base = (g.userData.base ??= { pos: pos.array.slice(), col: col.array.slice() }) as { pos: Float32Array; col: Float32Array };
    pos.array.set(base.pos);
    col.array.set(base.col);
    for (let i = 0; this.record.soil !== 'stones' && i < pos.count; i++) {
      let w = 0;
      let lift = 0;
      for (const f of feet) {
        const dx = pos.getX(i) - f.x;
        const dz = pos.getZ(i) - f.z;
        // Not a round patch: its edge wanders with the angle, and its height is lumpy.
        const a = Math.atan2(dz, dx);
        const reach = (f.r * 1.5 + 0.008) * (1 + 0.4 * Math.sin(3 * a + f.x * 97) + 0.28 * Math.sin(5 * a + f.z * 131 + 1) + 0.16 * Math.sin(8 * a + f.x * 53));
        const k = Math.exp(-((Math.hypot(dx, dz) / reach) ** 2));
        w = Math.max(w, k);
        lift = Math.max(lift, k * Math.min(0.005, 0.0015 + f.r * 0.3) * (0.7 + 0.3 * Math.sin(a * 4 + dz * 300)));
      }
      pos.setY(i, pos.getY(i) + lift);
      const shade = 1 - 0.14 * w;
      col.setXYZ(i, col.getX(i) * shade, col.getY(i) * shade, col.getZ(i) * shade);
    }
    pos.needsUpdate = col.needsUpdate = true;
    g.computeVertexNormals();
  }

  /** The succulent's own stem (the tower's shows; a rosette's is hidden under its leaves): tapered, tan at the base, green up top. */
  private buildSucculentStem(feet: Foot[]): void {
    this.succStem.geometry.dispose();
    const st = succulentStem(this.sap.rosette, this.sap.settings.seed, this.drawn());
    if (this.sap.settings.plant !== 'succulent' || st.radius <= 0 || st.height < 0.004) {
      this.succStem.geometry = new THREE.BufferGeometry();
      return;
    }
    const rings = 24;
    const sides = 12;
    const pos: number[] = [];
    const nor: number[] = [];
    const colour: number[] = [];
    const idx: number[] = [];
    const base = new THREE.Color().setRGB(0.42, 0.34, 0.24, THREE.SRGBColorSpace);
    const top = new THREE.Color().setRGB(0.55, 0.62, 0.46, THREE.SRGBColorSpace);
    const c = new THREE.Color();
    const h = st.height + st.radius;
    if (this.bowl) footAt(this.bowl, [0, 0, 0], st.radius * 1.15, feet);
    for (let i = 0; i <= rings; i++) {
      const f = i / rings;
      // The first ring is under the soil, so the open end never shows.
      const y = i === 0 ? -BURY : f * h;
      const x = st.bendX * y * y;
      const z = st.bendZ * y * y;
      // Slope of the bend, to tilt each ring.
      const dx = 2 * st.bendX * y;
      const dz = 2 * st.bendZ * y;
      // Tapered, with faint swellings at the leaf nodes, closing in a rounded tip.
      const node = 1 + 0.08 * Math.cos((y / Math.max(1e-4, FORM_SHAPES.tower.step)) * Math.PI * 2);
      const r = st.radius * (1.15 - 0.3 * f) * node * (f > 0.92 ? Math.sqrt(Math.max(0, 1 - ((f - 0.92) / 0.08) ** 2)) : 1);
      c.copy(base).lerp(top, Math.min(1, f * 1.6));
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * Math.PI * 2;
        const nx = Math.cos(a);
        const nz = Math.sin(a);
        pos.push(x + nx * r, y - (nx * dx + nz * dz) * r, z + nz * r);
        nor.push(nx, 0, nz);
        colour.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < rings; i++) {
      for (let k = 0; k < sides; k++) {
        const a0 = i * (sides + 1) + k;
        const b0 = a0 + sides + 1;
        idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    this.succStem.geometry = g;
  }
  /** The fern's fronds and the flowering plant's stems as thin tubes, and the flower centres. */
  private buildSmallPlant(): void {
    const v = this.view!.small;
    this.smallStems.geometry.dispose();
    this.smallStems.geometry = stemTubes(v.stems);
    const plant = this.sap.settings.plant;
    const fl = pick(FLOWER_PALETTES, this.sap.colouring);
    const bud = new THREE.Color().setRGB(0.4, 0.55, 0.28, THREE.SRGBColorSpace);
    const eye = new THREE.Color().setRGB(fl.eye[0] / 255, fl.eye[1] / 255, fl.eye[2] / 255, THREE.SRGBColorSpace);
    const seed = new THREE.Color().setRGB(fl.seedHead[0] / 255, fl.seedHead[1] / 255, fl.seedHead[2] / 255, THREE.SRGBColorSpace);
    const c = new THREE.Color();
    const m = new THREE.Matrix4();
    const n = plant === 'flower' ? Math.min(24, v.eyes.length) : 0;
    const cup = new THREE.Color().setRGB(0.3, 0.42, 0.2, THREE.SRGBColorSpace);
    const qq = new THREE.Quaternion();
    const ax = new THREE.Vector3();
    const pp = new THREE.Vector3();
    const ss = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const e = v.eyes[i]!;
      if (e.stage >= 2) c.copy(seed);
      else c.copy(bud).lerp(eye, Math.min(1, e.stage));
      this.eyes.setColorAt(i, c);
      // Turned to face the way the flower does; a flat dome, wider than it is deep.
      qq.setFromUnitVectors(UP, ax.set(e.axis[0], e.axis[1], e.axis[2]).normalize());
      // A spent head swells into a round seed head.
      m.compose(pp.set(e.pos[0], e.pos[1], e.pos[2]), qq, ss.set(e.r, e.r * (e.stage >= 2 ? 1.5 : 0.7), e.r));
      this.eyes.setMatrixAt(i, m);
      // The cup below it, reaching back down to the stem.
      const cr = Math.max(e.r, 0.0024);
      m.compose(pp.set(e.pos[0] - e.axis[0] * 0.002, e.pos[1] - e.axis[1] * 0.002, e.pos[2] - e.axis[2] * 0.002), qq, ss.set(cr, cr, cr));
      this.calyx.setMatrixAt(i, m);
      this.calyx.setColorAt(i, c.copy(cup).multiplyScalar(e.stage >= 2 ? 0.8 : 1));
    }
    this.eyes.count = n;
    this.calyx.count = n;
    this.calyx.instanceMatrix.needsUpdate = true;
    // Their bounds move with the heads (a stale one culls them).
    this.eyes.computeBoundingSphere();
    this.calyx.computeBoundingSphere();
    if (this.calyx.instanceColor) this.calyx.instanceColor.needsUpdate = true;
    this.eyes.instanceMatrix.needsUpdate = true;
    if (this.eyes.instanceColor) this.eyes.instanceColor.needsUpdate = true;
  }

  /** The sculpted body of a mandrake or a Snapjaw (other plants have none). */
  private buildCreature(progress: number, rim: Rim | undefined): void {
    if (this.creature) {
      this.tree.remove(this.creature);
      this.creature.traverse((o) => (o as Partial<THREE.Mesh>).geometry?.dispose());
      this.creature = undefined;
    }
    const { plant, seed } = this.record.saplings[this.record.current]!.settings;
    if (progress <= 0 || !rim) return;
    if (plant === 'mandrake') this.creature = mandrakeMesh(seed, progress, rim);
    else if (plant === 'snapjaw') this.creature = snapjawMesh(seed, progress);
    if (this.creature) this.tree.add(this.creature);
  }

  private rebuild(): void {
    const progress = this.drawn();
    // The burro's tail needs to know where the rim is, to hang over it.
    const pot = POTS3[this.record.pot] ?? POTS3[0]!;
    const rim = this.bowl ? { r: outerRadiusAt(pot.outer, -0.004) + 0.004, y: this.bowl.rimTop, square: (a: number) => squareAt(pot, a) } : undefined;
    this.view = treeAt(this.record, progress, this.arch, rim);
    const drawn = PLANT_LOOKS[this.record.saplings[this.record.current]!.settings.plant];
    const feet = this.bowl ? groundView(this.view, this.bowl, { ...bladeExtent(drawn.leaf), curl: drawn.curl }) : [];
    this.buildSucculentStem(feet);
    this.buildFeet(feet);
    this.buildSmallPlant();
    this.buildCreature(progress, rim);
    this.dirty = false;
    const v = this.view;
    const look = this.look();

    // The leaves' mass as a soft ellipsoid: it tells how deep inside each leaf and piece of stem sits, and
    // (for a tree) lights the crown as one mass.
    const lo = new THREE.Vector3(Infinity, Infinity, Infinity);
    const hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    const tmpV = new THREE.Vector3();
    for (const l of v.leaves) {
      tmpV.set(l.p[0], l.p[1], l.p[2]);
      lo.min(tmpV);
      hi.max(tmpV);
    }
    if (!Number.isFinite(lo.x)) {
      lo.set(-0.05, 0, -0.05);
      hi.set(0.05, 0.1, 0.05);
    }
    const centre = lo.clone().add(hi).multiplyScalar(0.5);
    const half = hi.clone().sub(lo).multiplyScalar(0.5).max(new THREE.Vector3(0.05, 0.05, 0.05)).multiplyScalar(1.08);
    const inCrown = (p: Vec3): { x: number; y: number; z: number; depth: number } => {
      const x = (p[0] - centre.x) / half.x;
      const y = (p[1] - centre.y) / half.y;
      const z = (p[2] - centre.z) / half.z;
      return { x, y, z, depth: Math.max(0, Math.min(1, 1 - Math.hypot(x, y, z))) };
    };

    // Stems: rings along each limb (frames carried along the path so they never twist), wound so their
    // faces point outward.
    const pos: number[] = [];
    const nor: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const ao: number[] = [];
    const colour: number[] = [];
    const lyrUv: number[] = [];
    const lyrMask: number[] = [];
    const t = new THREE.Vector3();
    const n = new THREE.Vector3();
    const b = new THREE.Vector3();
    const prevT = new THREE.Vector3();
    const tmp = new THREE.Vector3();
    const woody = true;
    // A green shoot's colour as a multiplier of this plant's bark (vertex colours tint the bark).
    const barkC = col(this.palette().bark);
    const shoot = col([104, 138, 66]);
    const gm = [shoot.r / Math.max(0.02, barkC.r), shoot.g / Math.max(0.02, barkC.g), shoot.b / Math.max(0.02, barkC.b)] as const;
    const youthOf = (birth: number): number => 1 - Math.min(1, Math.max(0, (progress - birth) / 0.45));
    // Where children leave each limb (distance along it), so the parent swells and darkens a little there: one
    // grown wood, not tubes stuck together (owner 2026-12-11).
    const kids = new Map<number, { at: number; share: number; r: number }[]>();
    for (const lv of v.limbs) {
      const parent = lv.limb.parent >= 0 ? this.arch[lv.limb.parent] : undefined;
      if (!parent) continue;
      const parentR = parent.radius * (1 - lv.limb.attach * 0.8);
      const list = kids.get(parent.id) ?? [];
      list.push({ at: lv.limb.attach * parent.length, share: Math.min(1, lv.limb.radius / Math.max(1e-5, parentR)), r: lv.limb.radius });
      kids.set(parent.id, list);
    }
    // The photographed bark: whole repeats round each limb (no seam), the same world scale along it, so a twig
    // shows fine young skin and a trunk the mature bark at its own size; its ridges pushed into the trunk.
    const tile = DIALS.bark.tile.value;
    const ridges = heightField(SETS.barkMature);
    const relief = DIALS.bark.displace.value * DIALS.bark.blend.value;
    // One piece of wood (owner 2026-12-11: smooth one-piece joins): a branch's base takes its parent's tone,
    // greenness and bark, and its surface turns to face the way the parent's does, so no seam shows.
    const toneOf = (l: Limb): number => l.profile ? 1 : 0.9 + (((l.id * 0.6180339) % 1) * 0.18);
    const greenOf = (l: Limb): number => (woody ? Math.min(1, Math.max(youthOf(l.birth) ** 2 * 0.95, Math.min(1, Math.max(0, (l.depth - 1.5) / 2.5)) * 0.3)) : 0);
    // shortcut: a money tree's bark is smooth, so the photographed rough bark only shows faintly.
    const matureOf = (l: Limb): number => (woody ? Math.min(l.profile ? 0.06 : 0.3, Math.max(0, (l.radius - 0.003) / 0.009)) * (1 - youthOf(l.birth)) : 0);
    const pAxis = new THREE.Vector3();
    const pDir = new THREE.Vector3();
    const rad = new THREE.Vector3();
    for (const lv of v.limbs) {
      let pts = lv.points;
      let radii = lv.radii;
      // Extra rings at the trunk's foot, or the root flare is one straight cone between two points.
      if (woody && lv.limb.depth === 0 && pts.length > 1) {
        const [p0, p1] = [pts[0]!, pts[1]!];
        const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
        const at = [0.008, 0.018, 0.03, 0.045, 0.065, 0.09].filter((d) => d < len).map((d) => d / len);
        pts = [p0, ...at.map((k): Vec3 => [p0[0] + (p1[0] - p0[0]) * k, p0[1] + (p1[1] - p0[1]) * k, p0[2] + (p1[2] - p0[2]) * k]), ...pts.slice(1)];
        radii = [radii[0]!, ...at.map((k) => radii[0]! + (radii[1]! - radii[0]!) * k), ...radii.slice(1)];
      }
      const par = lv.limb.parent >= 0 ? this.arch[lv.limb.parent] : undefined;
      const pa = par ? alongLimb(par, lv.limb.attach) : undefined;
      if (pa) {
        pAxis.set(pa.p[0], pa.p[1], pa.p[2]);
        pDir.set(pa.d[0], pa.d[1], pa.d[2]);
      }
      const collar = (radii[0] ?? 0.002) * 6;
      const sides = lv.limb.depth === 0 ? 48 : lv.limb.depth === 1 ? 12 : lv.limb.depth === 2 ? 7 : 5;
      const base = pos.length / 3;
      const reps = repeatsRound(Math.PI * 2 * lv.limb.radius, tile);
      const mature = woody ? Math.min(1, Math.max(0, (lv.limb.radius - 0.003) / 0.009)) : 0;
      const joins = kids.get(lv.limb.id) ?? [];
      let along = 0;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[Math.max(0, i - 1)]!;
        const c = pts[Math.min(pts.length - 1, i + 1)]!;
        t.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]).normalize();
        if (i === 0) {
          n.set(0, 1, 0);
          if (Math.abs(t.y) > 0.9) n.set(1, 0, 0);
          n.crossVectors(t, n).normalize();
        } else {
          // Parallel transport: turn the last frame by the change in direction.
          const axis = tmp.crossVectors(prevT, t);
          const s = axis.length();
          if (s > 1e-6) n.applyAxisAngle(axis.normalize(), Math.asin(Math.min(1, s)));
        }
        prevT.copy(t);
        b.crossVectors(t, n).normalize();
        if (i > 0) {
          const q = pts[i - 1]!;
          along += Math.hypot(pts[i]![0] - q[0], pts[i]![1] - q[1], pts[i]![2] - q[2]);
        }
        let r = radii[i]!;
        // A branch swells into a collar where it leaves its parent, so the joint reads as grown, not stuck on.
        const w = par && woody ? Math.max(0, 1 - along / collar) ** 2 : 0;
        if (lv.limb.depth > 0 && woody) r *= 1 + 0.55 * w;
        // ...and its parent swells to meet it, most for a big branch (the branch bark ridge).
        let joint = 0;
        for (const j of joins) joint += j.share * Math.exp(-(((along - j.at) / (j.r * 3 + 0.004)) ** 2));
        if (woody) r *= 1 + 0.16 * Math.min(1.5, joint);
        const baseDark = lv.limb.depth > 0 ? Math.max(0, 1 - along / (radii[0]! * 4)) * 0.4 : 0;
        // How far this ring is from a round tube: buttresses at the foot, an uneven section, ridges on old wood.
        // A money tree's feet are smooth bottles (limbsAt swells them), not buttressed roots.
        const foot = lv.limb.depth === 0 && woody && lv.limb.bulb === undefined ? Math.max(0, 1 - along / 0.09) ** 2 : 0;
        const old = woody ? Math.max(0, 1 - lv.limb.depth / 2) * (1 - youthOf(lv.limb.birth)) : 0;
        const p = pts[i]!;
        const limbTone = par ? toneOf(lv.limb) + (toneOf(par) - toneOf(lv.limb)) * w : toneOf(lv.limb);
        // Deep inside the plant the stem is shaded; a tree's young shoots are greener.
        const at = inCrown(p);
        // Junctions sit darker (the crotch of a fork, the base of a branch).
        const shade = Math.min(1, Math.pow(at.depth, 0.7) * look.shade + (woody ? Math.min(1, joint) * 0.22 + baseDark * 0.15 : 0));
        const ownMask = lv.limb.profile ? matureOf(lv.limb) : mature * (1 - youthOf(lv.limb.birth));
        // Young wood is a green shoot that browns into bark as it ages (a seedling's stem is green all over).
        const youth = youthOf(lv.limb.birth);
        const ownGreen = woody ? Math.min(1, Math.max(youth * youth * 0.95, Math.min(1, Math.max(0, (lv.limb.depth - 1.5) / 2.5)) * 0.3 + (lv.grown < 1 ? (i / Math.max(1, pts.length - 1)) * 0.45 : 0))) : 0;
        // A money tree's trunk turns gradually green as it runs on into its shoot: no join to see.
        const turned = lv.limb.shoot === undefined ? 0 : Math.max(0, Math.min(1, (along / lv.limb.length - (lv.limb.shoot - 0.2)) / 0.24));
        const green = Math.max(par ? ownGreen + (greenOf(par) - ownGreen) * w : ownGreen, turned * turned * (3 - 2 * turned));
        const ageMask = (par ? ownMask + (matureOf(par) - ownMask) * w : ownMask) * (1 - green);
        for (let k = 0; k <= sides; k++) {
          const ang = (k / sides) * Math.PI * 2;
          const cx = Math.cos(ang);
          const sx = Math.sin(ang);
          const nx = n.x * cx + b.x * sx;
          const ny = n.y * cx + b.y * sx;
          const nz = n.z * cx + b.z * sx;
          const seed = lv.limb.id * 1.7;
          // Surface roots: a few uneven ridges running down into the soil.
          const roots = 0.85 * Math.max(0, Math.cos(ang * 3 + seed + along * 14)) ** 6 + 0.5 * Math.max(0, Math.cos(ang * 5 + seed * 2.3 - along * 22)) ** 10;
          const lump = 1 + foot * roots + old * (0.07 * Math.sin(ang * 2 + seed + along * 9) + 0.035 * Math.cos(ang * 9 + seed * 3 + along * 4));
          const lu = (k / sides) * reps;
          const lv2 = along / tile;
          const ridge = ridges && relief > 0 ? (ridges.at(lu, 1 - lv2) - 0.5) * relief * ageMask * Math.min(1, r / 0.012) : 0;
          // A ginseng root's skin: fine broken rings across it, and paler patches.
          const ring = lv.limb.profile ? Math.max(0, Math.sin(along * 560 + 2.5 * Math.sin(ang * 3 + seed + along * 40))) ** 6 * Math.max(0, Math.sin(ang * 2 + along * 95 + seed)) : 0;
          const mottle = lv.limb.profile ? Math.sin(ang * 3 + along * 37 + seed) * Math.sin(ang * 2 - along * 61) * 0.09 : 0;
          const rr = Math.min(r * lump + ridge - ring * 0.0006, foot > 0 ? this.rimR * 0.78 : Infinity);
          lyrUv.push(lu, lv2);
          lyrMask.push(ageMask);
          const vx = p[0] + nx * rr;
          const vy = p[1] + ny * rr;
          const vz = p[2] + nz * rr;
          pos.push(vx, vy, vz);
          if (w > 0.01 && pa) {
            // Near the parent the surface faces out from the parent's axis, as the parent's own does.
            rad.set(vx - pAxis.x, vy - pAxis.y, vz - pAxis.z);
            rad.addScaledVector(pDir, -rad.dot(pDir)).normalize();
            const k = w * 0.75;
            rad.multiplyScalar(k).add(tmpV.set(nx * (1 - k), ny * (1 - k), nz * (1 - k))).normalize();
            nor.push(rad.x, rad.y, rad.z);
          } else nor.push(nx, ny, nz);
          uv.push(k / sides, along * 3);
          ao.push(shade);
          // Each limb its own tone, and old wood paler on top where the light bleaches it.
          const tone = (limbTone + Math.max(0, ny) * old * 0.12 + mottle - ring * 0.3) * (1 - green) + green;
          colour.push((1 + (gm[0] - 1) * green) * tone, (1 + (gm[1] - 1) * green) * tone, (1 + (gm[2] - 1) * green) * tone);
        }
      }
      for (let i = 0; i < pts.length - 1; i++) {
        for (let k = 0; k < sides; k++) {
          const a0 = base + i * (sides + 1) + k;
          const b0 = a0 + sides + 1;
          idx.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aAO', new THREE.Float32BufferAttribute(ao, 1));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
    g.setAttribute('aLayerUv', new THREE.Float32BufferAttribute(lyrUv, 2));
    g.setAttribute('aLayerMask', new THREE.Float32BufferAttribute(lyrMask, 1));
    g.setIndex(idx);
    g.computeBoundingSphere();
    this.wood.geometry.dispose();
    this.wood.geometry = g;

    // The painted leaves.
    const pal = this.palette();
    const shades = pal.leaves.map(col);
    const young = col(pal.young);
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    const X = new THREE.Vector3();
    const Y = new THREE.Vector3();
    const Z = new THREE.Vector3();
    let nl = 0;
    const attr = this.leafAttr.array as Float32Array;
    const crown = this.crownAttr.array as Float32Array;
    for (const l of v.leaves) {
      if (nl >= MAX_LEAVES) break;
      Y.set(l.dir[0], l.dir[1], l.dir[2]);
      Z.set(l.up[0], l.up[1], l.up[2]);
      X.crossVectors(Y, Z).normalize();
      const len = l.size;
      m.makeBasis(X.multiplyScalar(len), Y.multiplyScalar(len), Z.multiplyScalar(len)).setPosition(l.p[0], l.p[1], l.p[2]);
      this.leaves.setMatrixAt(nl, m);
      const x = l.tint * (shades.length - 1);
      const k = Math.floor(x);
      c.copy(shades[k]!).lerp(shades[Math.min(shades.length - 1, k + 1)]!, x - k);
      // Young leaves are fresher and lighter.
      c.lerp(young, (1 - l.unfold) * 0.7);
      // No two leaves quite the same green: a slight shift of hue and lightness each.
      c.offsetHSL((((l.phase * 0.731) % 1) - 0.5) * 0.025, 0, (((l.phase * 1.913) % 1) - 0.5) * 0.05);
      const at = inCrown(l.p);
      this.leaves.setColorAt(nl, c);
      attr[nl * 4] = l.unfold;
      attr[nl * 4 + 1] = l.phase;
      attr[nl * 4 + 2] = l.asym;
      attr[nl * 4 + 3] = l.wide;
      // The mass's outward direction here (a little upward, as a dome is lit), and how deep inside it is.
      const ox = at.x / half.x;
      const oy = at.y / half.y + 0.2;
      const oz = at.z / half.z;
      const ol = Math.hypot(ox, oy, oz) || 1;
      crown[nl * 4] = ox / ol;
      crown[nl * 4 + 1] = oy / ol;
      crown[nl * 4 + 2] = oz / ol;
      crown[nl * 4 + 3] = Math.pow(at.depth, 0.6) * look.shade;
      nl++;
    }
    this.leaves.count = nl;
    this.leaves.instanceMatrix.needsUpdate = true;
    this.leaves.instanceColor!.needsUpdate = true;
    this.leafAttr.needsUpdate = true;
    this.crownAttr.needsUpdate = true;
    this.leaves.computeBoundingSphere();
  }

  // --- Per frame -------------------------------------------------------------------------------------

  private step(dt: number): void {
    this.time += dt;
    // The legendary pots move.
    this.potGroup.traverse((o) => (o.userData.tick as ((t: number) => void) | undefined)?.(this.time));
    WIND.uTime.value = this.time;
    // Growth: the auto-grow raises the record; otherwise the shown plant eases up to it at the growth speed.
    if (this.auto) {
      const next = Math.min(1, this.shown + this.speed * dt);
      this.record = withProgress(this.record, next);
      this.shown = next;
      if (next >= 1) this.auto = false;
      this.dirty = true;
    } else {
      const target = progressOf(this.record);
      if (Math.abs(target - this.shown) > 1e-5) {
        const stepBy = Math.max(this.speed * dt, Math.abs(target - this.shown) * Math.min(1, dt * 0.8));
        this.shown = target > this.shown ? Math.min(target, this.shown + stepBy) : Math.max(target, this.shown - stepBy * 4);
        this.dirty = true;
      }
    }
    const now = performance.now();
    if (this.dirty && (now - this.lastBuild > 70 || !this.view)) {
      this.rebuild();
      this.lastBuild = now;
    }
    // After any rebuild, so a new creature never shows its rest pose for a frame.
    (this.creature?.userData.tick as ((t: number) => void) | undefined)?.(this.time);
    SUCCULENT_FX.uTime.value = this.time;
    SUCCULENT_FX.uWind.value = WIND.uWind.value;
    this.stepPlantMotion(dt);
    if (!this.dragging) {
      this.idle += dt;
      this.yaw += this.spin * dt * 0.1;
      this.spin += ((this.idle > 2 ? 0.6 : 0) - this.spin) * Math.min(1, dt * 1.5);
    }
    // Frame the pot and the plant that has grown (its height and spread).
    let top = 0.12;
    let wide = Math.max(0.25, this.rimR * 1.05);
    for (const lv of this.view!.limbs) {
      for (const q of lv.points) {
        if (q[1] > top) top = q[1];
        const r = Math.hypot(q[0], q[2]);
        if (r > wide) wide = r;
      }
    }
    // The leaves reach past the stems (a fig's leaves are as long as a hand).
    // A succulent: its rosette's spread and height.
    for (const l of this.shownLeaves) {
      const ty = l.pos[1] + l.along[1] * l.length + l.thickness;
      if (ty > top) top = ty;
      const r = Math.hypot(l.pos[0] + l.along[0] * l.length, l.pos[2] + l.along[2] * l.length);
      if (r > wide) wide = r;
    }
    for (const l of this.view!.leaves) {
      const len = l.size;
      const ty = l.p[1] + Math.max(0, l.dir[1]) * len;
      if (ty > top) top = ty;
      const r = Math.hypot(l.p[0] + l.dir[0] * len, l.p[2] + l.dir[2] * len);
      if (r > wide) wide = r;
    }
    const h = top + this.tree.position.y + 0.03;
    const k = Math.min(1, dt * 2);
    const aspect = Math.max(0.6, Math.min(1.6, this.camera.aspect));
    // Aim between the pot's foot and the plant's top; zooming in moves the aim onto the plant itself (from the
    // soil to its top), so the camera closes in on the plant, not on the pot.
    const plantMid = (h + this.tree.position.y) * 0.5;
    const onPlant = Math.max(0, Math.min(1, (1.15 - this.zoom) / (1.15 - ZOOM_MIN)));
    const aim = (h + this.footY) * 0.5 * (1 - onPlant) + plantMid * onPlant;
    this.aimY += (aim - this.aimY) * k;
    // Room for the chooser along the bottom: the picture above it is shorter.
    const clear = 1;
    this.dist += (Math.min(6.5, (0.35 + Math.max((h - this.footY) * 2.4 * clear, (wide * 3.4) / aspect)) * this.zoom) - this.dist) * k;
    // Shadows follow the plant's size.
    const sc = this.key.shadow.camera;
    const span = Math.max(0.6, Math.max(h - this.footY, wide * 2) * 0.9);
    if (Math.abs(sc.right - span) > 0.05) {
      sc.left = sc.bottom = -span;
      sc.right = sc.top = span;
      sc.updateProjectionMatrix();
    }
    this.key.target.position.set(0, (h + this.footY) * 0.5, 0);
    for (const motes of this.dust) {
      const dp = motes.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < dp.count; i++) {
        // Each mote drifts at its own pace, rising slowly and wandering sideways.
        let y = dp.getY(i) + dt * (0.008 + (i % 7) * 0.0025);
        if (y > 1.6) y = -0.2;
        dp.setY(i, y);
        dp.setX(i, dp.getX(i) + Math.sin(this.time * 0.4 + i) * dt * 0.005);
        dp.setZ(i, dp.getZ(i) + Math.cos(this.time * 0.31 + i * 1.7) * dt * 0.004);
      }
      dp.needsUpdate = true;
    }
    const v = this.view!;
    const pot = POTS3[this.record.pot] ?? POTS3[0]!;
    const rosette = v.rosette.length;
    const sm = v.small;
    const what = this.sap.settings.plant === 'fern' ? `${sm.stems.length} fronds` : this.sap.settings.plant === 'flower' ? `${sm.eyes.length} flowers · ${sm.leaves.length} leaves` : `${rosette + v.leaves.length + sm.leaves.length} leaves`;
    this.status.innerHTML = `${this.look().name} · ${Math.round(this.shown * 100)}% grown · ${what}<br>${pot.family}, ${pot.name} · ${this.record.runs} runs · ${this.record.bosses} bosses · ${this.record.finds} finds${this.flash ? `<br><i>${this.flash}</i>` : ''}`;
    this.progressInput.show?.();
    if (this.auto !== this.wasAuto) {
      this.wasAuto = this.auto;
      this.refresh();
    }
  }

  /**
   * Motion that is not growth: the whole plant leans slowly towards the window (in its own frame, so turning
   * the pot shows it leaning back); each succulent leaf springs to where the rules put it (settling after it
   * grows or the sliders move) and breathes very slightly.
   */
  private stepPlantMotion(dt: number): void {
    const yaw = this.world.rotation.y;
    const lx = this.key.position.x;
    const lz = this.key.position.z;
    this.lean = leanTowards(this.lean, lx * Math.cos(yaw) - lz * Math.sin(yaw), lx * Math.sin(yaw) + lz * Math.cos(yaw), dt);
    this.tree.rotation.set(this.lean[1], 0, -this.lean[0]);
    const small = this.view?.small;
    if (small && (small.leaves.length || small.stems.length)) {
      // Fern and flowering plant: the rules place every part; the wind moves them in the shader.
      this.succ.set([]);
      this.fronds.set(small.leaves);
      this.petals.set(small.petals);
      this.shownLeaves = [...small.leaves, ...small.petals];
      return;
    }
    this.petals.set([]);
    const target = this.view?.rosette ?? [];
    for (const rank of this.motion.keys()) if (rank >= target.length) this.motion.delete(rank);
    const out: RosetteLeaf[] = [];
    for (const l of target) {
      const m = settle(this.motion.get(l.rank), l, dt);
      this.motion.set(l.rank, m);
      out.push({ ...l, tilt: m.tilt + Math.sin(this.time * 0.45 + l.phase) * 0.004, curl: m.curl });
    }
    this.shownLeaves = this.bowl ? groundBlades(rosetteInstances(out), this.bowl) : rosetteInstances(out);
    this.succ.set(this.shownLeaves);
    this.fronds.set([]);
  }

  private render(): void {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    // Set aside (the game settings are open over it): draw nothing at zero size.
    if (w < 2 || h < 2) return;
    const pr = this.renderer.getPixelRatio();
    if (this.canvas.width !== Math.round(w * pr) || this.canvas.height !== Math.round(h * pr)) {
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / Math.max(1, h);
      this.camera.updateProjectionMatrix();
    }
    const y = this.aimY;
    const camY = Math.max(this.footY + 0.03, y + Math.sin(this.pitch) * this.dist);
    this.camera.position.set(Math.sin(this.yaw) * Math.cos(this.pitch) * this.dist, camY, Math.cos(this.yaw) * Math.cos(this.pitch) * this.dist);
    this.camera.lookAt(0, y, 0);
    // Off centre to the right, clear of the panel, and up, clear of the chooser.
    this.camera.setViewOffset(w, h, this.testing ? -w * 0.13 : 0, 0, w, h);
    this.camera.updateMatrixWorld();
    // The window's direction in view space, for the succulent's light through its flesh.
    const toKey = this.key.position.clone().sub(this.key.target.position).normalize();
    SUCCULENT_FX.uKeyDir.value.copy(toKey).transformDirection(this.camera.matrixWorldInverse);
    SUCCULENT_FX.uKeyCol.value.copy(this.key.color).multiplyScalar(this.key.intensity * 0.35);
    if (this.look3.post > 0) {
      this.post.setSize(w, h);
      const lp = this.key.position.clone().project(this.camera);
      const focus = this.camera.position.distanceTo(new THREE.Vector3(0, y, 0));
      this.post.render(this.scene, this.camera, focus, this.time, new THREE.Vector2(lp.x * 0.5 + 0.5, lp.y * 0.5 + 0.5), this.scene.background as THREE.Color);
    } else this.renderer.render(this.scene, this.camera);
  }
}

export type { Vec3 };

const pick = <T>(list: readonly T[], i: number): T => list[((i % list.length) + list.length) % list.length]!;

/** Stem paths as one tapered tube mesh (5 sides; colour along each from base to tip). */
function stemTubes(paths: readonly StemPath[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c0 = new THREE.Color();
  const c1 = new THREE.Color();
  const c = new THREE.Color();
  const t = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const bin = new THREE.Vector3();
  for (const p of paths) {
    const pts = p.points;
    if (pts.length < 2) continue;
    c0.setRGB(p.c0[0], p.c0[1], p.c0[2], THREE.SRGBColorSpace);
    c1.setRGB(p.c1[0], p.c1[1], p.c1[2], THREE.SRGBColorSpace);
    const base = pos.length / 3;
    // Thick stalks are seen close: round them.
    const SIDES = p.r0 >= 0.004 ? 10 : 5;
    nrm.set(1, 0, 0);
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)]!;
      const b = pts[Math.min(pts.length - 1, i + 1)]!;
      t.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      // Carry the side direction along the path (parallel transport), so the tube does not twist.
      nrm.addScaledVector(t, -nrm.dot(t));
      if (nrm.lengthSq() < 1e-8) nrm.set(0, 0, 1).addScaledVector(t, -t.z);
      nrm.normalize();
      bin.crossVectors(t, nrm);
      const u = i / (pts.length - 1);
      const r = p.r0 + (p.r1 - p.r0) * u;
      c.copy(c0).lerp(c1, u);
      for (let k = 0; k < SIDES; k++) {
        const ang = (k / SIDES) * Math.PI * 2;
        const ox = Math.cos(ang) * nrm.x + Math.sin(ang) * bin.x;
        const oy = Math.cos(ang) * nrm.y + Math.sin(ang) * bin.y;
        const oz = Math.cos(ang) * nrm.z + Math.sin(ang) * bin.z;
        pos.push(pts[i]![0] + ox * r, pts[i]![1] + oy * r, pts[i]![2] + oz * r);
        col.push(c.r, c.g, c.b);
      }
      if (i > 0) {
        const r0 = base + (i - 1) * SIDES;
        const r1 = base + i * SIDES;
        for (let k = 0; k < SIDES; k++) {
          const k1 = (k + 1) % SIDES;
          idx.push(r0 + k, r1 + k, r0 + k1, r0 + k1, r1 + k, r1 + k1);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A record with every sapling (each at 0%, with its own seed) and every pot (the lab's buttons). */
function giveEverything(r: TreeRecord): TreeRecord {
  let out = r;
  for (const k of SAPLING_KINDS) out = giveSapling(out, k.key, 1 + Math.floor(Math.random() * 1e6));
  return { ...out, pots: unlockPots(out.pots, ...POTS3.map((p) => potId(p.family, p.name))), songs: [...ROOM_SONGS] };
}

/** The fleshy plants' places in SUCCULENT_PALETTES. */
const FLESHY: Partial<Record<Plant, number>> = { succulent: 0, aloe: 1, sedum: 2 };
/** The succulent's colourings (PlantChoices) in SUCCULENT_PALETTES: the echeveria, Moonstones, then the hybrids. */
const SUCCULENT_COLOUR = [0, 3, 4, 5, 6, 7, 8, 9];

/** A plant's colourings with a few colours each for the swatch. */
function colourChoices(plant: Plant): { name: string; colours: readonly (readonly [number, number, number])[] }[] {
  const leaf = (p: SucculentPalette) => ({ name: p.name, colours: [p.base, p.body, p.tip] });
  const one = (...colours: (readonly [number, number, number])[]) => [{ name: COLOURING_NAMES[plant][0]!, colours }];
  switch (plant) {
    case 'succulent': return SUCCULENT_COLOUR.map((k) => leaf(SUCCULENT_PALETTES[k]!));
    case 'aloe': case 'sedum': return [leaf(SUCCULENT_PALETTES[FLESHY[plant]!]!)];
    case 'snake': return one([30, 70, 46], [142, 170, 128], [214, 196, 82]);
    case 'zebra': return one([20, 66, 40], [226, 232, 196], [240, 200, 50]);
    case 'money': return one([46, 90, 36], [86, 132, 48], [162, 190, 96]);
    case 'aglaonema': return one([34, 82, 44], [190, 216, 172], [90, 140, 80]);
    case 'ficus': return one([22, 68, 26], [60, 120, 40], [186, 150, 112]);
    case 'japanlily': return one([18, 66, 30], [70, 130, 52], [248, 248, 240]);
    case 'sprout': return one([86, 140, 40], [150, 200, 70], [200, 230, 120]);
    case 'mandrake': return one([60, 84, 34], [164, 128, 84], [120, 134, 62]);
    case 'snapjaw': return one([96, 140, 60], [110, 40, 90], [240, 232, 200]);
    case 'lily': return one([30, 86, 40], [86, 140, 62], [248, 248, 240]);
    case 'fern': return FERN_PALETTES.map(leaf);
    case 'flower': return FLOWER_PALETTES.map((p) => ({ name: p.petal.name, colours: [p.petal.base, p.petal.body, p.eye] }));
  }
}

/** A round swatch of a few colours (sRGB 0..255; brighter-than-white painting values are clamped). */
function swatch(colours: readonly (readonly [number, number, number])[], size = 30): string {
  const css = (c: readonly [number, number, number]): string => `rgb(${c.map((v) => Math.max(0, Math.min(255, Math.round(v)))).join(',')})`;
  const stops = colours.map((c, i) => `${css(c)} ${Math.round((i / colours.length) * 100)}% ${Math.round(((i + 1) / colours.length) * 100)}%`).join(',');
  return `<span style="display:block;width:${size}px;height:${size}px;border-radius:50%;background:conic-gradient(${stops});border:1px solid rgba(238,243,244,.35)"></span>`;
}

const svg = (body: string): string => `<svg width="34" height="34" viewBox="0 0 34 34" fill="none" stroke="#eef3f4" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
/** Line drawings of each plant (proposals). */
const PLANT_ICONS: Record<Plant, string> = {
  succulent: svg('<path d="M17 27c-4-3-5-8-4-13 2 2 3 6 4 9 1-3 2-7 4-9 1 5 0 10-4 13z"/><path d="M15 26c-4 0-8-3-9-7 3 0 6 2 8 5"/><path d="M19 26c4 0 8-3 9-7-3 0-6 2-8 5"/><path d="M10 29h14"/>'),
  aloe: svg('<path d="M15 29C13 20 14 12 17 4c3 8 4 16 2 25M14 29C10 24 7 19 5 11c5 4 8 10 10 16M20 29c4-5 7-10 9-18-5 4-8 10-10 16"/><path d="M9 30h16"/>'),
  sedum: svg('<path d="M9 8h16l-2 7H11z"/><path d="M13 15c-3 4-4 9-4 15M17 15v16M21 15c3 3 4 8 4 13"/><path d="M9 20l2 1M9 25l2 1M17 20l-2 2M17 26l-2 2M24 20l-2 1M25 25l-2 1"/>'),
  snake: svg('<path d="M13 30C10 22 10 14 11 7c3 6 4 14 4 23M16 30C16 20 17 10 19 3c2 9 1 18 0 27M21 30c0-7 2-13 5-17 0 6-1 12-2 17"/>'),
  zebra: svg('<path d="M17 31V8"/><path d="M17 24c-6 1-10-2-12-6 6-1 10 1 12 6zM17 24c6 1 10-2 12-6-6-1-10 1-12 6zM17 15c-5 0-8-3-9-6 5 0 8 2 9 6zM17 15c5 0 8-3 9-6-5 0-8 2-9 6z"/><path d="M15 8l2-5 2 5z"/>'),
  money: svg('<path d="M15 31c4-4-2-7 2-11s-2-5 0-8M19 31c-4-4 2-7-2-11"/><path d="M17 12l-9-3M17 12L9 5M17 12l-2-9M17 12l4-9M17 12l9-6M17 12l9 1"/>'),
  lily: svg('<path d="M17 31V13"/><path d="M17 14c-6-3-5-9 0-12 5 3 6 9 0 12zM17 12V7"/><path d="M15 31c-6-2-10-7-10-13 6 2 9 6 10 13zM19 31c6-2 10-7 10-13-6 2-9 6-10 13z"/>'),
  aglaonema: svg('<path d="M17 31V12"/><path d="M17 16c-5-3-5-9 0-13 5 4 5 10 0 13zM17 24c-6 1-12-2-13-8 7 0 11 3 13 8zM17 24c6 1 12-2 13-8-7 0-11 3-13 8z"/><path d="M14 8l3 2 3-2M9 19l4 2M25 19l-4 2"/>'),
  ficus: svg('<path d="M13 31c-2-5 5-6 2-11M21 31c2-5-5-6-2-11M17 20v-4"/><path d="M8 16c-4-2-3-7 2-7 0-5 7-7 9-3 5-3 10 1 8 5 4 2 2 7-3 6z"/><path d="M9 31h16"/>'),
  japanlily: svg('<path d="M17 31V14"/><path d="M17 14c-8-3-8-11 0-13 8 2 8 10 0 13zM17 12V6"/><path d="M14 31c-7-1-11-6-11-12 7 1 11 5 11 12zM20 31c7-1 11-6 11-12-7 1-11 5-11 12z"/>'),
  sprout: svg('<path d="M17 31c0-8-4-10 0-18"/><path d="M17 13c-7 2-12-1-13-6 7-2 11 0 13 6zM17 13c5 1 10-2 11-8-6-1-10 2-11 8z"/><path d="M12 31h10"/>'),
  mandrake: svg('<path d="M12 31c-2-8 0-15 5-15s7 7 5 15"/><path d="M13 22l3 1M21 22l-3 1"/><circle cx="17" cy="27" r="1.6"/><path d="M17 16c-8-1-11-5-12-10 7 0 11 4 12 10zM17 16c8-1 11-5 12-10-7 0-11 4-12 10zM17 16c-3-5-3-10 0-14 3 4 3 9 0 14z"/>'),
  snapjaw: svg('<path d="M17 31c0-5-3-7-2-11"/><path d="M8 14c2-9 16-11 21-4l-4 2-3-2-3 3-3-2-3 3zM8 16c4 8 16 8 20-2l-4 1-3 3-3-2-3 3-3-2z"/><path d="M16 27c-5 1-9-1-11-5M18 27c5 1 9-1 11-5"/>'),
  fern: svg('<path d="M10 30c2-8 6-15 14-20 2-1 3 0 2 2-1 1-3 1-3 0"/><path d="M13 23l-4-2M15 19l-4-3M18 15l-3-4M14 24l4 0M17 20l4 0M20 16l3-1"/>'),
  flower: svg('<path d="M17 30V14"/><circle cx="17" cy="10" r="2"/><path d="M17 8c-1-3 2-3 0 0M19 10c3-1 3 2 0 0M17 12c1 3-2 3 0 0M15 10c-3 1-3-2 0 0"/><path d="M17 24c-3-1-6-1-8 1 3 1 6 1 8-1zM17 21c3-2 6-2 8 0-3 1-6 1-8 0z"/>'),
};
const LOCK_ICON = svg('<rect x="10" y="15" width="14" height="11" rx="1.5"/><path d="M13 15v-3a4 4 0 0 1 8 0v3"/>');

const ICON_SAPLING = svg('<path d="M17 27V15"/><path d="M17 17c-5 0-8-3-8-7 5 0 8 3 8 7zM17 14c4-1 7-4 7-8-5 0-7 4-7 8z"/><path d="M11 27h12"/>').replace('width="34" height="34"', 'width="26" height="26"');
const ICON_POT = svg('<path d="M8 12h18l-2.5 15h-13z"/><path d="M7 9h20v3H7z"/>').replace('width="34" height="34"', 'width="26" height="26"');
const ICON_STYLE = svg('<rect x="6" y="8" width="22" height="18" rx="1.5"/><circle cx="13" cy="14" r="2.5"/><path d="M6 23l7-6 5 4 4-3 6 5"/>').replace('width="34" height="34"', 'width="26" height="26"');
const ICON_MUSIC = svg('<path d="M13 24V9l12-3v15"/><circle cx="10" cy="24" r="3"/><circle cx="22" cy="21" r="3"/>').replace('width="34" height="34"', 'width="26" height="26"');
const ICON_NOTE = svg('<path d="M14 25V9l10-2v14"/><circle cx="11" cy="25" r="3"/><circle cx="21" cy="21" r="3"/>');
const ICON_SILENCE = svg('<path d="M14 25V9l10-2v14"/><circle cx="11" cy="25" r="3"/><circle cx="21" cy="21" r="3"/><path d="M7 7l20 20"/>');

/**
 * Every part of a plant moved clear of its pot and soil (the trunk and stem bases stay where they grow, and go on
 * down into the soil). Returns where they come up.
 */
function groundView(v: TreeView, b: Bowl, blade: { half: number; drip: number; curl: number }): Foot[] {
  const feet: Foot[] = [];
  for (const lv of v.limbs) {
    if (lv.limb.depth === 0) {
      const r = lv.radii[0] ?? 0;
      const buried = bury(b, lv.points, r, feet) as typeof lv.points;
      if (buried.length > lv.points.length) lv.radii = [r, ...lv.radii];
      lv.points = buried;
      continue;
    }
    lv.points = lv.points.map((p, i) => {
      const r = lv.radii[i] ?? 0;
      const q = clearOf(b, [p[0], p[1] - r, p[2]]);
      return [q[0], q[1] + r, q[2]];
    });
  }
  for (const l of v.leaves) {
    const rooted = footAt(b, l.p, 0.004, feet);
    l.p = clearOf(b, l.p);
    // A leaf straight from the soil starts a little under it (its narrow end would seem to stand on top).
    if (rooted) l.p = [l.p[0], l.p[1] - 0.012, l.p[2]];
    // As the shader draws it: each leaf its own curl and width (see LEAF_VERTEX).
    const bend = 0.45 + 1.1 * ((l.phase * 0.371) % 1);
    l.dir = clearBlade(b, l.p, l.dir, l.size, { up: l.up, half: blade.half * (1 + l.wide) * 1.12, drop: blade.drip + blade.curl * bend * l.unfold });
    l.up = square(l.up, l.dir);
  }
  const sm = v.small;
  for (const st of sm.stems) st.points = bury(b, clearStem(b, st.points), st.r0, feet) as typeof st.points;
  for (const l of sm.leaves) footAt(b, l.pos, Math.min(0.008, l.width * 0.2), feet);
  sm.leaves = groundBlades(sm.leaves, b);
  sm.petals = groundBlades(sm.petals, b);
  for (const e of sm.eyes) e.pos = clearOf(b, e.pos);
  return feet;
}

function groundBlades(ls: LeafInstance[], b: Bowl): LeafInstance[] {
  return ls.map((l) => {
    // A leaflet out on a frond moves with it; a leaf at the plant's base stays where it grows.
    const pos = Math.hypot(l.pos[0], l.pos[2]) > 0.03 ? clearOf(b, l.pos) : l.pos;
    const shape = { up: l.up, half: (l.width / l.length) * 0.5, drop: -l.curl * 0.5 };
    const along = clearBlade(b, pos, l.along, l.length, shape);
    // A leaflet hugging the lip, with no way to turn clear, is smaller there; failing that it rests above.
    let k = 1;
    while (k > 0.3 && bladeHits(b, pos, along, l.length * k, shape)) k *= 0.75;
    const at: V3 = bladeHits(b, pos, along, l.length * k, shape) ? [pos[0], b.rimTop + 0.006, pos[2]] : pos;
    return along === l.along && at === l.pos && k === 1 ? l : { ...l, pos: at, along, up: square(l.up, along), length: l.length * k, width: l.width * k };
  });
}

/** A face direction made square to a blade's direction again. */
function square(up: Vec3, d: Vec3): [number, number, number] {
  const k = up[0] * d[0] + up[1] * d[1] + up[2] * d[2];
  const u = [up[0] - d[0] * k, up[1] - d[1] * k, up[2] - d[2] * k] as const;
  const n = Math.hypot(u[0], u[1], u[2]) || 1;
  return [u[0] / n, u[1] / n, u[2] / n];
}

const UP = new THREE.Vector3(0, 1, 0);

/**
 * A flower's centre (owner 2026-12-11: flowers looked bad): a low dome packed with florets in the sunflower
 * spiral, each a small bump; the middle ones still closed (darker, greener), the ring around them open.
 */
function flowerDisc(): THREE.BufferGeometry {
  const RINGS = 22;
  const SEG = 72;
  const N = 260;
  const GOLD = Math.PI * (3 - Math.sqrt(5));
  const florets: [number, number][] = [];
  for (let k = 0; k < N; k++) {
    const rr = Math.sqrt((k + 0.5) / N);
    florets.push([Math.cos(k * GOLD) * rr, Math.sin(k * GOLD) * rr]);
  }
  const cell = 1.1 / Math.sqrt(N);
  const pos: number[] = [];
  const colour: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= RINGS; j++) {
    const rr = j / RINGS;
    for (let i = 0; i <= SEG; i++) {
      const a = (i / SEG) * Math.PI * 2;
      const x = Math.cos(a) * rr;
      const z = Math.sin(a) * rr;
      let near = 9;
      for (const f of florets) near = Math.min(near, Math.hypot(x - f[0], z - f[1]));
      const bump = Math.max(0, 1 - near / cell) ** 2 * 0.12 * (1 - rr * rr * 0.6);
      // A soft dome that rolls under at its edge.
      const y = Math.sqrt(Math.max(0, 1 - rr * rr)) * 0.55 + bump - (rr > 0.92 ? (rr - 0.92) * 2.5 : 0);
      pos.push(x * (1 + bump * 0.3), y, z * (1 + bump * 0.3));
      const closed = 1 - Math.min(1, rr / 0.45);
      const v = (0.72 + bump * 2.2) * (1 - closed * 0.35);
      colour.push(v * (1 - closed * 0.25), v, v * (1 - closed * 0.1));
    }
  }
  for (let j = 0; j < RINGS; j++) {
    for (let i = 0; i < SEG; i++) {
      const a = j * (SEG + 1) + i;
      const b = a + SEG + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** The green cup under a flower head: from the stem's width out to hold the head, five pointed sepals. */
function calyxCup(): THREE.BufferGeometry {
  const prof = [[0.12, -1.6], [0.16, -1.1], [0.3, -0.6], [0.62, -0.2], [0.9, 0.05], [0.82, 0.12]].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(prof, 30);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Sepal tips: the rim scalloped into five points.
    const a = Math.atan2(z, x);
    const lobe = Math.pow(Math.abs(Math.cos(a * 2.5)), 3);
    const top = Math.max(0, (y + 0.2) / 0.32);
    pos.setXYZ(i, x * (1 - top * 0.12 * (1 - lobe)), y + top * 0.12 * lobe, z * (1 - top * 0.12 * (1 - lobe)));
  }
  g.computeVertexNormals();
  return g;
}

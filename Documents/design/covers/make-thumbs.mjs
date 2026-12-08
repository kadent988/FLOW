// Draws the six cover thumbnails (Phase 3 of MENU_COVERS.md) as flat vintage-print SVGs, and the style board.
// Not shipped with the game. Run: node Documents/design/covers/make-thumbs.mjs
// These are composition and colour guides for the artist, not final art.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = dirname(fileURLToPath(import.meta.url));
const W = 1440;
const H = 2160;
const B = 64; // paper border
const ART = { x: B, y: 150, w: W - 2 * B, h: 1750 };

// Shared inks (style sheet) and each stage's ground and pop.
export const INK = { paper: '#EEE5CF', ink: '#1F2433', grey: '#8C8577', shade: '#D6CAAE' };
export const STAGES = [
  { n: '01', name: 'ORIGIN', ground: '#3F8C84', pop: '#E2674A', idea: 'One cell and its first duplicates in a crowded drop of water' },
  { n: '02', name: 'HUNT', ground: '#2E6A96', pop: '#C8402F', idea: 'A small fish above an enormous open jaw' },
  { n: '03', name: 'BREATHE', ground: '#E8C46C', pop: '#4E8A3A', idea: 'Sunlight sweeping a globe, leaves sprouting where it passes' },
  { n: '04', name: 'CIVILIZATION', ground: '#2A2948', pop: '#F0A23A', idea: 'A trail of lit cities on the night side, leading to a rocket lifting off' },
  { n: '05', name: 'EXPANSION', ground: '#241C40', pop: '#F3E3A0', idea: 'One bright star relighting a constellation in a dying galaxy' },
  { n: '06', name: 'ALONE', ground: '#EFE8D8', pop: '#1F2433', idea: 'Almost blank paper, a wandering trail of small shapes, one mark' },
];

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const f = (v) => v.toFixed(1);

/** A smooth wobbly closed shape (a cell, a puff, a leaf blob). */
function blob(x, y, r, rand, { wob = 0.12, n = 9, sx = 1, sy = 1, rot = 0 } = {}) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = r * (1 + (rand() * 2 - 1) * wob);
    const px = Math.cos(a) * k * sx;
    const py = Math.sin(a) * k * sy;
    pts.push([x + px * Math.cos(rot) - py * Math.sin(rot), y + px * Math.sin(rot) + py * Math.cos(rot)]);
  }
  const mid = (i) => {
    const p = pts[i % n];
    const q = pts[(i + 1) % n];
    return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  };
  let d = `M${f(mid(n - 1)[0])},${f(mid(n - 1)[1])}`;
  for (let i = 0; i < n; i++) d += `Q${f(pts[i][0])},${f(pts[i][1])} ${f(mid(i)[0])},${f(mid(i)[1])}`;
  return d + 'Z';
}

/** Two plates: colour fills, and the ink line printed slightly off register. */
class Plates {
  fill = [];
  ink = [];
  shape(d, colour, line = 0, extra = '') {
    if (colour) this.fill.push(`<path d="${d}" fill="${colour}" ${extra}/>`);
    if (line) this.ink.push(`<path d="${d}" fill="none" stroke="${INK.ink}" stroke-width="${line}" stroke-linejoin="round" stroke-linecap="round"/>`);
  }
  raw(svg, inkPlate = false) {
    (inkPlate ? this.ink : this.fill).push(svg);
  }
}

// --- the six compositions -------------------------------------------------------------------------

function origin(p, s) {
  const r = rng(11);
  const focal = { x: 720, y: 1330 };
  // Far cells: darker, no line.
  for (let i = 0; i < 70; i++) {
    const x = ART.x + r() * ART.w;
    const y = ART.y + r() * ART.h;
    p.shape(blob(x, y, 14 + r() * 30, r, { sx: 1.15, rot: -0.6 }), '#357A73');
  }
  // The crowd: packed, all drifting the same way, like a flock.
  const placed = [];
  const tones = ['#7DBFB3', INK.paper, '#5FA79C', '#7DBFB3'];
  for (let tries = 0; placed.length < 46 && tries < 6000; tries++) {
    const rr = 42 + r() * 95;
    const x = ART.x - 40 + r() * (ART.w + 80);
    const y = ART.y - 40 + r() * (ART.h + 80);
    if (Math.hypot(x - focal.x, y - focal.y) < 330 + rr) continue;
    if (placed.some((c) => Math.hypot(c.x - x, c.y - y) < (c.r + rr) * 1.08)) continue;
    placed.push({ x, y, r: rr });
  }
  for (const [i, c] of placed.entries()) {
    const tone = tones[i % tones.length];
    p.shape(blob(c.x, c.y, c.r, r, { sx: 1.12, rot: -0.6 }), tone, 6);
    p.shape(blob(c.x + c.r * 0.12, c.y - c.r * 0.08, c.r * 0.32, r, { wob: 0.2 }), tone === INK.paper ? '#9ECBC1' : INK.paper, 0);
    for (let k = 0; k < 3; k++) {
      const a = r() * 6.28;
      p.raw(`<circle cx="${f(c.x + Math.cos(a) * c.r * 0.6)}" cy="${f(c.y + Math.sin(a) * c.r * 0.55)}" r="${f(c.r * 0.06)}" fill="${INK.ink}" opacity="0.55"/>`);
    }
  }
  // Bubbles.
  for (let i = 0; i < 40; i++) p.raw(`<circle cx="${f(ART.x + r() * ART.w)}" cy="${f(ART.y + r() * ART.h)}" r="${f(4 + r() * 9)}" fill="${INK.paper}" opacity="0.85"/>`);
  // The focal cell and its first duplicates trailing behind, in the stage's pop.
  for (const [x, y, rr] of [[540, 1520, 52], [450, 1615, 40], [395, 1712, 30]]) {
    p.shape(blob(x, y, rr, r, { sx: 1.1, rot: -0.6 }), s.pop, 6);
    p.raw(`<circle cx="${x + 4}" cy="${y - 3}" r="${f(rr * 0.3)}" fill="${INK.ink}"/>`);
  }
  p.shape(blob(focal.x, focal.y, 160, r, { wob: 0.07, n: 11, sx: 1.06, rot: -0.6 }), s.pop, 8);
  p.shape(blob(focal.x + 18, focal.y - 14, 58, r, { wob: 0.12 }), INK.ink, 0);
  p.raw(`<circle cx="${focal.x + 36}" cy="${focal.y - 32}" r="14" fill="${INK.paper}"/>`);
  p.raw(`<path d="M${focal.x - 120},${focal.y - 40} Q${focal.x - 100},${focal.y - 120} ${focal.x - 30},${focal.y - 140}" fill="none" stroke="${INK.paper}" stroke-width="14" stroke-linecap="round" opacity="0.8"/>`);
}

function hunt(p, s) {
  const r = rng(22);
  // Light falling from the surface.
  for (const [x0, w0, x1, w1] of [[250, 90, 120, 260], [560, 70, 600, 240], [880, 110, 1050, 300], [1180, 60, 1340, 200]]) {
    p.raw(`<path d="M${x0},${ART.y} L${x0 + w0},${ART.y} L${x1 + w1},${ART.y + 1300} L${x1},${ART.y + 1300}Z" fill="#3F7DAA"/>`);
  }
  p.raw(`<path d="M${ART.x},${ART.y + 40} ${Array.from({ length: 14 }, (_, i) => `Q${ART.x + i * 95 + 47},${ART.y + 22} ${ART.x + (i + 1) * 95},${ART.y + 40}`).join(' ')}" fill="none" stroke="${INK.paper}" stroke-width="6" opacity="0.7"/>`, false);
  for (let i = 0; i < 26; i++) p.raw(`<circle cx="${f(ART.x + r() * ART.w)}" cy="${f(ART.y + r() * ART.h)}" r="${f(3 + r() * 6)}" fill="${INK.paper}" opacity="0.5"/>`);
  // The predator, white and red (as in the game), rising from the bottom right, mouth open.
  const U = [300, -190];
  const G = [-70, 10];
  const L = [260, 210];
  const body = `M-1300,-330 Q-500,-400 150,-270 Q300,-235 ${U} Q110,-70 ${G} Q120,100 ${L} Q200,330 -120,340 Q-600,400 -1300,360Z`;
  const mouth = `M${U} Q110,-70 ${G} Q120,100 ${L} Q330,10 ${U}Z`;
  const g = (inner) => `<g transform="translate(700,2010) rotate(-90) scale(1.65)">${inner}</g>`;
  p.raw(g(`<path d="${body}" fill="${INK.paper}"/><path d="M-1300,60 Q-500,120 60,60 Q-40,200 -120,340 Q-600,400 -1300,360Z" fill="#C4CFD6"/><path d="${mouth}" fill="${s.pop}"/><path d="${blob(-20, 10, 80, r, { sx: 0.7 })}" fill="${INK.ink}"/>`));
  // Teeth along both jaws, pointing into the mouth.
  const q = (a, c, b, t) => [(1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1]];
  let teeth = '';
  const centre = [160, 10];
  for (const [a, c, b] of [[U, [110, -70], G], [G, [120, 100], L]]) {
    for (let t = 0.08; t < 0.9; t += 0.11) {
      const [x, y] = q(a, c, b, t);
      const [x2, y2] = q(a, c, b, t + 0.05);
      const dx = centre[0] - x;
      const dy = centre[1] - y;
      const d = Math.hypot(dx, dy);
      const len = 34 + 26 * Math.sin(t * Math.PI);
      teeth += `<path d="M${f(x)},${f(y)} L${f(x2)},${f(y2)} L${f((x + x2) / 2 + (dx / d) * len)},${f((y + y2) / 2 + (dy / d) * len)}Z" fill="${INK.paper}" stroke="${INK.ink}" stroke-width="4" stroke-linejoin="round"/>`;
    }
  }
  p.raw(g(teeth));
  p.raw(g(`<path d="${body}" fill="none" stroke="${INK.ink}" stroke-width="8" stroke-linejoin="round"/><path d="${mouth}" fill="none" stroke="${INK.ink}" stroke-width="7"/><circle cx="40" cy="-190" r="15" fill="${INK.ink}"/><path d="M-260,-230 Q-200,-40 -270,170 M-320,-220 Q-260,-40 -330,160" fill="none" stroke="${INK.ink}" stroke-width="6" stroke-linecap="round"/><path d="M-700,-330 Q-640,-520 -460,-560 Q-500,-430 -440,-300" fill="${s.pop}" stroke="${INK.ink}" stroke-width="7" stroke-linejoin="round"/>`), true);
  // The small fish, alone in the open water, fleeing.
  const fx = 760;
  const fy = 720;
  p.raw(`<g transform="translate(${fx},${fy}) rotate(-12)"><path d="M-70,0 Q-20,-44 60,-6 Q70,0 60,6 Q-20,44 -70,0Z" fill="${INK.paper}" stroke="${INK.ink}" stroke-width="6" stroke-linejoin="round"/><path d="M58,0 L110,-36 Q96,0 110,36Z" fill="${INK.paper}" stroke="${INK.ink}" stroke-width="6" stroke-linejoin="round"/><circle cx="-38" cy="-6" r="6" fill="${INK.ink}"/></g>`, true);
  for (const [x, y, rr] of [[880, 690, 10], [915, 655, 7], [940, 620, 5]]) p.raw(`<circle cx="${x}" cy="${y}" r="${rr}" fill="none" stroke="${INK.paper}" stroke-width="3"/>`);
}

function globeLeaves(p, cx, cy, R, r, light, count, colours) {
  for (let i = 0; i < count; i++) {
    const a = -Math.PI / 2 + (r() - 0.5) * 1.5;
    const d = R * Math.sqrt(r()) * 0.98;
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d;
    if (!light(x, y)) continue;
    const rot = r() * 6.28;
    const len = 22 + r() * 30;
    const c = colours[i % colours.length];
    p.raw(`<g transform="translate(${f(x)},${f(y)}) rotate(${f((rot * 180) / Math.PI)})"><path d="M0,${-len} Q${len * 0.55},0 0,${len} Q${-len * 0.55},0 0,${-len}Z" fill="${c}" stroke="${INK.ink}" stroke-width="3.5"/><path d="M0,${-len * 0.8} L0,${len * 0.8}" stroke="${INK.ink}" stroke-width="2.5"/></g>`);
  }
}

function breathe(p, s) {
  const r = rng(33);
  const sun = { x: 400, y: 560 };
  // Sun with printed rays, and the light falling toward the globe.
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const a0 = a - 0.08;
    const a1 = a + 0.08;
    p.raw(`<path d="M${f(sun.x + Math.cos(a0) * 220)},${f(sun.y + Math.sin(a0) * 220)} L${f(sun.x + Math.cos(a) * 330)},${f(sun.y + Math.sin(a) * 330)} L${f(sun.x + Math.cos(a1) * 220)},${f(sun.y + Math.sin(a1) * 220)}Z" fill="#F3DC9C"/>`);
  }
  p.raw(`<path d="M${sun.x + 120},${sun.y + 160} L${sun.x + 340},${sun.y + 40} L1300,1300 L760,1300Z" fill="#F0D58C"/>`);
  p.raw(`<circle cx="${sun.x}" cy="${sun.y}" r="190" fill="${INK.paper}" stroke="${INK.ink}" stroke-width="7"/>`);
  // The globe, cropped by the bottom edge: lit on the sun's side, night beyond the curved edge of the light.
  const G = { x: 760, y: 2050, R: 900 };
  p.raw(`<circle cx="${G.x}" cy="${G.y}" r="${G.R + 26}" fill="#F5E6B8"/>`);
  p.raw(`<circle cx="${G.x}" cy="${G.y}" r="${G.R}" fill="#3C7090"/>`);
  for (const [x, y, rr, sx, rot] of [[400, 1350, 120, 1.5, 0.3], [800, 1225, 95, 1.4, -0.2], [540, 1690, 150, 1.35, 0.5], [1080, 1600, 120, 1.2, -0.4]]) {
    p.shape(blob(x, y, rr, r, { wob: 0.22, n: 12, sx, rot }), s.pop, 6);
  }
  const night = `M${G.x + 260},${G.y - G.R - 40} Q${G.x + 420},${G.y - 400} ${G.x + 330},${G.y + 60} L${ART.x + ART.w + 50},${ART.y + ART.h + 50} L${ART.x + ART.w + 50},${G.y - G.R - 40}Z`;
  p.raw(`<clipPath id="globe"><circle cx="${G.x}" cy="${G.y}" r="${G.R}"/></clipPath><path d="${night}" fill="#1E3550" opacity="0.9" clip-path="url(#globe)"/>`);
  p.raw(`<path d="${night}" fill="none" stroke="${INK.ink}" stroke-width="5" stroke-dasharray="2 14" stroke-linecap="round" clip-path="url(#globe)"/>`, true);
  // Sprigs standing up off the sunlit rim, smaller toward the night edge: growth following the light.
  for (let i = 0; i < 15; i++) {
    const a = -Math.PI + 0.35 + i * 0.085;
    const k = 1 - i / 15;
    const bx = G.x + Math.cos(a) * G.R;
    const by = G.y + Math.sin(a) * G.R;
    const len = 70 + 150 * k + r() * 30;
    const deg = (a * 180) / Math.PI + 90;
    const leaf = (side) => `<path d="M0,${f(-len * 0.55)} q${f(side * len * 0.42)},${f(-len * 0.1)} ${f(side * len * 0.5)},${f(-len * 0.42)} q${f(-side * len * 0.3)},${f(len * 0.02)} ${f(-side * len * 0.5)},${f(len * 0.42)}Z" fill="${side > 0 ? s.pop : '#7FB05A'}" stroke="${INK.ink}" stroke-width="4" stroke-linejoin="round"/>`;
    p.raw(`<g transform="translate(${f(bx)},${f(by)}) rotate(${f(deg)})"><path d="M0,10 L0,${f(-len)}" stroke="${INK.ink}" stroke-width="5" stroke-linecap="round"/>${leaf(1)}${leaf(-1)}</g>`, true);
  }
  p.raw(`<circle cx="${G.x}" cy="${G.y}" r="${G.R}" fill="none" stroke="${INK.ink}" stroke-width="8"/>`, true);
  // A few birds of paper, for scale.
  for (const [x, y, k] of [[980, 520, 1], [1080, 600, 0.7], [1150, 470, 0.55]]) p.raw(`<path d="M${x - 40 * k},${y} Q${x - 18 * k},${y - 22 * k} ${x},${y} Q${x + 18 * k},${y - 22 * k} ${x + 40 * k},${y}" fill="none" stroke="${INK.ink}" stroke-width="5" stroke-linecap="round"/>`, true);
}

function civilization(p, s) {
  const r = rng(44);
  for (let i = 0; i < 120; i++) p.raw(`<circle cx="${f(ART.x + r() * ART.w)}" cy="${f(ART.y + r() * 950)}" r="${f(1.5 + r() * 3.5)}" fill="${INK.paper}" opacity="${f(0.4 + r() * 0.6)}"/>`);
  const G = { x: 720, y: 2250, R: 1100 };
  p.raw(`<circle cx="${G.x}" cy="${G.y}" r="${G.R + 30}" fill="#3A3760"/><circle cx="${G.x}" cy="${G.y}" r="${G.R}" fill="#17162A"/>`);
  for (const [x, y, rr, sx] of [[420, 1500, 260, 1.6], [980, 1420, 230, 1.5], [700, 1780, 280, 1.8]]) p.shape(blob(x, y, rr, r, { wob: 0.22, n: 12, sx }), '#24233D');
  // A trail of lit cities joined by roads, rising to the launch site on the horizon.
  const trail = [[260, 1840], [380, 1700], [330, 1560], [480, 1450], [600, 1520], [700, 1390], [640, 1270], [720, 1180]];
  p.raw(`<path d="M${trail.map((q) => q.join(',')).join(' L')}" fill="none" stroke="${s.pop}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" opacity="0.9"/>`);
  for (const [i, [x, y]] of trail.entries()) {
    const big = 14 + (i % 3) * 7;
    p.raw(`<circle cx="${x}" cy="${y}" r="${big * 2.6}" fill="#3B3352"/><circle cx="${x}" cy="${y}" r="${big}" fill="${s.pop}" stroke="${INK.ink}" stroke-width="4"/>`);
  }
  for (let i = 0; i < 18; i++) p.raw(`<circle cx="${f(900 + r() * 400)}" cy="${f(1550 + r() * 300)}" r="${f(4 + r() * 5)}" fill="${s.pop}" opacity="0.45"/>`);
  // The rocket, lifting off, with a flame and a billow of paper smoke.
  const rx = 720;
  const ry = 800;
  for (const [x, y, rr] of [[600, 1150, 110], [820, 1140, 120], [700, 1100, 140], [520, 1080, 80], [900, 1080, 85], [720, 1010, 95]]) p.shape(blob(x, y, rr, r, { wob: 0.18 }), '#D9D2C2', 6);
  p.raw(`<path d="M${rx - 34},${ry + 210} Q${rx},${ry + 470} ${rx + 34},${ry + 210}Z" fill="${s.pop}" stroke="${INK.ink}" stroke-width="6"/><path d="M${rx - 16},${ry + 220} Q${rx},${ry + 360} ${rx + 16},${ry + 220}Z" fill="${INK.paper}"/>`, true);
  const body = `M${rx},${ry - 260} Q${rx + 95},${ry - 120} ${rx + 70},${ry + 200} L${rx - 70},${ry + 200} Q${rx - 95},${ry - 120} ${rx},${ry - 260}Z`;
  p.raw(`<path d="M${rx - 70},${ry + 90} L${rx - 150},${ry + 230} L${rx - 66},${ry + 200}Z M${rx + 70},${ry + 90} L${rx + 150},${ry + 230} L${rx + 66},${ry + 200}Z" fill="${s.pop}" stroke="${INK.ink}" stroke-width="6" stroke-linejoin="round"/><path d="${body}" fill="${INK.paper}" stroke="${INK.ink}" stroke-width="7" stroke-linejoin="round"/><circle cx="${rx}" cy="${ry - 60}" r="34" fill="#3A3760" stroke="${INK.ink}" stroke-width="6"/><path d="M${rx - 62},${ry + 120} L${rx + 62},${ry + 120}" stroke="${INK.ink}" stroke-width="6"/>`, true);
}

function star(x, y, r, points = 4, inner = 0.35) {
  let d = '';
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const k = i % 2 ? r * inner : r;
    d += `${i ? 'L' : 'M'}${f(x + Math.cos(a) * k)},${f(y + Math.sin(a) * k)}`;
  }
  return d + 'Z';
}

function expansion(p, s) {
  const r = rng(55);
  // A dying spiral galaxy behind everything.
  for (let i = 0; i < 9; i++) p.raw(`<ellipse cx="720" cy="1050" rx="${640 - i * 60}" ry="${300 - i * 26}" transform="rotate(${-25 + i * 14} 720 1050)" fill="none" stroke="#33295A" stroke-width="${40 - i * 3}" opacity="0.8"/>`);
  for (let i = 0; i < 160; i++) p.raw(`<circle cx="${f(ART.x + r() * ART.w)}" cy="${f(ART.y + r() * ART.h)}" r="${f(1.5 + r() * 3)}" fill="#7A6EA6" opacity="${f(0.3 + r() * 0.5)}"/>`);
  // A black hole, lower left.
  p.raw(`<circle cx="360" cy="1560" r="170" fill="none" stroke="#6E5E9E" stroke-width="22"/><circle cx="360" cy="1560" r="130" fill="#110D20" stroke="${INK.ink}" stroke-width="6"/>`);
  // Dim stars still waiting, and the relit constellation behind the bright one.
  const lit = [[300, 520], [470, 700], [420, 960], [640, 1140], [880, 1020]];
  const dim = [[1080, 1260], [1200, 1500], [980, 1650], [760, 1500]];
  p.raw(`<path d="M${dim.map((q) => q.join(',')).join(' L')}" fill="none" stroke="#5B5180" stroke-width="4" stroke-dasharray="10 16"/>`);
  for (const [x, y] of dim) p.raw(`<path d="${star(x, y, 26)}" fill="#5B5180"/>`);
  p.raw(`<path d="M${lit.map((q) => q.join(',')).join(' L')}" fill="none" stroke="${s.pop}" stroke-width="5"/>`);
  for (const [x, y] of lit) p.raw(`<path d="${star(x, y, 34)}" fill="${s.pop}" stroke="${INK.ink}" stroke-width="4"/>`);
  // The flow: one bright star, its trail curling back through the constellation.
  p.raw(`<path d="M880,1020 C1020,960 1120,820 1020,700 C930,600 980,520 1040,480" fill="none" stroke="${s.pop}" stroke-width="16" stroke-linecap="round" opacity="0.55"/>`);
  p.raw(`<circle cx="1040" cy="480" r="120" fill="#4A3E78"/><circle cx="1040" cy="480" r="80" fill="#7A6AAE"/>`);
  p.raw(`<path d="${star(1040, 480, 110, 8, 0.42)}" fill="${s.pop}" stroke="${INK.ink}" stroke-width="6" stroke-linejoin="round"/><circle cx="1040" cy="480" r="30" fill="${INK.paper}"/>`, true);
}

function alone(p) {
  const r = rng(66);
  const pastel = ['#9CCFC6', '#E59A8E', '#A9C98E', '#F2C68A', '#C8B9E8'];
  // A wandering trail from the lower left that thins out toward one small mark.
  const pts = [];
  let x = 260;
  let y = 1760;
  let a = -0.8;
  for (let i = 0; i < 64; i++) {
    const to = Math.atan2(560 - y, 1060 - x);
    a += (r() - 0.5) * 1.1 + Math.atan2(Math.sin(to - a), Math.cos(to - a)) * 0.18;
    x += Math.cos(a) * 26;
    y += Math.sin(a) * 26;
    pts.push([x, y]);
  }
  for (const [i, [px, py]] of pts.entries()) {
    if (i % 3 !== 0) continue;
    const k = 1 - i / pts.length;
    const sz = 20 + 44 * k * (0.5 + 0.5 * r());
    const c = pastel[(i / 3) % pastel.length | 0];
    const kind = (i / 3) % 4 | 0;
    const rot = f(r() * 90);
    let sh;
    if (kind === 0) sh = `<circle cx="${f(px)}" cy="${f(py)}" r="${f(sz)}"/>`;
    else if (kind === 1) sh = `<rect x="${f(px - sz)}" y="${f(py - sz)}" width="${f(sz * 2)}" height="${f(sz * 2)}" transform="rotate(${rot} ${f(px)} ${f(py)})"/>`;
    else if (kind === 2) sh = `<path d="M${f(px)},${f(py - sz)} L${f(px + sz)},${f(py + sz * 0.8)} L${f(px - sz)},${f(py + sz * 0.8)}Z" transform="rotate(${rot} ${f(px)} ${f(py)})"/>`;
    else sh = `<rect x="${f(px - sz * 1.4)}" y="${f(py - sz * 0.35)}" width="${f(sz * 2.8)}" height="${f(sz * 0.7)}" transform="rotate(${rot} ${f(px)} ${f(py)})"/>`;
    p.raw(`<g fill="${c}" opacity="${f(0.55 + 0.45 * k)}">${sh}</g>`);
  }
  const d = `M${pts.map(([px, py]) => `${f(px)},${f(py)}`).join(' L')}`;
  p.raw(`<path d="${d}" fill="none" stroke="${INK.ink}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`, true);
  const [ex, ey] = pts.at(-1);
  p.raw(`<circle cx="${f(ex)}" cy="${f(ey)}" r="11" fill="${INK.ink}"/><circle cx="${f(ex)}" cy="${f(ey)}" r="30" fill="none" stroke="${INK.ink}" stroke-width="2.5"/>`, true);
}

const DRAW = [origin, hunt, breathe, civilization, expansion, alone];

// --- the card -------------------------------------------------------------------------------------

function cover(i) {
  const s = STAGES[i];
  const p = new Plates();
  DRAW[i](p, s);
  const font = `font-family="Bahnschrift, 'DIN Condensed', 'Arial Narrow', sans-serif"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<defs>
  <filter id="hand" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.011" numOctaves="2" seed="${i + 3}"/><feDisplacementMap in="SourceGraphic" scale="9"/></filter>
  <filter id="mottle"><feTurbulence type="fractalNoise" baseFrequency="0.006" numOctaves="3" seed="${i + 9}"/><feColorMatrix values="0 0 0 0 0.1  0 0 0 0 0.1  0 0 0 0 0.12  0 0 0 0.22 -0.06"/></filter>
  <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="${i}"/><feColorMatrix values="0 0 0 0 0.12  0 0 0 0 0.1  0 0 0 0 0.08  0 0 0 0.55 -0.18"/></filter>
  <clipPath id="art"><rect x="${ART.x}" y="${ART.y}" width="${ART.w}" height="${ART.h}"/></clipPath>
</defs>
<rect width="${W}" height="${H}" fill="${INK.paper}"/>
<g clip-path="url(#art)">
  <rect x="${ART.x}" y="${ART.y}" width="${ART.w}" height="${ART.h}" fill="${s.ground}"/>
  <rect x="${ART.x}" y="${ART.y}" width="${ART.w}" height="${ART.h}" filter="url(#mottle)" opacity="${i === 5 ? 0.3 : 1}"/>
  <g filter="url(#hand)">${p.fill.join('\n')}</g>
  <g filter="url(#hand)" transform="translate(4 3)">${p.ink.join('\n')}</g>
</g>
<rect x="${ART.x}" y="${ART.y}" width="${ART.w}" height="${ART.h}" fill="none" stroke="${INK.ink}" stroke-width="5"/>
<rect x="${B / 2}" y="${B / 2}" width="${W - B}" height="${H - B}" fill="none" stroke="${INK.ink}" stroke-width="2"/>
<text x="${ART.x}" y="118" ${font} font-size="40" letter-spacing="10" fill="${INK.ink}">FLOW</text>
<text x="${ART.x + ART.w}" y="118" ${font} font-size="40" letter-spacing="6" fill="${INK.ink}" text-anchor="end">No. ${s.n}</text>
<text x="${W / 2}" y="2030" ${font} font-size="${s.name.length > 9 ? 96 : 120}" letter-spacing="${s.name.length > 9 ? 14 : 30}" fill="${INK.ink}" text-anchor="middle">${s.name}</text>
<rect width="${W}" height="${H}" filter="url(#grain)"/>
</svg>`;
}

// --- the style board ------------------------------------------------------------------------------

function board(files) {
  const sw = (c, label) => `<div class="sw"><i style="background:${c}"></i><span>${label}<br><code>${c}</code></span></div>`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>FLOW covers: style board</title><style>
body{margin:0;background:#2a2a2c;color:#eee;font:15px/1.5 "Segoe UI",system-ui,sans-serif}
main{max-width:1500px;margin:0 auto;padding:40px 32px 80px}
h1{font:300 34px Bahnschrift,sans-serif;letter-spacing:6px;margin:0 0 6px}
h2{font:400 15px Bahnschrift,sans-serif;letter-spacing:4px;color:#bbb;margin:44px 0 14px;text-transform:uppercase}
p.note{color:#aaa;max-width:900px}
.row{display:grid;grid-template-columns:repeat(6,1fr);gap:18px}
.row img{width:100%;display:block;box-shadow:0 8px 24px rgba(0,0,0,.45)}
.grey img{filter:grayscale(1)}
.small{display:flex;gap:14px}.small img{width:120px}
.sw{display:inline-flex;align-items:center;gap:10px;margin:0 22px 12px 0}.sw i{width:44px;height:44px;border-radius:4px;display:block;border:1px solid #0004}
.sw span{font-size:13px;color:#ccc}code{color:#999}
.cap{font-size:13px;color:#bbb;margin-top:8px}.cap b{color:#fff;letter-spacing:2px;font-weight:500}
</style></head><body><main>
<h1>FLOW &mdash; COVERS</h1>
<p class="note">Phase 3 thumbnails, flat vintage print. These are guides for composition, colour and the frame, drawn in code, not final art. Every concept and colour is a proposal until the owner signs it off.</p>
<h2>The set</h2>
<div class="row">${files.map((file, i) => `<div><img src="${file}"><div class="cap"><b>${STAGES[i].n} ${STAGES[i].name}</b><br>${STAGES[i].idea}</div></div>`).join('')}</div>
<h2>Squint test: greyscale</h2>
<div class="row grey">${files.map((file) => `<img src="${file}">`).join('')}</div>
<h2>Squint test: 120 px</h2>
<div class="small">${files.map((file) => `<img src="${file}">`).join('')}</div>
<h2>Shared inks</h2>
${sw(INK.paper, 'Paper')}${sw(INK.ink, 'Ink (line, lettering)')}${sw(INK.grey, 'Warm grey')}${sw(INK.shade, 'Paper shade')}
<h2>Per stage: ground + pop</h2>
${STAGES.map((s) => `<div>${sw(s.ground, `${s.n} ${s.name} ground`)}${sw(s.pop, 'pop')}</div>`).join('')}
</main></body></html>`;
}

const files = STAGES.map((s, i) => {
  const file = `${s.n}-${s.name.toLowerCase()}.svg`;
  writeFileSync(join(OUT, file), cover(i));
  return file;
});
writeFileSync(join(OUT, 'board.html'), board(files));
console.log('wrote', files.join(', '), 'and board.html');

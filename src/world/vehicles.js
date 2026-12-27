// 버스, 트럭, 배달 오토바이. 승용차는 cars.js, 사람은 people.js
import { Geo, KIND } from './geo.js';
import { rng } from '../util.js';
import { FONT } from './atlas.js';
import { buildCars, buildCab, paintCars, wheel } from './cars.js';
import { buildRider, seatPerson, stamp, setLevel, getLevel } from './people.js';
import { surface, smin, smax, ell, limb, box } from './sdf.js';

const BLACK = [0.012, 0.012, 0.014];

export function paintVehicles(A) {
  paintCars(A);
  const r = rng(31);
  // 버스 옆면: 오른쪽(R)에는 문이 있다. 창은 따로 뚫으므로 아래판과 위판만 쓰인다
  for (const side of ['L', 'R']) A.cell('bus_' + side, 1700, 500, (g, w, h, m) => {
    const K = w / 10.9;
    const rect = (c, e, x, y, ww, hh) => { g.fillStyle = c; g.fillRect(x, y, ww, hh); m.fillStyle = e; m.fillRect(x, y, ww, hh); };
    rect('#ffffff', 'rgb(0,232,255)', -6, -6, w + 12, h + 12);
    rect('#050607', 'rgb(0,250,0)', -6, h * 0.155, w + 12, h * 0.42);
    rect('#e4e7ea', 'rgb(0,200,0)', -6, h * 0.655, w + 12, h * 0.012);
    // 판 이음매, 점검구, 흙탕물
    for (let i = 1; i < 11; i++) { g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect((w * i) / 11, h * 0.575, 2, h); g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect((w * i) / 11 + 2, h * 0.575, 1.5, h); }
    g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 2;
    for (const x of [0.05, 0.33, 0.52]) g.strokeRect(w * x, h * 0.74, w * 0.085, h * 0.17);
    const q = g.createLinearGradient(0, h * 0.62, 0, h); q.addColorStop(0, 'rgba(50,42,34,0)'); q.addColorStop(1, 'rgba(30,25,20,.75)'); g.fillStyle = q; g.fillRect(-6, h * 0.62, w + 12, h);
    for (let i = 0; i < 420; i++) { g.fillStyle = `rgba(45,38,30,${r() * 0.2})`; g.fillRect(r() * w, h * r.range(0.68, 1), r.range(6, 60), r.range(1, 5)); }
    if (side === 'R') for (const x of [w * 0.42, w * 0.86]) {
      rect('#08090a', 'rgb(0,210,0)', x, h * 0.13, w * 0.105, h * 0.8);
      for (const k of [0.06, 0.53]) { rect('#8f8c7c', 'rgb(80,250,0)', x + w * 0.105 * k, h * 0.17, w * 0.043, h * 0.7); g.fillStyle = 'rgba(10,10,10,.55)'; g.fillRect(x + w * 0.105 * k, h * 0.7, w * 0.043, h * 0.17); }
    }
    if (side === 'L') { // 옆면 광고
      const ax = w * 0.3, aw = w * 0.38;
      rect('#d9c9b6', 'rgb(0,180,0)', ax, h * 0.7, aw, h * 0.19);
      g.fillStyle = '#6b1826'; g.font = `${h * 0.12}px ${FONT.jua}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('메리 크리스마스, 서울', ax + aw / 2, h * 0.8, aw * 0.9);
    }
    for (const [c, k] of [[g, 0], [m, 1]]) for (const x of side === 'R' ? [0.2, 0.76] : [0.8, 0.24]) { c.fillStyle = k ? 'rgb(0,30,0)' : '#030303'; c.beginPath(); c.arc(w * x, h * 0.845, 0.56 * K, 0, 7); c.fill(); }
  }, 4);
  A.cell('cargo', 520, 330, (g, w, h, m) => {
    g.fillStyle = '#c9cac6'; g.fillRect(-6, -6, w + 12, h + 12); m.fillStyle = 'rgb(0,175,0)'; m.fillRect(-6, -6, w + 12, h + 12);
    for (let x = 0; x < w; x += 26) { g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x, 0, 3, h); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x + 3, 0, 2, h); }
    g.font = `${h * 0.17}px ${FONT.black}`; g.textAlign = 'center'; g.fillStyle = '#1b3f78'; g.fillText('신속 배송', w * 0.5, h * 0.42);
    g.font = `${h * 0.085}px ${FONT.dohyeon}`; g.fillStyle = '#8f2a22'; g.fillText('냉장 · 냉동', w * 0.5, h * 0.56);
    const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0.35, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(38,30,22,.72)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { const y = h * r() * 0.5; g.fillStyle = `rgba(40,34,28,${r() * 0.18})`; g.fillRect(r() * w, y, r.range(1, 4), r.range(30, h * 0.6)); }
    for (const [x, y, ww, hh] of [[0, 0, w, 9], [0, h - 9, w, 9], [0, 0, 9, h], [w - 9, 0, 9, h]]) { g.fillStyle = '#85888a'; g.fillRect(x, y, ww, hh); }
  });
}

/** 버스 안: 불빛, 좌석, 퇴근하는 승객들 */
function interior(g, L, H, hw, num) {
  const r = rng([...num].reduce((a, c) => a * 31 + c.charCodeAt(0), 7));
  const E = 0.72, K = KIND.inside, k = H / 3.2;
  const o = (col, emi = E) => ({ col, emi, kind: K, gloss: 0.1 });
  const fy = 0.92 * k, cy = 2.74 * k;
  g.quad([-L / 2 + 0.1, fy, hw - 0.05], [L / 2 - 0.1, fy, hw - 0.05], [L / 2 - 0.1, fy, -hw + 0.05], [-L / 2 + 0.1, fy, -hw + 0.05], o([0.1, 0.1, 0.11]));
  g.quad([-L / 2 + 0.1, cy, -hw + 0.05], [L / 2 - 0.1, cy, -hw + 0.05], [L / 2 - 0.1, cy, hw - 0.05], [-L / 2 + 0.1, cy, hw - 0.05], o([0.5, 0.49, 0.45], 1.4));
  for (const s of [1, -1]) {
    g.quad([-L / 2 + 0.1, fy, s * (hw - 0.07)], [L / 2 - 0.1, fy, s * (hw - 0.07)], [L / 2 - 0.1, 1.5 * k, s * (hw - 0.07)], [-L / 2 + 0.1, 1.5 * k, s * (hw - 0.07)], { ...o([0.42, 0.41, 0.38]), n: [0, 0, -s] });
    for (let x = -L / 2 + 1.0; x < L / 2 - 1.2; x += 1.5) g.box(x + 0.6, cy - 0.025, s * 0.55, 1.2, 0.025, 0.11, { col: [1, 0.96, 0.87], emi: 3.2, faces: 'fkb' });
    g.tube([[-L / 2 + 0.6, 2.5 * k, s * 0.38], [L / 2 - 0.8, 2.5 * k, s * 0.38]], 0.016, 7, { ...o([0.55, 0.15, 0.03]), caps: false });
    for (let x = -L / 2 + 1.4; !getLevel() && num !== 'num03' && x < L / 2 - 1; x += 1.7) { // 시내버스도 고리는 드문드문
      g.box(x, 2.42 * k, s * 0.38, 0.03, 0.16, 0.005, { ...o([0.12, 0.12, 0.12]), faces: 'fk' });
      const ring = [];
      for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI * 2; ring.push([x + Math.cos(a) * 0.04, 2.3 * k + Math.sin(a) * 0.045, s * 0.38]); }
      g.tube(ring, 0.007, 5, { ...o([0.6, 0.17, 0.04]), caps: false });
    }
  }
  for (const x of [-L * 0.2, L * 0.08, L * 0.27]) g.tube([[x, fy, 0.3], [x, cy, 0.3]], 0.017, 8, { ...o([0.55, 0.15, 0.03]), caps: false });
  const village = num === 'num03';
  let who = Math.floor(r() * 5);
  const next = () => [0, 3, 1, 4, 2][who++ % 5]; // 같은 사람이 나란히 앉지 않게
  const seat = (x, z) => {
    // 등받이는 뒤로 젖혀진다: 위로 갈수록 뒤(-x)
    g.tube([[x - 0.13, fy + 0.42, z], [x - 0.17, fy + 0.75, z], [x - 0.215, fy + 1.08, z], [x - 0.225, fy + 1.15, z]], [[0.05, 0.2], [0.045, 0.205], [0.035, 0.18], [0.012, 0.13]], 14, o([0.028, 0.045, 0.085]));
    g.tube([[x - 0.23, fy + 1.13, z - 0.14], [x - 0.24, fy + 1.2, z - 0.09], [x - 0.24, fy + 1.2, z + 0.09], [x - 0.23, fy + 1.13, z + 0.14]], 0.013, 7, o([0.03, 0.03, 0.032]));
  };
  for (let x = -L * 0.43; x < L * 0.34; x += 0.84) for (const s of [1, -1]) {
    if (s > 0 && ((x > -L * 0.12 && x < 0) || x > L * 0.3)) continue; // 문 앞
    seat(x, s * 0.79);
    if (r.chance(0.82)) seatPerson(g, next(), r, [x, fy + 0.47, s * 0.79]);
    if (!village && s < 0) { seat(x, s * 0.36); if (r.chance(0.6)) seatPerson(g, next(), r, [x, fy + 0.47, s * 0.36]); }
  }
  for (let i = 0; i < (village ? 4 : 6); i++) { const s = r.pick([1, -1]); seatPerson(g, r.pick([7, 8]), r, [-L * 0.2 + (i * L * 0.5) / 6 + r.range(-0.1, 0.1), fy + 0.82, s * 0.16]); }
}

function buildBus(g, gl, L, H, num) {
  const W = 2.46, hw = W / 2, cr = 0.16, k = H / 3.2;
  for (const sg of [1, -1]) {
    const n = [0, 0, sg];
    const o = { cell: sg > 0 ? 'bus_R' : 'bus_L', gloss: 1, emi: 1.2, n, kind: KIND.body };
    // 옆면: 아래판, 위판, 창기둥. 창은 뚫려 있어 안이 보인다
    const X = (u) => -L / 2 + cr + (L - 2 * cr) * u, Y = (v) => 0.32 + (H - cr - 0.32) * v;
    const band = (v0, v1) => g.quad([X(0), Y(v0), sg * hw], [X(1), Y(v0), sg * hw], [X(1), Y(v1), sg * hw], [X(0), Y(v1), sg * hw], { ...o, sub: sg > 0 ? [0, v0, 1, v1] : [1, v0, 0, v1] });
    band(0, 0.425);
    band(0.845, 1);
    g.box(0, Y(0.42), sg * (hw + 0.004), L - 2 * cr, 0.03, 0.02, { col: BLACK, gloss: 0.6, faces: 'fkt' });
    const post = (u0, u1, col = BLACK) => { const a = sg > 0 ? u0 : 1 - u1, b = sg > 0 ? u1 : 1 - u0; g.box((X(a) + X(b)) / 2, (Y(0.42) + Y(0.85)) / 2, sg * (hw - 0.03), X(b) - X(a), Y(0.85) - Y(0.42), 0.055, { col, gloss: 0.9, faces: 'fklr' }); };
    post(0, 0.03);
    for (let i = 0; i < 7; i++) post(0.155 + i * 0.132, i === 6 ? 1 : 0.161 + i * 0.132);
    if (sg > 0) for (const u of [0.42, 0.472, 0.525, 0.86, 0.912]) post(u - 0.004, u + 0.004);
    g.box(0, Y(0.71), sg * (hw - 0.02), L - 2 * cr, 0.022, 0.03, { col: BLACK, gloss: 0.8, faces: 'fktb' });
    gl.quad([X(0.03), Y(0.425), sg * (hw - 0.004)], [X(0.97), Y(0.425), sg * (hw - 0.004)], [X(0.97), Y(0.845), sg * (hw - 0.004)], [X(0.03), Y(0.845), sg * (hw - 0.004)], { kind: KIND.pane, gloss: 1, n });
    for (const e of [1, -1]) for (let i = 0; i < 6; i++) { // 둥근 모서리
      const a0 = (i / 6) * Math.PI / 2, a1 = ((i + 1) / 6) * Math.PI / 2;
      const p = (a) => [e * (L / 2 - cr + Math.sin(a) * cr), sg * (hw - cr + Math.cos(a) * cr)];
      const [xa, za] = p(a0), [xb, zb] = p(a1);
      g.quad([xa, 0.32, za], [xb, 0.32, zb], [xb, H - cr, zb], [xa, H - cr, za], { gloss: 1, n: [e * Math.sin((a0 + a1) / 2), 0, sg * Math.cos((a0 + a1) / 2)] });
    }
    for (let i = 0; i < 6; i++) {
      const a0 = (i / 6) * Math.PI / 2, a1 = ((i + 1) / 6) * Math.PI / 2;
      const y = (a) => H - cr + Math.sin(a) * cr, z = (a) => sg * (hw - cr + Math.cos(a) * cr);
      g.quad([-L / 2 + 0.02, y(a0), z(a0)], [L / 2 - 0.02, y(a0), z(a0)], [L / 2 - 0.02, y(a1), z(a1)], [-L / 2 + 0.02, y(a1), z(a1)], { gloss: 1, n: [0, Math.sin((a0 + a1) / 2), sg * Math.cos((a0 + a1) / 2)] });
    }
    const nw = num === 'num03' ? 1.5 : 0.95, ny = 2.42 * k, nx = L * 0.2;
    const [na, nb] = sg > 0 ? [nx, nx + nw] : [nx + nw, nx];
    g.quad([na, ny, sg * (hw + 0.008)], [nb, ny, sg * (hw + 0.008)], [nb, ny + 0.34, sg * (hw + 0.008)], [na, ny + 0.34, sg * (hw + 0.008)], { cell: num, emi: 2.6, n });
    for (let i = 0; i < 5; i++) g.box(-L * 0.4 + i * L * 0.18, 0.78 * k, sg * (hw + 0.005), 0.09, 0.035, 0.01, { col: [1, 0.35, 0.03], emi: 0.7, faces: 'fk' });
  }
  interior(g, L, H, hw, num);
  g.quad([-L / 2, H, 1.1], [L / 2, H, 1.1], [L / 2, H, -1.1], [-L / 2, H, -1.1], { gloss: 0.9 });
  g.box(-L * 0.1, H + 0.14, 0, 2.4, 0.28, 1.7, { gloss: 0.6 });
  // 앞
  const f = L / 2 + 0.004;
  gl.quad([f, 1.15 * k, hw - cr], [f, 1.15 * k, -hw + cr], [f, H - 0.55, -hw + cr], [f, H - 0.55, hw - cr], { kind: KIND.pane, gloss: 1, n: [1, 0, 0] });
  g.quad([f + 0.006, H - 0.52, 0.8], [f + 0.006, H - 0.52, -0.8], [f + 0.006, H - 0.12, -0.8], [f + 0.006, H - 0.12, 0.8], { cell: num, emi: 2.6, n: [1, 0, 0] });
  g.quad([f, 0.32, hw - cr], [f, 0.32, -hw + cr], [f, 1.15 * k, -hw + cr], [f, 1.15 * k, hw - cr], { gloss: 1, n: [1, 0, 0] });
  g.quad([-L / 2, 0.32, -hw + cr], [-L / 2, 0.32, hw - cr], [-L / 2, H - cr, hw - cr], [-L / 2, H - cr, -hw + cr], { gloss: 1, n: [-1, 0, 0] });
  seatPerson(g, 5, rng(num.length * 91), [L / 2 - 0.95, 1.36 * k, -0.62]);
  for (const x of [-0.3, 0.26]) for (const z of [-1, 1]) wheel(g, x * L, z * (hw - 0.12), 0.46 * k, 0.27, 0.62);
  for (const z of [-1, 1]) {
    g.ball(f - 0.01, 0.78, z * 0.92, 0.05, 0.1, 0.18, { col: [1, 0.95, 0.86], emi: 26, kind: KIND.head }, 12);
    g.ball(-L / 2, 1.0, z * 1.0, 0.05, 0.17, 0.09, { col: [1, 0.03, 0.012], emi: 5, kind: KIND.tail }, 12);
    g.tube([[L / 2 - 0.1, H - 0.4, z * hw], [L / 2 + 0.24, H - 0.46, z * (hw + 0.16)], [L / 2 + 0.32, H - 0.8, z * (hw + 0.22)]], 0.022, 8, { col: BLACK });
    g.ball(L / 2 + 0.32, H - 1.02, z * (hw + 0.22), 0.055, 0.22, 0.12, { col: BLACK, gloss: 0.9 }, 12);
  }
}

function buildBike(g, gl) {
  const body = (x, y, z) => {
    let d = smax(ell(x, y, z, 0.58, 0.74, 0, 0.13, 0.36, 0.2), -ell(x, y, z, 0.42, 0.7, 0, 0.16, 0.42, 0.3), 0.03); // 앞 방패
    d = smin(d, limb(x, y, z, [0.56, 0.9, 0], [0.5, 1.02, 0], 0.075, 0.06), 0.06);
    d = smin(d, box(x, y, z, 0.16, 0.34, 0, 0.32, 0.055, 0.14, 0.05), 0.07); // 발판
    d = smin(d, ell(x, y, z, -0.36, 0.6, 0, 0.42, 0.17, 0.165), 0.09);
    d = smin(d, limb(x, y, z, [-0.55, 0.68, 0], [-0.92, 0.8, 0], 0.1, 0.05), 0.06);
    d = smin(d, smax(Math.abs(Math.hypot(x - 0.7, y - 0.27) - 0.32) - 0.012, Math.max(Math.abs(z) - 0.075, 0.33 - y), 0.02), 0.03); // 흙받이
    return d;
  };
  stamp(g, surface(body, [-1.0, 0.2, -0.28], [0.95, 1.12, 0.28], getLevel() ? 0.05 : 0.026, (x, y) => (y < 0.33 ? 1 : 0)), { 0: { col: [1, 1, 1], gloss: 1 }, 1: { col: [0.02, 0.02, 0.022], gloss: 0.4 } });
  g.tube([[0.02, 0.77, 0], [-0.3, 0.8, 0], [-0.62, 0.84, 0]], [[0.045, 0.12], [0.055, 0.14], [0.045, 0.13]], 14, { col: BLACK, gloss: 0.6 });
  for (const x of [0.7, -0.62]) {
    wheel(g, x, 0.03, 0.27, 0.06, 0.66); wheel(g, x, -0.03, 0.27, 0.06, 0.66);
    for (const s of [1, -1]) g.tube(x > 0 ? [[x, 0.27, s * 0.085], [0.58, 0.62, s * 0.07]] : [[x, 0.27, s * 0.1], [-0.42, 0.6, s * 0.1]], 0.02, 8, { col: [0.25, 0.26, 0.27], gloss: 1 });
  }
  g.tube([[-0.2, 0.3, 0.14], [-0.5, 0.3, 0.17], [-0.88, 0.42, 0.18]], [0.03, 0.05, 0.058], 12, { col: [0.05, 0.05, 0.052], gloss: 0.9 });
  // 배달통
  const bx = (x, y, z) => box(x, y, z, -0.8, 1.15, 0, 0.26, 0.25, 0.255, 0.045);
  stamp(g, surface(bx, [-1.1, 0.86, -0.3], [-0.5, 1.45, 0.3], getLevel() ? 0.09 : 0.042, (x, y, z) => (y > 1.32 && y < 1.345 ? 1 : 0)), { 0: { col: [0.03, 0.2, 0.19], gloss: 0.6 }, 1: { col: BLACK, gloss: 0.5 } });
  for (const s of [1, -1]) { g.box(-0.8, 1.11, s * 0.257, 0.32, 0.05, 0.004, { col: [0.7, 0.74, 0.72], emi: 0.14, faces: 'fk', gloss: 0.8 }); }
  g.box(-1.063, 1.1, 0, 0.004, 0.05, 0.36, { col: [0.7, 0.72, 0.7], emi: 0.2, faces: 'l' });
  g.tube([[0.44, 1.05, -0.33], [0.5, 1.05, -0.14], [0.5, 1.03, 0], [0.5, 1.05, 0.14], [0.44, 1.05, 0.33]], 0.015, 7, { col: BLACK });
  for (const s of [1, -1]) {
    g.tube([[0.49, 1.05, s * 0.2], [0.47, 1.2, s * 0.27]], 0.007, 5, { col: BLACK, gloss: 0.9 });
    g.ball(0.47, 1.24, s * 0.29, 0.02, 0.045, 0.065, { col: BLACK, gloss: 1 }, 12);
  }
  gl.quad([0.6, 0.98, -0.2], [0.6, 0.98, 0.2], [0.46, 1.4, 0.16], [0.46, 1.4, -0.16], { kind: KIND.pane, gloss: 1, n: [0.95, 0.31, 0] });
  g.quad([0.49, 1.08, -0.045], [0.49, 1.08, 0.045], [0.52, 1.2, 0.045], [0.52, 1.2, -0.045], { col: [0.5, 0.75, 1], emi: 2.2, n: [-1, 0.2, 0] });
  g.ball(0.685, 0.9, 0, 0.045, 0.06, 0.095, { col: [1, 0.96, 0.9], emi: 24, kind: KIND.head }, 12);
  g.ball(-0.95, 0.82, 0, 0.03, 0.035, 0.085, { col: [1, 0.03, 0.012], emi: 5, kind: KIND.tail }, 10);
  buildRider(g, { coat: { col: [1, 1, 1], gloss: 0.72, kind: KIND.rider, emi: 2 }, pants: { col: [0.017, 0.018, 0.022], gloss: 0.5 }, raincoat: true });
}

/** level 0: 가까운 차, 1: 먼 차와 바닥에 비친 차 */
export function buildVehicles(atlas, lv = 0) {
  setLevel(lv);
  const V = {};
  const mk = (name, info, fn) => {
    const g = new Geo(atlas), gl = new Geo(atlas);
    fn(g, gl);
    V[name] = { geo: g.build(), glass: gl.i.length ? gl.build() : null, ...info };
  };
  buildCars(mk, rng(808));
  const bus = (name, L, H, num) => mk(name, { L, W: 2.46, H, hy: 0.75, ty: 1.0, hz: 1.0, bus: true }, (g, gl) => buildBus(g, gl, L, H, num));
  for (const n of ['143', '401', '406', '421', '740', '110B']) bus('bus' + n, 10.9, 3.2, 'num' + n);
  bus('village', 8.7, 2.95, 'num03');
  mk('truck', { L: 5.1, W: 1.74, H: 2.35, hy: 0.8, ty: 0.75, hz: 0.62 }, (g, gl) => {
    g.box(-0.78, 1.42, 0, 3.36, 1.76, 1.72, { cell: 'cargo', gloss: 0.7, faces: 'fk' });
    g.box(-0.78, 1.42, 0, 3.36, 1.76, 1.72, { col: [0.45, 0.45, 0.43], gloss: 0.7, faces: 'lrt' });
    for (const x of [-2.46, 0.9]) for (const z of [-1, 1]) g.tube([[x, 0.54, z * 0.86], [x, 2.3, z * 0.86]], 0.02, 7, { col: [0.32, 0.33, 0.34], gloss: 0.9 });
    g.box(-0.78, 0.47, 0, 3.4, 0.13, 1.2, { col: BLACK });
    g.box(-0.5, 0.45, 0.72, 1.1, 0.05, 0.03, { col: [0.3, 0.3, 0.3], gloss: 0.8, faces: 'fkt' });
    g.box(-0.5, 0.45, -0.72, 1.1, 0.05, 0.03, { col: [0.3, 0.3, 0.3], gloss: 0.8, faces: 'fkt' });
    buildCab(g, gl, rng(55), 1.76);
    for (const s of [1, -1]) {
      wheel(g, -1.6, s * 0.74, 0.3, 0.2, 0.6);
      g.box(-1.6, 0.68, s * 0.72, 0.8, 0.02, 0.26, { col: BLACK, faces: 'tbfk' });
      g.box(-2.47, 0.62, s * 0.7, 0.04, 0.11, 0.26, { col: [1, 0.03, 0.012], emi: 5, kind: KIND.tail, faces: 'fklt' });
    }
  });
  mk('bike', { L: 1.95, W: 0.7, H: 1.8, hy: 0.9, ty: 0.82, hz: 0, bike: true }, buildBike);
  setLevel(0);
  return V;
}

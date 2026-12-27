// 건물과 길가 물건의 원형. 지역 좌표: x 0..w, y 위, z=0이 건물 앞면(+z가 도로)
import { rng } from '../util.js';
import { Geo, KIND } from './geo.js';
import { SHOPS, BLADES } from './atlas.js';
import { seatPerson, stampStanding } from './people.js';

const ROOM = {
  mart: [[0.86, 0.97, 1.0], 0.86], cafe: [[1.0, 0.7, 0.4], 0.88], pub: [[1.0, 0.6, 0.3], 0.91], diner: [[1.0, 0.82, 0.54], 0.62],
  pharmacy: [[0.88, 1.0, 0.95], 0.78], laundry: [[0.8, 0.93, 1.0], 0.7], realty: [[1.0, 0.9, 0.7], 0.5], bank: [[0.72, 0.88, 1.0], 0.72],
  bakery: [[1.0, 0.76, 0.42], 0.8], boutique: [[1.0, 0.8, 0.56], 0.62], bar: [[1.0, 0.3, 0.5], 0.62],
};
const METAL = [0.09, 0.095, 0.1];
const hex = (h) => [1, 3, 5].map((i) => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));

function shopfront(g, x0, w, shop, r, big = false) {
  const [, , fg, , room, style] = SHOPS[shop];
  const bg = SHOPS[shop][1];
  const [lc, li] = ROOM[room];
  const X0 = x0 + 0.14, X1 = x0 + w - 0.14, W = X1 - X0;
  const y0 = 0.32, y1 = 2.62, D = big ? 3.4 : 2.7;
  const em = (k) => ({ emi: li * k, gloss: 0.1 });
  // 가게 안
  g.front(X0, 0.14, W, y1 + 0.3 - 0.14, -D, { cell: 'in_' + room, col: lc.map((v) => 0.35 + v * 0.65), ...em(1), sub: W > 5 ? [0, 0, 1, 1] : [0.12, 0, 0.12 + W / 6, 1] });
  const side = room === 'realty' || room === 'boutique' ? [0.0, 0, 0.42, 1] : [0.52, 0, 0.98, 1];
  for (let i = 0; i < 3; i++) { // 옆벽: 안쪽이 밝고 유리 쪽으로 어두워진다
    const za = -D + (D * i) / 3, zb = -D + (D * (i + 1)) / 3, k = 0.62 - i * 0.17;
    const u = (t) => side[0] + (side[2] - side[0]) * t;
    g.quad([X0, 0.14, za], [X0, 0.14, zb], [X0, y1 + 0.3, zb], [X0, y1 + 0.3, za], { cell: 'in_' + room, col: lc, sub: [u(i / 3), 0, u((i + 1) / 3), 1], ...em(k) });
    g.quad([X1, 0.14, zb], [X1, 0.14, za], [X1, y1 + 0.3, za], [X1, y1 + 0.3, zb], { cell: 'in_' + room, col: lc, sub: [u(1 - (i + 1) / 3), 0, u(1 - i / 3), 1], ...em(k) });
  }
  g.quad([X0, 0.14, 0], [X1, 0.14, 0], [X1, 0.14, -D], [X0, 0.14, -D], { col: lc.map((v) => v * 0.3), ...em(0.35) });
  g.quad([X0, y1 + 0.3, -D], [X1, y1 + 0.3, -D], [X1, y1 + 0.3, 0], [X0, y1 + 0.3, 0], { col: lc.map((v) => v * 0.7), ...em(0.4) });
  const lamps = Math.max(1, Math.round(W / 1.7));
  for (let i = 0; i < lamps; i++) {
    const lx = X0 + (W * (i + 0.5)) / lamps;
    if (['cafe', 'pub', 'boutique', 'bar'].includes(room)) {
      g.tube([[lx, y1 + 0.3, -0.9], [lx, 2.35, -0.9]], 0.008, 4, { col: [0, 0, 0], caps: false });
      g.ball(lx, 2.27, -0.9, 0.085, 0.085, 0.085, { col: lc, emi: li * 11, kind: 0 }, 8);
    } else g.box(lx, y1 + 0.27, -1.2, 1.1, 0.04, 0.16, { faces: 'fb', col: lc, emi: li * 4.5 });
  }
  const nf = room === 'laundry' || room === 'bank' ? r.pick([0, 1]) : Math.floor(r.range(1, 4.4));
  const table = ['cafe', 'pub', 'diner', 'bar'].includes(room);
  for (let i = 0; i < nf; i++) {
    const x = X0 + 0.5 + ((W - 1) * (i + r())) / nf, z = r.range(-2.0, -1.45);
    if (table && r.chance(0.8)) { seatPerson(g, r.pick([0, 1, 2, 3, 4]), r, [x, 0.6, z], { emi: li * 0.42, yaw: r.pick([0.3, 2.8, 3.4, -0.4]) }); g.box(x, 0.36, z, 0.4, 0.48, 0.4, { col: [0.12, 0.07, 0.04], emi: li * 0.12, kind: 10, faces: 'flrt' }); } else stampStanding(g, r, [x, 0.12, z], { yaw: r.pick([0, 1.2, 3.1, -1.3, 4.4]), emi: li * 0.42 });
  }
  if (['cafe', 'pub', 'diner'].includes(room)) for (let i = 0; i < W / 1.6; i++) g.box(X0 + 0.8 + i * 1.6, 0.82, -1.0, 0.8, 0.05, 0.6, { col: [0.25, 0.14, 0.07], emi: li * 0.12, faces: 'ft' });
  // 유리 앞면의 창틀과 문
  g.box(x0 + w / 2, 0.19, 0.03, w - 0.1, 0.26, 0.14, { col: [0.16, 0.15, 0.14], gloss: 0.5, faces: 'ft' });
  const nm = Math.max(2, Math.round(W / 1.35));
  for (let i = 0; i <= nm; i++) g.box(X0 + (W * i) / nm, (y0 + y1) / 2, 0.02, i % nm ? 0.05 : 0.12, y1 - y0, 0.09, { col: METAL, gloss: 0.6, faces: 'flr' });
  g.box(x0 + w / 2, y1 + 0.02, 0.02, W, 0.09, 0.1, { col: METAL, gloss: 0.6, faces: 'fb' });
  const door = Math.floor(r() * nm);
  const dx = X0 + (W * (door + 0.86)) / nm;
  g.box(dx, 1.15, 0.1, 0.03, 0.55, 0.03, { col: [0.5, 0.5, 0.5], gloss: 0.9 });
  if (room === 'realty') for (let i = 0; i < 6; i++) g.front(X0 + 0.1 + i * (W / 6.3), 0.95 + 0.1 * (i % 2), 0.52, 0.74, 0.012, { cell: 'paper', emi: 0.35 });
  else if (r.chance(0.6)) g.front(X0 + 0.15, 1.3, 0.34, 0.48, 0.012, { cell: 'paper', emi: 0.25 });
  // 간판
  const sg = 0.7;
  g.box(x0 + w / 2, 2.72 + sg / 2 + 0.03, 0.1, w - 0.12, sg, 0.2, { cell: 'sign' + shop, emi: style === 'box' ? 0.95 : 2.6, side: { col: [0.06, 0.06, 0.06] } });
  // 차양
  if (r.chance(0.34)) {
    const c = r.pick([[0.35, 0.05, 0.04], [0.04, 0.14, 0.09], [0.5, 0.46, 0.38], [0.05, 0.07, 0.16]]);
    const n = Math.round(w / 0.4);
    for (let i = 0; i < n; i++) {
      const a = x0 + 0.05 + ((w - 0.1) * i) / n, b = x0 + 0.05 + ((w - 0.1) * (i + 1)) / n;
      const cc = i % 2 ? c : [0.55, 0.53, 0.48];
      g.quad([a, 2.42, 0.95], [b, 2.42, 0.95], [b, 2.72, 0.08], [a, 2.72, 0.08], { col: cc, gloss: 0.55 });
      g.quad([a, 2.24, 0.96], [b, 2.24, 0.96], [b, 2.42, 0.95], [a, 2.42, 0.95], { col: cc, gloss: 0.55 });
    }
  }
  // 성탄 전구
  if (r.chance(0.5)) {
    const cols = r.pick([[[1, 0.62, 0.24]], [[1, 0.2, 0.12], [0.2, 1, 0.4], [1, 0.65, 0.2], [0.3, 0.45, 1]], [[0.85, 0.92, 1]]]);
    const n = Math.round(w / 0.24);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      g.ball(x0 + 0.1 + (w - 0.2) * t, 2.62 - 0.13 * Math.abs(Math.sin(t * Math.PI * Math.max(1, Math.round(w / 1.5)))), 0.16, 0.024, 0.03, 0.024, { col: cols[i % cols.length], emi: 9, kind: KIND.twinkle }, 5);
    }
  }
  const c = hex(style === 'box' ? bg : fg);
  g.lights.push({ x: x0 + w / 2, w: W, col: lc.map((v, i) => v * li * 0.72 + c[i] * (style === 'box' ? 0.9 : 0.35)), sign: c.map((v) => v * (style === 'box' ? 1.5 : 0.5)) });
}

function closedShop(g, x0, w, shop, r) {
  const n = 26;
  for (let i = 0; i < n; i++) {
    const y = 0.16 + (2.46 * i) / n, h = 2.46 / n;
    const c = [0.17, 0.18, 0.19];
    g.quad([x0 + 0.12, y, 0.0], [x0 + w - 0.12, y, 0.0], [x0 + w - 0.12, y + h * 0.55, 0.035], [x0 + 0.12, y + h * 0.55, 0.035], { col: c, gloss: 0.6 });
    g.quad([x0 + 0.12, y + h * 0.55, 0.035], [x0 + w - 0.12, y + h * 0.55, 0.035], [x0 + w - 0.12, y + h, 0.0], [x0 + 0.12, y + h, 0.0], { col: c.map((v) => v * 0.8), gloss: 0.6 });
  }
  g.front(x0 + w * 0.3, 1.25, 0.3, 0.42, 0.04, { cell: 'paper' });
  g.box(x0 + w / 2, 3.1, 0.1, w - 0.12, 0.7, 0.2, { cell: 'sign' + shop, col: [0.22, 0.22, 0.22], side: { col: [0.05, 0.05, 0.05] } });
}

const WIN = ['dark', 'dark', 'dark', 'warm', 'warm', 'dim', 'curtain', 'white', 'tv', 'green'];
const WEMI = { dark: 0, warm: 0.5, white: 0.55, dim: 0.22, tv: 0.2, curtain: 0.42, green: 0.32 };

function upper(g, w, floors, wallCell, r, o = {}) {
  const base = 3.46;
  const fh = o.fh || 2.8;
  const H = base + floors * fh;
  const tint = o.tint || [1, 1, 1];
  g.wall(0, 2.7, w, H - 2.7, 0, wallCell, { col: tint, gloss: 0.4 });
  g.quad([0, -0.8, -9], [0, -0.8, 0], [0, H, 0], [0, H, -9], { cell: wallCell, col: tint, sub: [0, 0, 1, 1] });
  g.quad([w, -0.8, 0], [w, -0.8, -9], [w, H, -9], [w, H, 0], { cell: wallCell, col: tint, sub: [0, 0, 1, 1] });
  g.box(w / 2, H + 0.1, 0.02, w + 0.1, 0.24, 0.3, { col: [0.2, 0.19, 0.18], gloss: 0.4 });
  const n = Math.max(1, Math.round(w / (o.pitch || 2.15)));
  for (let f = 0; f < floors; f++) {
    const fy = base + f * fh;
    if (o.band && f) g.box(w / 2, fy - 0.12, 0.03, w, 0.1, 0.08, { col: [0.25, 0.23, 0.2], faces: 'ftb' });
    for (let i = 0; i < n; i++) {
      const ww = o.ww || r.range(1.15, 1.5), wh = o.wh || 1.3;
      const cx = (w * (i + 0.5)) / n;
      const t = r.pick(o.lit ? ['white', 'white', 'warm', 'dark', 'green', 'dark', 'dim'] : WIN);
      g.front(cx - ww / 2, fy + 0.75, ww, wh, 0.02, { cell: 'win_' + t, emi: WEMI[t] * r.range(0.6, 1.25), gloss: 0.9 });
      g.box(cx, fy + 0.7, 0.07, ww + 0.16, 0.07, 0.16, { col: [0.32, 0.3, 0.28], gloss: 0.5, faces: 'ftb' });
      g.box(cx, fy + 0.75 + wh + 0.03, 0.05, ww + 0.1, 0.06, 0.1, { col: [0.22, 0.2, 0.19], faces: 'fb' });
      if (!o.lit && r.chance(0.3)) for (let k = 0; k < 9; k++) g.box(cx - ww / 2 + (ww * (k + 0.5)) / 9, fy + 0.75 + wh * 0.3, 0.14, 0.018, wh * 0.6, 0.018, { col: [0.3, 0.3, 0.3], faces: 'f', gloss: 0.6 });
      if (!o.lit && r.chance(0.34)) {
        const ax = cx + (r.chance(0.5) ? 0.35 : -0.35);
        g.box(ax, fy + 0.36, 0.2, 0.78, 0.56, 0.32, { col: [0.27, 0.27, 0.25], gloss: 0.3 });
        g.ball(ax - 0.1, fy + 0.36, 0.37, 0.2, 0.2, 0.012, { col: [0.06, 0.06, 0.06] }, 12);
      }
    }
  }
  for (let i = 0; i < 2; i++) {
    const px = r.chance(0.5) ? 0.12 + i * 0.1 : w - 0.12 - i * 0.1;
    g.tube([[px, 2.7, 0.06], [px, H, 0.06]], 0.035, 6, { col: [0.27, 0.22, 0.08], caps: false, gloss: 0.5 });
  }
  return H;
}

function blade(g, x, y, i, h = 1.9) {
  const w = 0.66;
  const o = { cell: 'blade' + i, emi: 1.05, gloss: 0.5 };
  g.quad([x - 0.08, y, 0.95], [x - 0.08, y, 0.95 - w], [x - 0.08, y + h, 0.95 - w], [x - 0.08, y + h, 0.95], { ...o, sub: [1, 0, 0, 1] });
  g.quad([x + 0.08, y, 0.95], [x + 0.08, y, 0.95 - w], [x + 0.08, y + h, 0.95 - w], [x + 0.08, y + h, 0.95], o);
  g.box(x, y + h / 2, 0.955, 0.17, h + 0.06, 0.02, { col: [0.2, 0.2, 0.2], faces: 'f' });
  g.box(x, y + h + 0.03, 0.55, 0.17, 0.05, 0.85, { col: [0.2, 0.2, 0.2] });
}

const TINTS = { brick: [[1, 1, 1], [0.8, 0.85, 0.9], [1.15, 0.95, 0.8]], tile: [[0.8, 0.78, 0.74], [0.6, 0.58, 0.56]], stucco: [[0.75, 0.72, 0.68], [0.5, 0.52, 0.55], [0.8, 0.66, 0.5]], panel: [[1, 1, 1], [1.8, 1.6, 1.4]] };

export function buildProtos(atlas) {
  const r = rng(2024);
  const protosA = [];
  const N = SHOPS.length;
  for (let i = 0; i < 18; i++) {
    const g = new Geo(atlas);
    const wide = i % 3 === 2;
    const w = wide ? r.range(7.4, 9.6) : r.range(4.3, 6.4);
    const cell = r.pick(['brick', 'brick', 'tile', 'stucco', 'panel']);
    if (wide) {
      const cut = w * r.range(0.42, 0.58);
      shopfront(g, 0, cut, (i * 7) % N, r);
      shopfront(g, cut, w - cut, (i * 7 + 11) % N, r);
      g.box(cut, 1.4, 0.03, 0.26, 2.8, 0.12, { cell, col: [0.8, 0.8, 0.8] });
    } else if (i % 6 === 4 || i % 6 === 1) closedShop(g, 0, w, (i * 7) % N, r);
    else shopfront(g, 0, w, (i * 7) % N, r);
    for (const x of [0.07, w - 0.07]) g.box(x, 1.4, 0.03, 0.16, 2.9, 0.12, { cell, col: [0.8, 0.8, 0.8] });
    upper(g, w, Math.floor(r.range(1, 4)), cell, r, { tint: r.pick(TINTS[cell]), band: r.chance(0.5) });
    if (r.chance(0.6)) blade(g, r.chance(0.5) ? 0.25 : w - 0.25, 3.6, i % BLADES.length, r.range(1.5, 2.2));
    const geo = g.build();
    protosA.push({ w, geo });
  }
  // 불 꺼진 빌라 두 채: 쉬어 가는 어두움
  for (let i = 0; i < 4; i++) {
    const g = new Geo(atlas);
    const w = 5.6 + i * 0.7;
    g.wall(0, -0.3, w, 3.1, 0, 'brick', { gloss: 0.35 });
    g.box(w * 0.3, 1.15, 0.05, 1.1, 2.1, 0.1, { col: [0.1, 0.12, 0.13], gloss: 0.7 });
    g.box(w * 0.3, 2.42, 0.4, 1.7, 0.1, 0.9, { col: [0.3, 0.28, 0.26] });
    g.ball(w * 0.3, 2.32, 0.35, 0.09, 0.06, 0.09, { col: [1, 0.75, 0.42], emi: 7 }, 8);
    g.front(w * 0.6, 0.9, 1.4, 1.2, 0.02, { cell: 'win_' + ['dark', 'curtain', 'dim', 'warm'][i], emi: [0, 0.4, 0.25, 0.45][i], gloss: 0.9 });
    upper(g, w, 2 + (i % 2), i === 2 ? 'stucco' : 'brick', r, { band: true, tint: i === 2 ? [0.5, 0.52, 0.55] : [0.8, 0.8, 0.85] });
    g.lights.push({ x: w * 0.3, w: 1.6, col: [0.5, 0.36, 0.2], sign: [0, 0, 0] });
    protosA.push({ w, geo: g.build() });
  }
  const protosB = [];
  for (let i = 0; i < 9; i++) {
    const g = new Geo(atlas);
    const w = r.range(10, 17);
    const n = Math.round(w / 5);
    for (let k = 0; k < n; k++) shopfront(g, (w * k) / n, w / n, (i * 5 + k * 3 + 1) % N, r, true);
    const cell = r.pick(['tile', 'panel', 'stucco', 'brick']);
    upper(g, w, Math.floor(r.range(3, 7)), cell, r, { tint: r.pick(TINTS[cell]), fh: 3.2, lit: i % 3 !== 0, pitch: 2.4, ww: 1.9, wh: 1.7, band: true });
    for (let k = 0; k < 3; k++) if (r.chance(0.75)) blade(g, k % 2 ? w - 0.3 : 0.3 + k * 1.2, 3.7 + k * 1.4, (i * 3 + k) % BLADES.length, 2.6);
    protosB.push({ w, geo: g.build() });
  }
  return { protosA, protosB };
}

const one = (atlas, fn) => {
  const g = new Geo(atlas);
  fn(g);
  return g.build();
};

export function buildProps(atlas) {
  const r = rng(99);
  const P = {};
  // 전봇대와 30m 전깃줄
  P.pole = one(atlas, (g) => {
    g.tube([[0, 0, 0], [0, 9.2, 0]], [0.17, 0.12], 12, { col: [0.32, 0.31, 0.3], gloss: 0.45 });
    for (let i = 0; i < 6; i++) g.tube([[0, 0.35 + i * 0.22, 0], [0, 0.46 + i * 0.22, 0]], 0.178, 12, { col: i % 2 ? [0.02, 0.02, 0.02] : [0.62, 0.42, 0.02], caps: false, gloss: 0.5 });
    g.front(-0.1, 1.95, 0.24, 0.34, 0.18, { cell: 'paper' });
    g.box(0, 8.4, 0, 0.09, 0.09, 1.7, { col: [0.3, 0.3, 0.3] });
    g.box(0, 7.5, 0, 0.09, 0.09, 1.3, { col: [0.3, 0.3, 0.3] });
    for (const x of [-0.42, 0.42]) g.tube([[x, 6.6, 0.12], [x, 7.35, 0.12]], 0.24, 12, { col: [0.36, 0.37, 0.38], gloss: 0.5 });
    g.tube([[0, 5.5, 0], [0, 5.75, 0.7], [0, 5.8, 1.35]], 0.035, 6, { col: [0.3, 0.3, 0.3] });
    g.box(0, 5.8, 1.55, 0.22, 0.07, 0.62, { col: [0.4, 0.4, 0.4] });
    g.box(0, 5.755, 1.55, 0.17, 0.02, 0.52, { col: [1, 0.87, 0.66], emi: 14, faces: 'fb' });
    const wires = [[8.5, 0.75], [8.5, 0.3], [8.5, -0.35], [7.6, 0.55], [7.45, -0.4], [6.3, 0.16], [6.05, 0.2], [5.9, 0.12], [5.2, 0.17]];
    wires.forEach(([y, z], k) => {
      const pts = [];
      const sag = 0.35 + 0.11 * k + r() * 0.2;
      for (let i = 0; i <= 18; i++) { const t = i / 18; pts.push([t * 30, y - sag * 4 * t * (1 - t), z + 0.05 * Math.sin(t * 9 + k)]); }
      g.tube(pts, k > 4 ? 0.022 : 0.012, 4, { col: [0.015, 0.015, 0.016], caps: false, gloss: 0.5 });
    });
    for (let k = 0; k < 5; k++) { // 건물로 늘어진 인입선
      const x = r.range(-6, 6), pts = [];
      for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([x * t, 6.4 - t * 1.1 - 0.7 * 4 * t * (1 - t) * 0.4, -1.6 * t]); }
      g.tube(pts, 0.011, 4, { col: [0.015, 0.015, 0.016], caps: false });
    }
  });
  P.lampB = one(atlas, (g) => {
    g.tube([[0, 0, 0], [0, 8.8, 0], [0, 9.6, 0.5], [0, 9.8, 1.8]], [0.12, 0.08, 0.06, 0.05], 8, { col: [0.2, 0.22, 0.22], gloss: 0.6 });
    g.box(0, 9.8, 2.2, 0.32, 0.09, 0.95, { col: [0.3, 0.3, 0.3] });
    g.box(0, 9.745, 2.2, 0.26, 0.02, 0.85, { col: [1, 0.9, 0.74], emi: 20, faces: 'fb' });
  });
  P.tree = one(atlas, (g) => {
    const bark = { col: [0.13, 0.115, 0.1], gloss: 0.45, caps: false };
    const branch = (p, d, len, rad, depth) => {
      const pts = [p];
      let q = p, dir = d;
      for (let i = 0; i < 4; i++) {
        dir = [dir[0] + r.range(-0.16, 0.16), dir[1] + r.range(-0.04, 0.12), dir[2] + r.range(-0.16, 0.16)];
        const l = Math.hypot(...dir);
        dir = dir.map((v) => v / l);
        q = q.map((v, k) => v + (dir[k] * len) / 4);
        pts.push(q);
      }
      g.tube(pts, [rad, rad * 0.88, rad * 0.77, rad * 0.67, rad * 0.55], depth > 1 ? 4 : 7, bark);
      if (depth < 2) for (let k = 0; k < (depth ? 4 : 5); k++) {
        const a = r() * 6.28;
        branch(pts[depth ? 2 + (k % 3) : 3 + (k % 2)], [dir[0] + Math.cos(a) * 0.85, dir[1] * 0.75, dir[2] + Math.sin(a) * 0.85], len * r.range(0.45, 0.66), rad * 0.5, depth + 1);
      }
    };
    branch([0, 0, 0], [0, 1, 0], 4.2, 0.17, 0);
    for (let i = 0; i < 90; i++) { // 줄기에 감은 전구
      const t = i / 90;
      const a = t * 60;
      g.ball(Math.cos(a) * 0.2, 0.5 + t * 3.0, Math.sin(a) * 0.2, 0.028, 0.028, 0.028, { col: [1, 0.66, 0.3], emi: 9, kind: KIND.twinkle }, 4);
    }
  });
  P.fence = one(atlas, (g) => {
    g.box(3, 0.1, 0, 6.02, 0.2, 1.3, { col: [0.3, 0.29, 0.28], gloss: 0.6 });
    g.box(3, 1.02, 0, 6, 0.05, 0.05, { col: [0.5, 0.52, 0.53], gloss: 0.8 });
    g.box(3, 0.42, 0, 6, 0.04, 0.04, { col: [0.5, 0.52, 0.53], gloss: 0.8 });
    for (let i = 0; i < 30; i++) g.box(0.1 + i * 0.2, 0.7, 0, 0.022, 0.62, 0.022, { col: [0.45, 0.47, 0.48], gloss: 0.7, faces: 'flr' });
    for (const x of [0, 3]) { g.box(x, 0.6, 0, 0.08, 0.95, 0.08, { col: [0.4, 0.42, 0.43] }); g.box(x, 0.98, 0.045, 0.07, 0.1, 0.01, { col: [1, 0.5, 0.1], emi: 0.7, faces: 'f' }); }
  });
  const shelter = (name) => one(atlas, (g) => {
    for (const x of [-3, 0, 3]) g.box(x, 1.3, -0.7, 0.09, 2.6, 0.09, { col: METAL, gloss: 0.8 });
    g.box(0, 2.62, -0.1, 6.5, 0.1, 1.7, { col: [0.12, 0.13, 0.14], gloss: 0.7 });
    g.box(0, 2.56, 0, 5.8, 0.02, 0.1, { col: [1, 0.97, 0.9], emi: 5, faces: 'fb' });
    g.box(-1.1, 2.82, 0.75, 3.1, 0.4, 0.06, { cell: name, emi: 1.6, side: { col: [0.1, 0.1, 0.1] } });
    g.box(3.0, 1.32, 0.1, 0.14, 1.9, 1.24, { col: METAL });
    g.box(2.45, 1.32, -0.62, 1.15, 1.8, 0.12, { cell: 'ad1', emi: 1.9, side: { col: [0.1, 0.1, 0.1] } });
    g.box(-2.3, 1.32, -0.62, 1.15, 1.8, 0.12, { cell: 'ad0', emi: 1.9, side: { col: [0.1, 0.1, 0.1] } });
    g.box(-0.6, 0.5, -0.45, 1.9, 0.07, 0.4, { col: [0.35, 0.2, 0.1] });
    for (let i = 0; i < 2; i++) stampStanding(g, r, [-1.3 + i * 1.5, 0, 0.05 + (i % 2) * 0.3], { yaw: [0.2, -1.2, 3, -0.6][i], emi: 0.34 });
  });
  P.shelter0 = shelter('stopB0');
  P.shelter1 = shelter('stopB1');
  P.subway = one(atlas, (g) => {
    g.box(0, 1.0, -1.6, 7, 1.1, 0.1, { col: [0.4, 0.5, 0.5], gloss: 0.9 });
    for (const x of [-3.4, 3.4]) for (const z of [-1.6, 0.6]) g.box(x, 1.5, z, 0.16, 3, 0.16, { col: [0.3, 0.32, 0.33], gloss: 0.8 });
    g.box(0, 3.05, -0.5, 7.6, 0.14, 2.9, { col: [0.22, 0.25, 0.26], gloss: 0.8 });
    g.box(0, 2.95, -0.4, 6.4, 0.03, 0.2, { col: [0.95, 1, 0.98], emi: 7, faces: 'fb' });
    g.box(0, 3.42, 0.9, 4.2, 0.66, 0.1, { cell: 'subway', emi: 1.9, side: { col: [0.1, 0.1, 0.1] } });
    g.box(4.6, 1.9, 0.6, 0.5, 3.8, 0.34, { col: [0.32, 0.17, 0.04], emi: 1.4 });
    g.box(0, 0.9, -1.54, 6.6, 1.5, 0.02, { col: [0.8, 0.95, 0.9], emi: 0.55, faces: 'f' });
  });
  P.stopSign = [0, 1, 2, 3].map((i) => one(atlas, (g) => {
    g.tube([[0, 0, 0], [0, 2.9, 0]], 0.035, 8, { col: [0.5, 0.52, 0.52], gloss: 0.8 });
    g.box(0.36, 2.35, 0, 0.62, 0.84, 0.05, { cell: 'stopA' + i, emi: 0.35, gloss: 0.7, side: { col: [0.2, 0.2, 0.2] } });
  }));
  P.signal = one(atlas, (g) => {
    g.tube([[0, 0, 0], [0, 6.2, 0], [0, 6.5, 0.4], [0, 6.5, 4.4]], [0.12, 0.09, 0.07, 0.05], 8, { col: [0.25, 0.26, 0.26], gloss: 0.6 });
    for (const [y, c] of [[2.9, [1, 0.07, 0.03]], [2.6, [0.02, 0.05, 0.03]]]) { g.box(0.05, y, 0.2, 0.3, 0.29, 0.2, { col: [0.03, 0.03, 0.03] }); g.ball(0.05, y, 0.31, 0.1, 0.1, 0.02, { col: c, emi: c[0] > 0.5 ? 9 : 0.5 }, 10); }
    for (let i = 0; i < 4; i++) { const c = [[1, 0.05, 0.02], [0.05, 0.03, 0], [0.02, 0.04, 0.02], [0.01, 0.05, 0.03]][i]; for (const s of [-1, 1]) { g.box(0, 6.5, 2.4 + i * 0.36, 0.2, 0.36, 0.34, { col: [0.03, 0.03, 0.03] }); g.ball(s * 0.12, 6.5, 2.4 + i * 0.36, 0.02, 0.13, 0.13, { col: c, emi: i ? 0.3 : 12 }, 10); } }
  });
  const bag = (g, x, z, s, c) => { g.ball(x, 0.16 * s, z, 0.24 * s, 0.2 * s, 0.21 * s, { col: c, gloss: 0.85 }, 9); g.ball(x + 0.02, 0.36 * s, z, 0.06 * s, 0.07 * s, 0.06 * s, { col: c, gloss: 0.8 }, 6); };
  const plant = (g, x, z) => { g.tube([[x, 0, z], [x, 0.36, z]], [0.13, 0.19], 9, { col: [0.3, 0.13, 0.07], gloss: 0.5 }); for (let i = 0; i < 9; i++) { const a = i * 2.4; g.tube([[x, 0.34, z], [x + Math.cos(a) * 0.14, 0.7, z + Math.sin(a) * 0.14], [x + Math.cos(a) * 0.3, 0.82 + 0.05 * (i % 3), z + Math.sin(a) * 0.3]], [0.03, 0.05, 0.005], 4, { col: [0.03, 0.08, 0.035], gloss: 0.7 }); } };
  P.clutter = [
    one(atlas, (g) => { bag(g, 0, 0, 1, [0.62, 0.62, 0.6]); bag(g, 0.42, 0.08, 0.85, [0.6, 0.45, 0.12]); bag(g, 0.2, 0.3, 0.7, [0.5, 0.5, 0.5]); g.box(-0.5, 0.22, 0, 0.44, 0.42, 0.34, { col: [0.36, 0.24, 0.13] }); }),
    one(atlas, (g) => { plant(g, 0, 0); plant(g, 0.55, 0.05); plant(g, 1.05, -0.02); }),
    one(atlas, (g) => { g.quad([-0.3, 0, 0.3], [0.3, 0, 0.3], [0.3, 1.0, 0.05], [-0.3, 1.0, 0.05], { cell: 'ad0', emi: 0.55, gloss: 0.6 }); g.quad([0.3, 0, -0.2], [-0.3, 0, -0.2], [-0.3, 1.0, 0.04], [0.3, 1.0, 0.04], { col: [0.1, 0.1, 0.1] }); }),
    one(atlas, (g) => { g.front(-0.42, 0, 0.84, 1.55, 0, { cell: 'xtree', emi: 2.4, kind: KIND.cutout }); g.quad([0, 0, 0.42], [0, 0, -0.42], [0, 1.55, -0.42], [0, 1.55, 0.42], { cell: 'xtree', emi: 2.4, kind: KIND.cutout }); }),
    one(atlas, (g) => { for (const x of [0, 0.7]) { g.tube([[x, 0, 0.2], [x, 0.62, 0.2]], [0.17, 0.025], 10, { col: [0.75, 0.13, 0.03], gloss: 0.6 }); g.tube([[x, 0.28, 0.2], [x, 0.4, 0.2]], [0.112, 0.082], 10, { col: [0.8, 0.8, 0.78], caps: false }); } }),
    one(atlas, (g) => { for (let i = 0; i < 4; i++) g.box(0, 0.42 + i * 0.05, 0, 0.42, 0.04, 0.42, { col: [0.55, 0.08, 0.06], gloss: 0.7 }); g.box(0, 0.86, -0.2, 0.42, 0.46, 0.04, { col: [0.55, 0.08, 0.06], gloss: 0.7 }); for (const x of [-0.18, 0.18]) for (const z of [-0.18, 0.18]) g.box(x, 0.2, z, 0.035, 0.42, 0.035, { col: [0.55, 0.08, 0.06] }); }),
  ];
  // 인도 5m 조각 (너비 1로 만들고 z로 늘린다)
  P.walk = one(atlas, (g) => {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) g.quad([i * 1.25, 0.14, -j * 0.5], [(i + 1) * 1.25, 0.14, -j * 0.5], [(i + 1) * 1.25, 0.14, -(j + 1) * 0.5], [i * 1.25, 0.14, -(j + 1) * 0.5], { cell: 'paving', gloss: 0.75 });
    g.quad([0, -0.05, 0], [5, -0.05, 0], [5, 0.14, 0], [0, 0.14, 0], { col: [0.3, 0.29, 0.28], gloss: 0.6 });
    g.quad([0, 0.142, 0], [5, 0.142, 0], [5, 0.142, -0.07], [0, 0.142, -0.07], { col: [0.36, 0.35, 0.34], gloss: 0.7 });
  });
  return P;
}

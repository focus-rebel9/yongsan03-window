// 사람. 진행 방향 +x, 위 +y, 오른쪽 +z.
import { surface, smin, smax, ball, ell, limb, box, noise2, len2, len3 } from './sdf.js';
import { rng, clamp, lerp } from '../util.js';
import { Geo, KIND } from './geo.js';

/** 재질 번호 */
export const M = { coat: 0, skin: 1, hair: 2, accent: 3, dark: 4, lips: 5, pants: 6, shoe: 7, bag: 8, sole: 9, fur: 10 };

/** y에 따라 부드럽게 바뀌는 값 */
function prof(rows) {
  return (y, k) => {
    if (y <= rows[0][0]) return rows[0][k];
    for (let i = 1; i < rows.length; i++) if (y <= rows[i][0]) {
      const a = rows[i - 1], b = rows[i];
      let t = (y - a[0]) / (b[0] - a[0]);
      t = t * t * (3 - 2 * t);
      return a[k] + (b[k] - a[k]) * t;
    }
    return rows[rows.length - 1][k];
  };
}

/** 머리: 원점은 머리 가운데. style: short, bob, long, tail, beanie, hood */
function head(style, mask) {
  const skull = (x, y, z) => {
    let d = ell(x, y, z, -0.004, 0.018, 0, 0.099, 0.108, 0.078);
    d = smin(d, ell(x, y, z, 0.03, -0.052, 0, 0.062, 0.062, 0.054), 0.055); // 턱
    d = smin(d, ell(x, y, z, 0.068, -0.082, 0, 0.022, 0.018, 0.024), 0.03);
    d = smin(d, ell(x, y, z, 0.052, -0.022, 0.036, 0.03, 0.026, 0.022), 0.03); // 광대
    d = smin(d, ell(x, y, z, 0.052, -0.022, -0.036, 0.03, 0.026, 0.022), 0.03);
    d = smax(d, -ell(x, y, z, 0.104, 0.007, 0.031, 0.02, 0.012, 0.017), 0.018); // 눈두덩
    d = smax(d, -ell(x, y, z, 0.104, 0.007, -0.031, 0.02, 0.012, 0.017), 0.018);
    d = smin(d, limb(x, y, z, [0.09, 0.012, 0], [0.108, -0.026, 0], 0.007, 0.0115), 0.016); // 코
    d = smin(d, ell(x, y, z, 0.086, -0.053, 0, 0.012, 0.0085, 0.022), 0.012); // 입
    for (const s of [1, -1]) d = smin(d, ell(x, y, z, -0.005, -0.012, s * 0.079, 0.02, 0.03, 0.009), 0.01);
    if (mask) d = Math.min(d, smax(ell(x, y, z, 0.034, -0.045, 0, 0.076, 0.056, 0.066), -(x - 0.018), 0.012));
    return d;
  };
  const neck = (x, y, z) => limb(x, y, z, [-0.035, -0.2, 0], [-0.012, -0.07, 0], 0.056, 0.05);
  const hair = (x, y, z) => {
    if (style === 'beanie') return smax(ell(x, y, z, -0.012, 0.036, 0, 0.116, 0.122, 0.098), -(y - 0.022 - x * 0.16), 0.012) - 0.0;
    if (style === 'hood') {
      const o = ell(x, y, z, -0.034, 0.004, 0, 0.152, 0.158, 0.132);
      const i = ell(x, y, z, 0.05, -0.012, 0, 0.13, 0.125, 0.092);
      return smax(smax(o, -i, 0.02), x - 0.098, 0.02);
    }
    let d = ell(x, y, z, -0.016, 0.034, 0, 0.112, 0.112, 0.094);
    if (style === 'bob' || style === 'long') d = smin(d, box(x, y, z, -0.038, style === 'bob' ? -0.05 : -0.12, 0, 0.074, style === 'bob' ? 0.09 : 0.16, 0.093, 0.05), 0.04);
    if (style === 'tail') d = Math.min(d, smin(ball(x, y, z, -0.122, 0.02, 0, 0.028), limb(x, y, z, [-0.135, 0.01, 0], [-0.14, -0.15, 0], 0.03, 0.012), 0.03));
    // 얼굴을 드러낸다: 앞머리 선
    const bang = style === 'short' ? 0.052 : 0.04;
    const face = smax(-(x - 0.045 - Math.max(0, y - bang) * 1.8), y - bang - 0.02 + Math.abs(z) * 0.32, 0.015);
    const side = style === 'short' ? smax(-(x + 0.03 + y * 0.35), y - 0.0, 0.02) : 1;
    d = smax(d, -Math.min(face, side), 0.012);
    return d + 0.0035 * Math.sin(Math.atan2(z, x) * 26 + y * 30) - 0.002;
  };
  return {
    f: (x, y, z) => Math.min(smin(skull(x, y, z), neck(x, y, z), 0.025), hair(x, y, z)),
    mat: (x, y, z) => {
      if (hair(x, y, z) < Math.min(skull(x, y, z), neck(x, y, z)) + 0.0015) return style === 'beanie' ? M.accent : style === 'hood' ? (x > 0.074 ? M.fur : M.coat) : M.hair;
      if (mask && x > 0.022 && y < -0.004 && y > -0.1) return M.accent;
      const az = Math.abs(z);
      if (x > 0.06 && az > 0.019 && az < 0.044) {
        if (y > 0.0 && y < 0.0125) return M.dark;
        if (y > 0.026 && y < 0.035) return M.hair;
      }
      if (x > 0.07 && y > -0.061 && y < -0.045 && az < 0.021) return M.lips;
      return M.skin;
    },
  };
}

/** 걷는 사람 하나의 부품들 */
function walker(o) {
  const long = o.coat !== 'short';
  const hem = o.coat === 'puffer' ? 0.42 : o.coat === 'wool' ? 0.5 : 0.8;
  const pf = o.coat === 'puffer' ? 0.026 : o.coat === 'wool' ? 0.006 : 0.016;
  const P = prof(long
    ? [[hem - 0.02, 0.0, 0.158, 0.196], [0.62, 0.0, 0.152, 0.192], [0.88, -0.006, 0.142, 0.178], [1.06, 0.0, 0.124, 0.163], [1.24, 0.006, 0.132, 0.181], [1.35, 0.0, 0.118, 0.186], [1.42, -0.008, 0.088, 0.128], [1.47, -0.01, 0.068, 0.078]]
    : [[hem - 0.02, 0.0, 0.142, 0.176], [0.9, 0.0, 0.14, 0.176], [1.06, 0.0, 0.13, 0.167], [1.24, 0.006, 0.135, 0.183], [1.35, 0.0, 0.12, 0.187], [1.42, -0.008, 0.09, 0.13], [1.47, -0.01, 0.07, 0.08]]);
  const seam = 0.088;
  const body = (x, y, z) => {
    const cx = P(y, 1), rx = P(y, 2) + pf, rz = P(y, 3) + pf;
    let d = (len2((x - cx) / rx, (z) / rz) - 1) * Math.min(rx, rz);
    const a = Math.atan2(z, x);
    if (o.coat === 'puffer') d -= 0.0085 * Math.sqrt(Math.abs(Math.sin((Math.PI * y) / seam))) + 0.004 * noise2(a * 5 + 40, y * 26);
    else {
      const low = clamp((1.0 - y) / 0.5);
      d += 0.0085 * low * Math.sin(a * 7 + 1.7 * Math.sin(y * 5 + o.id)) + 0.006 * (noise2(a * 3 + 20, y * 11 + o.id * 3) - 0.5);
      d += 0.004 * (1 - clamp(Math.abs(y - 1.06) / 0.14)) * Math.sin(y * 95 + a * 3);
      if (long && x > 0) d -= 0.0055 * (1 - clamp(Math.abs(z - 0.018) / 0.012)) * clamp((1.32 - y) * 8); // 여밈
    }
    return smax(smax(d, hem - y, 0.014), y - 1.475, 0.03);
  };
  const S = (s) => [-0.004, 1.372, s * 0.168];
  const r0 = 0.052 + pf, r1 = 0.043 + pf, r2 = 0.034 + pf * 0.8;
  const armSeg = (x, y, z, s, el, ha) => {
    let d = smin(limb(x, y, z, S(s), el, r0, r1), limb(x, y, z, el, ha, r1, r2), 0.025);
    if (o.coat === 'puffer') d -= 0.006 * Math.abs(Math.sin((Math.PI * (y + x * 0.4)) / (seam * 0.8)));
    else d += 0.005 * (noise2(y * 30 + s * 9, x * 18 + z * 14) - 0.5) + 0.0028 * Math.sin((y + x) * 95) * clamp(1 - len3(x - el[0], y - el[1], z - el[2]) / 0.11);
    return d;
  };
  const uEl = [0.045, 1.115, 0.225], uHa = [0.185, 1.262, 0.142];
  const oEl = o.other === 'phone' ? [0.02, 1.11, -0.215] : [-0.075, 1.115, -0.232], oHa = o.other === 'phone' ? [0.225, 1.225, -0.105] : [0.035, 0.955, -0.186];
  const hand = (x, y, z, h, up) => smin(ell(x, y, z, h[0] + 0.022, h[1] + (up ? 0.032 : -0.0), h[2], 0.03, 0.036, 0.023), ell(x, y, z, h[0] + 0.045, h[1] + (up ? 0.045 : 0.004), h[2] - 0.004, 0.022, 0.024, 0.026), 0.018);
  const scarf = (x, y, z) => {
    const q = len2(x / 1.08 + 0.004, z) - 0.083;
    let d = len2(q, (y - 1.468 - 0.014 * Math.sin(Math.atan2(z, x) * 2 + 1)) * 0.8) - 0.036 + 0.005 * Math.sin(Math.atan2(z, x) * 11 + y * 60);
    if (o.scarf === 2) d = smin(d, box(x, y, z, 0.142 + (1.35 - y) * 0.06, 1.29, 0.045, 0.016, 0.15, 0.045, 0.014), 0.02);
    return d;
  };
  const collar = (x, y, z) => {
    if (o.hair === 'hood') return 9;
    if (o.coat === 'puffer') return smax(ell(x, y, z, -0.095, 1.455, 0, 0.085, 0.085, 0.135), -ell(x, y, z, -0.06, 1.52, 0, 0.065, 0.075, 0.09), 0.02);
    const q = len2(x / 1.05 + 0.012, z) - 0.082;
    return len2(q, Math.max(0, Math.abs(y - 1.452) - 0.022)) - 0.017;
  };
  const bag = (x, y, z) => {
    if (o.bag === 'back') return smin(box(x, y, z, -0.222, 1.16, 0, 0.075, 0.205, 0.142, 0.055), box(x, y, z, -0.292, 1.08, 0, 0.026, 0.1, 0.105, 0.03), 0.015);
    if (o.bag === 'tote') return box(x, y + 0.02 * Math.abs(x), z, -0.02, 0.86, -0.268, 0.165, 0.135, 0.045, 0.022);
    return 9;
  };
  const strap = (x, y, z) => {
    if (o.bag === 'back') return Math.abs(Math.abs(z) - 0.112) < 0.019 && y > 1.1;
    if (o.bag === 'tote') return Math.abs(Math.abs(x + 0.02) - 0.05) < 0.009 && z < -0.12 && y > 0.98;
    return false;
  };
  const upMat = (x, y, z) => {
    if (o.scarf && scarf(x, y, z) < 0.003) return M.accent;
    if (bag(x, y, z) < 0.003) return M.bag;
    if (o.umbrella && hand(x, y, z, uHa, true) < 0.003) return M.skin;
    if (o.other === 'phone' && hand(x, y, z, oHa, true) < 0.003) return M.skin;
    if (strap(x, y, z)) return M.bag;
    if (o.coat === 'puffer' && o.hair !== 'hood' && collar(x, y, z) < 0.002 && y > 1.5) return M.fur;
    return M.coat;
  };
  const up = (x, y, z) => {
    let d = body(x, y, z);
    if (o.umbrella) { d = smin(d, armSeg(x, y, z, 1, uEl, uHa), 0.035); d = Math.min(d, hand(x, y, z, uHa, true)); }
    else d = smin(d, armSeg(x, y, z, 1, [-0.07, 1.115, 0.232], [0.04, 0.955, 0.188]), 0.035);
    if (o.other !== 'swing') { d = smin(d, armSeg(x, y, z, -1, oEl, oHa), 0.035); if (o.other === 'phone') d = Math.min(d, hand(x, y, z, oHa, true)); }
    else d = smin(d, ball(x, y, z, ...S(-1), r0), 0.035);
    d = smin(d, collar(x, y, z), 0.012);
    if (o.scarf) d = Math.min(d, scarf(x, y, z));
    return Math.min(d, bag(x, y, z));
  };
  const parts = [];
  parts.push({ mesh: surface(up, [-0.36, hem - 0.04, -0.36], [0.33, 1.58, 0.34], o.res, upMat), kind: 'up' });
  const hd = head(o.hair, o.mask);
  const hy = 1.612, hx = 0.018;
  parts.push({ mesh: surface(hd.f, [-0.2, -0.3, -0.16], [0.14, 0.19, 0.16], o.res * 0.52, hd.mat), kind: 'head', off: [hx, hy, 0] });
  if (o.other === 'swing') {
    const f = (x, y, z) => Math.min(armSeg(x, y, z, -1, [-0.02, 1.1, -0.222], [0.045, 0.865, -0.212]), hand(x, y, z, [0.035, 0.822, -0.21], false));
    parts.push({ mesh: surface(f, [-0.14, 0.72, -0.33], [0.16, 1.47, -0.09], o.res * 0.9, (x, y) => (y < 0.852 ? M.skin : M.coat)), kind: 'swing' });
  }
  for (const s of [1, -1]) {
    const wide = o.wide ? 0.016 : 0;
    const f = (x, y, z) => {
      let d = smin(limb(x, y, z, [0, 0.93, s * 0.082], [0.018, 0.5, s * 0.08], 0.088, 0.062 + wide), limb(x, y, z, [0.018, 0.5, s * 0.08], [-0.012, 0.105, s * 0.08], 0.062 + wide, 0.05 + wide), 0.05);
      d += 0.005 * (noise2(y * 24, Math.atan2(z - s * 0.08, x) * 2.4 + s) - 0.5) + 0.0045 * Math.sin(y * 85 + x * 30) * clamp((0.26 - y) / 0.16) + 0.0035 * Math.sin(y * 70 - x * 40) * (1 - clamp(Math.abs(y - 0.5) / 0.09));
      d = smax(d, 0.078 - y, 0.01);
      let sh = smin(ell(x, y, z, 0.085, 0.052, s * 0.084, 0.1, 0.045, 0.045), ell(x, y, z, -0.012, 0.075, s * 0.08, 0.066, 0.06, 0.046), 0.04);
      sh = smin(sh, box(x, y, z, 0.052, 0.018, s * 0.083, 0.142, 0.018, 0.048, 0.017), 0.01);
      return Math.min(d, smax(sh, -y, 0.004));
    };
    const m = surface(f, [-0.15, -0.01, s * 0.08 - 0.13], [0.22, 1.03, s * 0.08 + 0.13], o.res * 0.95, (x, y, z) => (y < 0.03 ? M.sole : y < 0.1 && (y < 0.076 || x > 0.055) ? M.shoe : M.pants));
    parts.push({ mesh: m, kind: s > 0 ? 'legL' : 'legR' });
  }
  return { parts, uHa, oHa, h: 1.73 };
}

/** 그물을 Geo에 찍는다. pal: 재질 번호 → {col, gloss, kind, emi} */
export function stamp(g, mesh, pal, [ox, oy, oz] = [0, 0, 0], { yaw = 0, scale = 1, kind, tilt = 0 } = {}) {
  const c = Math.cos(yaw), s = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt);
  const w = g.uv('white');
  const u = (w.u0 + w.u1) / 2, v = (w.v0 + w.v1) / 2;
  const map = new Map();
  const V = (i, m) => {
    const key = i * 16 + m;
    let k = map.get(key);
    if (k === undefined) {
      const p = pal[m];
      const rot = (x, y, z) => { const x1 = x * ct + y * st, y1 = -x * st + y * ct; return [x1 * c + z * s, y1, -x1 * s + z * c]; };
      const q = rot(mesh.pos[i * 3] * scale, mesh.pos[i * 3 + 1] * scale, mesh.pos[i * 3 + 2] * scale);
      const n = rot(mesh.nrm[i * 3], mesh.nrm[i * 3 + 1], mesh.nrm[i * 3 + 2]);
      const a = mesh.ao[i];
      k = g.vert([q[0] + ox, q[1] + oy, q[2] + oz], n, u, v, p.col.map((t) => t * a), [p.emi || 0, p.gloss ?? 0.2, kind ?? p.kind ?? 0]);
      map.set(key, k);
    }
    return k;
  };
  for (let q = 0; q < mesh.mats.length; q++) {
    const m = mesh.mats[q];
    const [a, b, d, e] = [0, 1, 2, 3].map((k) => V(mesh.quads[q * 4 + k], m));
    g.i.push(a, b, d, a, d, e);
  }
}

const SKIN = [[0.47, 0.29, 0.205], [0.41, 0.245, 0.17], [0.52, 0.335, 0.245], [0.44, 0.27, 0.19]];
const HAIR = [[0.012, 0.0095, 0.009], [0.028, 0.016, 0.011], [0.016, 0.015, 0.016], [0.06, 0.033, 0.018]];

function umbrella(g, gl, R0, [hx, hy, hz], r, vinyl) {
  const ux = hx + 0.045, uz = hz - 0.045, ut = 2.13;
  g.tube([[hx + 0.012, hy - 0.05, hz], [ux, ut, uz]], 0.0065, 7, { col: [0.32, 0.32, 0.33], gloss: 0.95 });
  g.tube([[hx + 0.01, hy - 0.13, hz + 0.003], [hx + 0.02, hy + 0.05, hz - 0.004]], [0.013, 0.012], 9, { col: [0.02, 0.016, 0.014], gloss: 0.7 });
  g.tube([[ux, ut - 0.01, uz], [ux + 0.004, ut + 0.055, uz]], [0.009, 0.004], 7, { col: [0.05, 0.05, 0.05], gloss: 0.9 });
  const seg = 8, rows = 9, D = 48, TH = 1.42;
  const pt = (a, k) => {
    const t = k / rows;
    const w = Math.abs(Math.cos((a * seg) / 2)); // 살 위 1, 살 사이 0
    const pull = 1 - 0.075 * Math.pow(1 - w, 1.4) * t * t; // 살 사이 천은 안으로 당겨진다
    const sag = 0.022 * (1 - w) * Math.sin(t * Math.PI * 0.9);
    const q = (R0 * Math.sin(t * TH)) / Math.sin(TH) * pull;
    return [ux + Math.cos(a) * q, ut - 0.265 * (1 - Math.cos(t * TH)) / (1 - Math.cos(TH)) - sag + 0.012 * (1 - w) * t * t, uz + Math.sin(a) * q];
  };
  const T = vinyl ? gl : g;
  const o = vinyl ? { col: [0.9, 0.95, 1], gloss: 1, kind: KIND.vinyl } : { col: [1, 1, 1], gloss: 0.62, kind: KIND.umbrella };
  const w = T.uv('white'), u = (w.u0 + w.u1) / 2, v = (w.v0 + w.v1) / 2, base = T.p.length / 3;
  for (let j = 0; j <= D; j++) for (let k = 0; k <= rows; k++) {
    const a = (j / D) * Math.PI * 2, e = 0.02;
    const p = pt(a, k), pa = pt(a + e, Math.max(k, 0.2)), pb = pt(a - e, Math.max(k, 0.2)), pc = pt(a, Math.min(rows, k + 0.2)), pd = pt(a, Math.max(0, k - 0.2));
    const A = pa.map((q, i) => q - pb[i]), B = pc.map((q, i) => q - pd[i]);
    let n = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]];
    const l = Math.hypot(...n) || 1;
    n = n.map((q) => q / l);
    if (n[1] < 0) n = n.map((q) => -q);
    T.vert(p, n, u, v, o.col.map((c) => c * (vinyl ? 1 : 0.86 + 0.14 * Math.abs(Math.cos((a * seg) / 2)))), [0, o.gloss, o.kind]);
  }
  for (let j = 0; j < D; j++) for (let k = 0; k < rows; k++) { const a = base + j * (rows + 1) + k; T.i.push(a, a + 1, a + rows + 1, a + 1, a + rows + 2, a + rows + 1); }
  for (let j = 0; j < seg; j++) {
    const a = (j / seg) * Math.PI * 2;
    const rib = [];
    for (let k = 1; k <= rows; k++) { const p = pt(a, k); rib.push([p[0], p[1] - 0.007, p[2]]); }
    g.tube(rib, 0.0028, 4, { col: [0.2, 0.2, 0.21], caps: false, gloss: 0.9 });
    const m = pt(a, 5);
    g.tube([[ux, ut - 0.24, uz], [m[0], m[1] - 0.01, m[2]]], 0.0024, 4, { col: [0.2, 0.2, 0.21], caps: false, gloss: 0.9 });
    const tip = pt(a, rows);
    g.ball(tip[0], tip[1] - 0.004, tip[2], 0.006, 0.006, 0.006, { col: [0.25, 0.25, 0.25], gloss: 0.9 }, 5);
  }
}

export const WALKERS = [
  { coat: 'puffer', hair: 'short', other: 'pocket', bag: 'back', umbrella: 1, scarf: 0 },
  { coat: 'wool', hair: 'long', other: 'tote', bag: 'tote', umbrella: 2, scarf: 1 },
  { coat: 'puffer', hair: 'hood', other: 'swing', bag: 'none', umbrella: 0, scarf: 0, mask: 1 },
  { coat: 'wool', hair: 'short', other: 'phone', bag: 'none', umbrella: 1, scarf: 2 },
  { coat: 'short', hair: 'tail', other: 'swing', bag: 'back', umbrella: 2, scarf: 0, wide: 1 },
  { coat: 'puffer', hair: 'bob', other: 'phone', bag: 'none', umbrella: 1, scarf: 0, mask: 1 },
  { coat: 'wool', hair: 'beanie', other: 'pocket', bag: 'back', umbrella: 1, scarf: 0 },
  { coat: 'short', hair: 'short', other: 'swing', bag: 'none', umbrella: 1, scarf: 1, wide: 1 },
];

export function buildWalkers(atlas, res = 0.02) {
  const r = rng(12);
  return WALKERS.map((o, id) => {
    const g = new Geo(atlas), gl = new Geo(atlas);
    const w = walker({ ...o, id, res, other: o.other === 'tote' ? 'pocket' : o.other });
    const style = { wool: 0, puffer: 1, short: 2 }[o.coat];
    const coat = { col: [1, 1, 1], gloss: o.coat === 'wool' ? 0.12 : 0.5, kind: KIND.rider, emi: style };
    const skin = SKIN[id % 4], hair = HAIR[(id * 3) % 4];
    const pants = [[0.014, 0.015, 0.02], [0.02, 0.018, 0.018], [0.03, 0.042, 0.075], [0.045, 0.043, 0.042]][id % 4];
    const pal = {
      [M.coat]: coat, [M.skin]: { col: skin, gloss: 0.32, kind: KIND.skin }, [M.hair]: { col: hair, gloss: 0.45, kind: KIND.hair },
      [M.accent]: { col: r.pick([[0.3, 0.025, 0.03], [0.34, 0.27, 0.18], [0.05, 0.075, 0.12], [0.55, 0.53, 0.5]]), gloss: 0.08 },
      [M.dark]: { col: [0.012, 0.009, 0.008], gloss: 0.85 }, [M.lips]: { col: [0.36, 0.13, 0.11], gloss: 0.5 },
      [M.pants]: { col: pants, gloss: 0.18 }, [M.shoe]: { col: id % 3 === 1 ? [0.25, 0.245, 0.235] : [0.018, 0.015, 0.013], gloss: 0.6 }, [M.sole]: { col: id % 3 ? [0.3, 0.3, 0.29] : [0.012, 0.012, 0.012], gloss: 0.3 },
      [M.bag]: { col: r.pick([[0.016, 0.017, 0.02], [0.05, 0.032, 0.02], [0.03, 0.04, 0.05]]), gloss: 0.45 }, [M.fur]: { col: [0.17, 0.125, 0.085], gloss: 0.05 },
    };
    if (o.hair === 'beanie') pal[M.accent] = { col: [0.028, 0.03, 0.04], gloss: 0.05, kind: KIND.hair };
    if (o.mask) pal[M.accent] = { col: id % 2 ? [0.5, 0.51, 0.52] : [0.02, 0.02, 0.022], gloss: 0.1 };
    for (const p of w.parts) {
      const k = { legL: KIND.legL, legR: KIND.legR }[p.kind];
      if (p.kind === 'swing') stamp(g, p.mesh, { ...pal, [M.coat]: { ...coat, kind: KIND.swing }, [M.skin]: { ...pal[M.skin], kind: KIND.swingSkin } });
      else stamp(g, p.mesh, pal, p.off, { kind: k });
    }
    if (o.other === 'phone') {
      const [px, py, pz] = w.oHa;
      g.quad([px + 0.062, py + 0.02, pz - 0.034], [px + 0.062, py + 0.02, pz + 0.04], [px + 0.1, py + 0.155, pz + 0.04], [px + 0.1, py + 0.155, pz - 0.034], { col: [0.62, 0.78, 1], emi: 2.6, kind: KIND.screen, n: [-0.96, 0.28, 0] });
      g.box(px + 0.086, py + 0.086, pz + 0.003, 0.012, 0.145, 0.078, { col: [0.01, 0.01, 0.012], gloss: 0.9, faces: 'fkrtb' });
    }
    if (o.umbrella) umbrella(g, gl, 0.545, w.uHa, r, o.umbrella === 2);
    return { geo: g.build(), glass: gl.i.length ? gl.build() : null };
  });
}

let standing;
/** 가게 안에 서 있는 사람 (성긴 그물) */
export function stampStanding(g, r, pos, { yaw = 0, emi = 0.3 } = {}) {
  standing ||= [0, 1, 3, 5].map((id) => walker({ ...WALKERS[id], id, res: 0.045, umbrella: 0, bag: id === 1 ? 'tote' : 'none', other: 'pocket' }));
  const w = r.pick(standing);
  const m = (col) => ({ col, gloss: 0.1, kind: KIND.inside, emi });
  const pal = { [M.coat]: m(r.pick(COATS)), [M.skin]: m(r.pick(SKIN)), [M.hair]: m(r.pick(HAIR)), [M.accent]: m(r.pick([[0.3, 0.03, 0.03], [0.4, 0.35, 0.25], [0.05, 0.08, 0.12]])), [M.dark]: m([0.01, 0.01, 0.01]), [M.lips]: m([0.33, 0.14, 0.12]), [M.pants]: m([0.02, 0.022, 0.03]), [M.shoe]: m([0.015, 0.013, 0.012]), [M.sole]: m([0.1, 0.1, 0.1]), [M.bag]: m([0.04, 0.03, 0.02]), [M.fur]: m([0.15, 0.11, 0.08]) };
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (const p of w.parts) { const [a, b, d] = p.off || [0, 0, 0]; stamp(g, p.mesh, pal, [pos[0] + a * c + d * s, pos[1] + b, pos[2] - a * s + d * c], { yaw }); }
}

/** 앉거나 선 상반신. 원점은 엉덩이(앉음) 높이 */
export function bust(o, rb = 0.034, rh = 0.0155) {
  const P = prof([[-0.02, 0, 0.15, 0.2], [0.2, 0, 0.135, 0.185], [0.4, 0.006, 0.138, 0.2], [0.52, 0, 0.122, 0.198], [0.59, -0.008, 0.09, 0.13], [0.64, -0.01, 0.068, 0.078]]);
  const lean = o.lean || 0;
  const f0 = (x, y, z) => {
    const cx = P(y, 1), rx = P(y, 2) + 0.012, rz = P(y, 3) + 0.012;
    let d = (len2((x - cx) / rx, z / rz) - 1) * Math.min(rx, rz);
    d += 0.009 * (noise2(Math.atan2(z, x) * 3 + o.id * 7, y * 12) - 0.5);
    d = smax(smax(d, -0.02 - y, 0.02), y - 0.645, 0.03);
    const A = (s, el, ha) => smin(limb(x, y, z, [0, 0.54, s * 0.178], el, 0.066, 0.055), limb(x, y, z, el, ha, 0.055, 0.042), 0.03);
    const H = { steer: [[[0.12, 0.31, 0.25], [0.4, 0.4, 0.15]], [[0.12, 0.31, -0.25], [0.4, 0.4, -0.15]]], phone: [[[0.05, 0.28, 0.24], [0.27, 0.33, 0.06]], [[0.04, 0.26, -0.24], [0.25, 0.16, -0.05]]], idle: [[[0.05, 0.25, 0.24], [0.27, 0.12, 0.08]], [[0.05, 0.25, -0.24], [0.27, 0.12, -0.08]]], strap: [[[0.05, 0.62, 0.3], [0.06, 0.86, 0.2]], [[-0.03, 0.27, -0.235], [0.1, 0.08, -0.17]]] }[o.pose];
    [1, -1].forEach((s, i) => { d = smin(d, A(s, H[i][0], H[i][1]), 0.04); d = Math.min(d, ell(x, y, z, H[i][1][0] + 0.035, H[i][1][1] + 0.01, H[i][1][2], 0.045, 0.036, 0.034)); });
    if (o.hoodDown) { // 등 뒤로 넘긴 모자
      d = smin(d, smax(ell(x, y, z, -0.105, 0.6, 0, 0.085, 0.085, 0.145), -ell(x, y, z, -0.055, 0.68, 0, 0.075, 0.085, 0.1), 0.02), 0.02);
      d += 0.0035 * Math.sin(y * 70 + Math.sin(z * 14) * 2) * clamp((0.5 - y) * 4);
    }
    if (o.scarf) { const q = len2(x / 1.08 + 0.004, z) - 0.088; d = Math.min(d, len2(q, (y - 0.635) * 0.72) - 0.04 + 0.005 * Math.sin(Math.atan2(z, x) * 11 + y * 60)); }
    return smin(d, len2(len2(x + 0.008, z) - 0.084, Math.max(0, Math.abs(y - 0.625) - 0.018)) - 0.02, 0.02);
  };
  const H = { steer: [0.4, 0.4, 0.15], phone: [0.27, 0.33, 0.06], idle: [0.27, 0.12, 0.08], strap: [0.06, 0.86, 0.2] }[o.pose];
  const body = surface(f0, [-0.2, -0.05, -0.36], [0.5, 1.0, 0.4], rb, (x, y, z) => (len3(x - H[0] - 0.035, y - H[1] - 0.01, z - H[2]) < 0.05 || len3(x - H[0] - 0.035, y - H[1] - 0.01, z + H[2]) < 0.05 ? M.skin : o.scarf && y > 0.585 && len2(x, z) < 0.145 ? M.accent : M.coat));
  const h = head(o.hair, o.mask);
  const n = o.nod || 0, cn = Math.cos(n), sn = Math.sin(n), cl = Math.cos(lean), sl = Math.sin(lean);
  // 고개를 숙이거나 기댄다: 목을 축으로 돌린다
  const rot = (x, y, z) => { const yy = y + 0.14; const x1 = x * cn - yy * sn, y1 = x * sn + yy * cn; const y2 = y1 * cl - z * sl, z2 = y1 * sl + z * cl; return [x1, y2 - 0.14, z2]; };
  const hm = surface((x, y, z) => smax(h.f(...rot(x, y, z)), -(y + 0.15), 0.015), [-0.26, -0.32, -0.22], [0.28, 0.24, 0.22], rh, (x, y, z) => h.mat(...rot(x, y, z)));
  return { body, head: hm, phone: o.pose === 'phone' };
}

const cache = [];
let level = 0;
/** 0: 가까이서 볼 모형, 1: 멀리서 볼 모형 */
export const setLevel = (n) => { level = n; };
export const getLevel = () => level;
export function busts() {
  if (cache[level]) return cache[level];
  const L = [
    { pose: 'phone', hair: 'short', nod: 0.5 }, { pose: 'phone', hair: 'long', nod: 0.46 }, { pose: 'idle', hair: 'bob', lean: 0.34, nod: 0.12 }, { pose: 'idle', hair: 'short', nod: 0.34 },
    { pose: 'idle', hair: 'beanie', lean: -0.2 }, { pose: 'steer', hair: 'short', nod: 0.04 }, { pose: 'steer', hair: 'bob', nod: 0.02 }, { pose: 'strap', hair: 'short', nod: 0.18 }, { pose: 'strap', hair: 'tail', nod: 0.42 },
  ];
  return (cache[level] = L.map((o, id) => (level ? bust({ ...o, id }, 0.062, 0.03) : bust({ ...o, id }))));
}

const COATS = [[0.02, 0.02, 0.024], [0.03, 0.04, 0.085], [0.085, 0.085, 0.092], [0.26, 0.165, 0.09], [0.34, 0.31, 0.26], [0.04, 0.062, 0.048], [0.17, 0.03, 0.036], [0.17, 0.17, 0.185]];

/** 버스 승객, 운전자를 하나 앉힌다 */
export function seatPerson(g, i, r, pos, { kind = KIND.inside, emi = 0.78, yaw = 0 } = {}) {
  const b = busts()[i];
  const e = kind === KIND.inside ? emi : 0;
  const c = r.pick(COATS), skin = r.pick(SKIN);
  const m = (col, gloss = 0.15) => ({ col, gloss, kind, emi: e });
  const pal = { [M.coat]: m(c), [M.skin]: m(skin), [M.hair]: m(r.pick(HAIR)), [M.accent]: m(r.pick([[0.28, 0.03, 0.035], [0.32, 0.27, 0.2], [0.05, 0.07, 0.11]])), [M.dark]: m([0.012, 0.01, 0.01]), [M.lips]: m([0.34, 0.14, 0.12]), [M.fur]: m([0.16, 0.12, 0.08]) };
  stamp(g, b.body, pal, pos, { yaw });
  stamp(g, b.head, pal, [pos[0] + 0.02 * Math.cos(yaw), pos[1] + 0.785, pos[2] - 0.02 * Math.sin(yaw)], { yaw });
  if (b.phone && !yaw) g.quad([pos[0] + 0.33, pos[1] + 0.33, pos[2] + 0.02], [pos[0] + 0.33, pos[1] + 0.33, pos[2] + 0.095], [pos[0] + 0.385, pos[1] + 0.46, pos[2] + 0.095], [pos[0] + 0.385, pos[1] + 0.46, pos[2] + 0.02], { col: [0.6, 0.78, 1], emi: 2.0, kind: KIND.screen, n: [-0.92, 0.39, 0] });
}

/** 오토바이 운전자 */
export function buildRider(g, { coat, pants, raincoat }) {
  const q = level ? 2.1 : 1;
  const f = (x, y, z) => {
    let d = limb(x, y, z, [-0.24, 0.86, 0], [-0.03, 1.36, 0], 0.155, 0.14);
    d = smin(d, ell(x, y, z, -0.02, 1.38, 0, 0.12, 0.085, 0.215), 0.08);
    for (const s of [1, -1]) d = smin(d, smin(limb(x, y, z, [-0.02, 1.38, s * 0.19], [0.13, 1.13, s * 0.29], 0.072, 0.06), limb(x, y, z, [0.13, 1.13, s * 0.29], [0.44, 1.07, s * 0.29], 0.06, 0.044), 0.03), 0.05);
    d += 0.011 * (noise2(y * 14 + x * 6, Math.atan2(z, x) * 3.5) - 0.5) + 0.0035 * Math.sin((y - x * 0.8) * 60);
    if (raincoat) d = smin(d, smax(ell(x, y, z, -0.2, 0.82, 0, 0.27, 0.16, 0.25), 0.72 - y, 0.03), 0.08);
    for (const s of [1, -1]) d = Math.min(d, ell(x, y, z, 0.49, 1.062, s * 0.29, 0.05, 0.036, 0.045));
    return d;
  };
  stamp(g, surface(f, [-0.52, 0.66, -0.4], [0.6, 1.52, 0.4], 0.02 * q, (x) => (x > 0.445 ? 1 : 0)), { 0: coat, 1: { col: [0.015, 0.015, 0.017], gloss: 0.5 } });
  const legs = (x, y, z) => {
    let d = 9;
    for (const s of [1, -1]) {
      let q = smin(limb(x, y, z, [-0.2, 0.84, s * 0.1], [0.2, 0.8, s * 0.185], 0.096, 0.075), limb(x, y, z, [0.2, 0.8, s * 0.185], [0.2, 0.42, s * 0.165], 0.072, 0.052), 0.04);
      q += 0.006 * (noise2(y * 20 + x * 16, s * 3 + z * 9) - 0.5);
      q = Math.min(q, smin(ell(x, y, z, 0.27, 0.36, s * 0.165, 0.115, 0.045, 0.047), ell(x, y, z, 0.19, 0.39, s * 0.165, 0.06, 0.07, 0.048), 0.03));
      d = Math.min(d, q);
    }
    return d;
  };
  stamp(g, surface(legs, [-0.33, 0.28, -0.3], [0.42, 0.96, 0.3], 0.021 * q, (x, y) => (y < 0.42 ? 1 : 0)), { 0: pants, 1: { col: [0.02, 0.018, 0.016], gloss: 0.6 } });
  const helmet = (x, y, z) => {
    let d = ell(x, y, z, 0.03, 1.645, 0, 0.158, 0.15, 0.132);
    d = smin(d, ell(x, y, z, 0.09, 1.565, 0, 0.115, 0.075, 0.105), 0.06);
    d = smax(d, -ell(x, y, z, 0.215, 1.64, 0, 0.11, 0.062, 0.14), 0.014);
    return smax(d, 1.5 - y, 0.03);
  };
  const visor = (x, y, z) => smax(ell(x, y, z, 0.034, 1.64, 0, 0.15, 0.13, 0.126), Math.abs(y - 1.64) - 0.062, 0.006);
  stamp(g, surface((x, y, z) => Math.min(helmet(x, y, z), visor(x, y, z)), [-0.16, 1.47, -0.17], [0.24, 1.82, 0.17], 0.013 * q, (x, y, z) => (visor(x, y, z) < helmet(x, y, z) ? 1 : 0)), { 0: { col: [0.045, 0.045, 0.05], gloss: 1 }, 1: { col: [0.008, 0.009, 0.012], gloss: 1 } });
}

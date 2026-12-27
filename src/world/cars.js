// 승용차, 택시, 승합차, 트럭 운전석. 차체 곡면을 세로로 썬 단면으로 이어 만든다.
// 창과 바퀴집은 그림의 투명한 부분으로 뚫고, 같은 곡면을 유리로 한 번 더 그린다.
import { KIND } from './geo.js';
import { rng, clamp } from '../util.js';
import { seatPerson, getLevel } from './people.js';

export function curve(pts) {
  const n = pts.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]));
  m.push(d[0]);
  for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]));
  m.push(d[n - 2]);
  return (x) => {
    if (x <= pts[0][0]) return pts[0][1];
    if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 0;
    while (x > pts[i + 1][0]) i++;
    const h = pts[i + 1][0] - pts[i][0], t = (x - pts[i][0]) / h;
    return (1 + 2 * t) * (1 - t) ** 2 * pts[i][1] + t * (1 - t) ** 2 * h * m[i] + t * t * (3 - 2 * t) * pts[i + 1][1] + t * t * (t - 1) * h * m[i + 1];
  };
}

/** glass: 옆창 구간, pillars: 창 사이 기둥, shield/back: 앞뒤 유리 구간(위에서 본 x) */
export const CARS = {
  sedan: {
    L: 4.92, W: 1.87, H: 1.465, wheels: [1.47, -1.44], R: 0.342, crease: 0.76,
    top: [[-2.46, 0.7], [-2.41, 0.95], [-2.22, 1.075], [-1.85, 1.125], [-1.5, 1.21], [-0.95, 1.39], [-0.4, 1.46], [0.05, 1.465], [0.42, 1.425], [0.85, 1.245], [1.2, 1.045], [1.38, 0.985], [1.95, 0.895], [2.25, 0.79], [2.4, 0.64], [2.46, 0.5]],
    belt: [[-2.46, 0.7], [-2.1, 1.0], [-1.3, 0.99], [0, 0.945], [1.15, 0.905], [2.46, 0.5]],
    half: [[-2.46, 0.66], [-2.34, 0.81], [-1.85, 0.912], [0, 0.935], [1.6, 0.925], [2.12, 0.865], [2.36, 0.75], [2.46, 0.58]],
    glass: [-1.72, 1.06], pillars: [[-1.22, -0.05], [-0.13, 0.0]], shield: [0.47, 1.22], back: [-1.78, -1.0], seats: [-0.02, -0.92], lamp: [1.84, 2.36, 0.6, 0.76], tail: [-2.44, -2.0, 0.83, 0.98], roof: 0,
  },
  suv: {
    L: 4.74, W: 1.92, H: 1.69, wheels: [1.41, -1.37], R: 0.375, crease: 0.9, clad: 0.37,
    top: [[-2.37, 0.82], [-2.33, 1.12], [-2.2, 1.4], [-1.98, 1.6], [-1.5, 1.67], [-0.4, 1.69], [0.2, 1.665], [0.62, 1.52], [1.05, 1.23], [1.24, 1.13], [1.85, 1.05], [2.14, 0.96], [2.31, 0.78], [2.37, 0.56]],
    belt: [[-2.37, 0.82], [-2.1, 1.16], [-1.3, 1.12], [0, 1.07], [1.05, 1.03], [2.37, 0.56]],
    half: [[-2.37, 0.76], [-2.24, 0.87], [-1.75, 0.945], [0, 0.96], [1.6, 0.95], [2.05, 0.89], [2.28, 0.77], [2.37, 0.62]],
    glass: [-2.06, 0.95], pillars: [[-1.32, -0.06], [-0.2, 0.0]], shield: [0.4, 1.12], back: [-2.29, -2.0], seats: [-0.06, -0.98], lamp: [1.82, 2.3, 0.8, 0.92], tail: [-2.36, -1.96, 1.0, 1.12], roof: 1,
  },
  van: {
    L: 5.2, W: 1.99, H: 1.99, wheels: [1.68, -1.56], R: 0.355, crease: 0.86,
    top: [[-2.6, 0.92], [-2.57, 1.5], [-2.49, 1.84], [-2.25, 1.965], [-1.4, 1.99], [0.1, 1.985], [0.72, 1.92], [1.2, 1.66], [1.66, 1.33], [1.98, 1.13], [2.32, 1.0], [2.52, 0.8], [2.6, 0.55]],
    belt: [[-2.6, 0.92], [-2.35, 1.09], [0, 1.05], [1.5, 1.0], [2.6, 0.55]],
    half: [[-2.6, 0.86], [-2.47, 0.95], [-1.85, 0.99], [1.4, 0.985], [2.12, 0.92], [2.46, 0.8], [2.6, 0.62]],
    glass: [-2.34, 1.5], pillars: [[-1.32, 0], [0.06, 0], [0.92, 0.05]], shield: [0.78, 1.72], back: [-2.55, -2.44], seats: [0.5, -0.5, -1.45], lamp: [2.02, 2.52, 0.72, 0.8], tail: [-2.59, -2.3, 1.0, 1.5], roof: 0,
  },
  cab: {
    L: 1.62, W: 1.72, H: 1.96, wheels: [-0.02], R: 0.32, crease: 0.86, yb: 0.36, blunt: 1,
    top: [[-0.81, 1.9], [-0.74, 1.945], [-0.3, 1.96], [0.12, 1.93], [0.3, 1.8], [0.56, 1.36], [0.68, 1.16], [0.75, 1.0], [0.81, 0.62]],
    belt: [[-0.81, 1.15], [0, 1.1], [0.58, 1.05], [0.81, 0.62]],
    half: [[-0.81, 0.845], [-0.6, 0.86], [0.45, 0.86], [0.68, 0.84], [0.76, 0.8], [0.81, 0.74]],
    glass: [-0.52, 0.5], pillars: [], shield: [0.17, 0.655], back: null, seats: [-0.3], lamp: [0.62, 0.8, 0.72, 0.9], tail: null, roof: 0,
  },
};

const BLACK = [0.012, 0.012, 0.014];
const TEX_PAD = 0.04;

function smoothPoly(c, pts, r) {
  const n = pts.length;
  c.beginPath();
  for (let i = 0; i < n; i++) {
    const [p, q, s] = [pts[(i + n - 1) % n], pts[i], pts[(i + 1) % n]];
    const a = Math.hypot(p[0] - q[0], p[1] - q[1]), b = Math.hypot(s[0] - q[0], s[1] - q[1]);
    const k = Math.min(r, a * 0.45), l = Math.min(r, b * 0.45);
    const A = [q[0] + ((p[0] - q[0]) * k) / a, q[1] + ((p[1] - q[1]) * k) / a], B = [q[0] + ((s[0] - q[0]) * l) / b, q[1] + ((s[1] - q[1]) * l) / b];
    if (i) c.lineTo(...A); else c.moveTo(...A);
    c.quadraticCurveTo(q[0], q[1], B[0], B[1]);
  }
  c.closePath();
}

export function paintCars(A) {
  const r = rng(31);
  for (const [name, s] of Object.entries(CARS)) {
    const top = curve(s.top), belt = curve(s.belt);
    const Ht = s.H + TEX_PAD, cab = name === 'cab';
    const W0 = cab ? 560 : 1200;
    A.cell(name + '_side', W0, Math.round((W0 * Ht) / s.L), (g, w, h, m) => {
      const X = (x) => (x / s.L + 0.5) * w, Y = (y) => h * (1 - y / Ht), K = w / s.L;
      const both = (fn) => { fn(g, 0); fn(m, 1); };
      g.fillStyle = '#fff'; g.fillRect(-6, -6, w + 12, h + 12);
      m.fillStyle = 'rgb(0,240,255)'; m.fillRect(-6, -6, w + 12, h + 12);
      // 아래로 갈수록 튄 흙탕물
      let q = g.createLinearGradient(0, Y(0.75), 0, Y(0.2));
      q.addColorStop(0, 'rgba(60,50,40,0)'); q.addColorStop(1, 'rgba(40,34,28,.62)');
      g.fillStyle = q; g.fillRect(-6, Y(0.75), w + 12, h);
      for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(50,42,34,${r() * 0.16})`; g.fillRect(r() * w, Y(r.range(0.2, 0.7)), r.range(4, 40), r.range(1, 5)); }
      const clad = s.clad ?? 0.265;
      both((c, k) => { c.fillStyle = k ? 'rgb(0,70,0)' : '#0b0b0c'; c.fillRect(-6, Y(clad), w + 12, h); });
      // 앞뒤 범퍼 아래와 안개등
      both((c, k) => { c.fillStyle = k ? 'rgb(0,90,0)' : '#0a0a0b'; for (const e of cab ? [1] : [1, -1]) { smoothPoly(c, [[X(e * (s.L / 2 + 0.1)), Y(0.5)], [X(e * (s.L / 2 - 0.2)), Y(0.47)], [X(e * (s.L / 2 - 0.3)), Y(0.33)], [X(e * (s.L / 2 + 0.1)), Y(0.33)]], 6); c.fill(); } });
      // 창: 기둥으로 나뉜 구멍
      const [ga, gb] = s.glass;
      const cuts = [ga, ...s.pillars.flatMap(([p]) => [p - 0.045, p + 0.045]), gb];
      const wins = [];
      for (let i = 0; i < cuts.length; i += 2) wins.push([cuts[i], cuts[i + 1], i ? s.pillars[i / 2 - 1][1] : 0, i / 2 < s.pillars.length ? s.pillars[i / 2][1] : 0]);
      const poly = ([a, b, la, lb], pad) => {
        const P = [];
        const N = 14;
        for (let i = 0; i <= N; i++) { const t = i / N, x = a + la + (b + lb - a - la) * t; const y = top(x) - 0.088 + pad; if (y > belt(x) + 0.045 - pad) P.push([X(x) + (i === 0 ? -pad : i === N ? pad : 0) * K, Y(y)]); }
        for (let i = N; i >= 0; i--) { const t = i / N, x = a + (b - a) * t; if (top(x) - 0.088 + pad > belt(x) + 0.045 - pad || (i !== 0 && i !== N)) P.push([X(x) + (i === 0 ? -pad : i === N ? pad : 0) * K, Y(belt(x) + 0.045 - pad)]); }
        return P;
      };
      // 창 전체를 두르는 검은 몰딩과 크롬 선
      both((c, k) => { smoothPoly(c, poly([ga, gb, 0, 0], 0.03), 0.05 * K); c.fillStyle = k ? 'rgb(0,235,0)' : '#070708'; c.fill(); });
      if (!cab) { g.strokeStyle = '#8d9196'; g.lineWidth = 0.012 * K; smoothPoly(g, poly([ga, gb, 0, 0], 0.034), 0.05 * K); g.stroke(); m.strokeStyle = 'rgb(0,250,0)'; m.lineWidth = 0.012 * K; smoothPoly(m, poly([ga, gb, 0, 0], 0.034), 0.05 * K); m.stroke(); }
      g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
      for (const v of wins) { smoothPoly(g, poly(v, 0), 0.035 * K); g.fill(); }
      for (const wx of s.wheels) { g.beginPath(); g.arc(X(wx), Y(s.R), (s.R + 0.058) * K, 0, 7); g.fill(); }
      g.restore();
      // 문틈
      const lines = [...s.pillars.map(([p]) => p), gb + 0.06];
      for (const [i, p] of lines.entries()) {
        const bot = clad + 0.03, lx = i === 0 && !cab ? 0.16 : 0;
        for (const [o, c] of [[0, 'rgba(0,0,0,.85)'], [2.2, 'rgba(255,255,255,.28)']]) { g.strokeStyle = c; g.lineWidth = o ? 1.2 : 2.6; g.beginPath(); g.moveTo(X(p) + o, Y(belt(p) - 0.01)); g.bezierCurveTo(X(p - 0.02) + o, Y(0.75), X(p - 0.03 + lx * 0.4) + o, Y(0.55), X(p + lx) + o, Y(bot)); g.stroke(); }
      }
      g.strokeStyle = 'rgba(0,0,0,.8)'; g.lineWidth = 2.2;
      if (!cab) { g.beginPath(); g.moveTo(X(lines[0] + 0.16), Y(clad + 0.03)); g.lineTo(X(lines[lines.length - 1]), Y(clad + 0.03)); g.stroke(); }
      if (!cab) { g.beginPath(); g.moveTo(X(1.86), Y(top(1.86) - 0.02)); g.quadraticCurveTo(X(1.9), Y(0.6), X(1.86), Y(0.42)); g.stroke(); g.beginPath(); g.moveTo(X(-1.9), Y(0.99)); g.quadraticCurveTo(X(-1.98), Y(0.75), X(-1.92), Y(0.42)); g.stroke(); g.beginPath(); g.arc(X(-1.52), Y(s.crease + 0.05), 0.075 * K, 0, 7); g.lineWidth = 1.6; g.stroke(); }
      // 등: 투명 커버 안의 빛줄기
      if (s.lamp) {
        const [a, b, y0, y1] = s.lamp;
        both((c, k) => { smoothPoly(c, [[X(a), Y(y1 + 0.03)], [X(b + 0.1), Y(y1 - 0.02)], [X(b + 0.1), Y(y0)], [X(a + 0.16), Y(y0 + 0.02)]], 9); c.fillStyle = k ? 'rgb(8,255,0)' : '#20242a'; c.fill(); });
        both((c, k) => { c.strokeStyle = k ? 'rgb(255,255,0)' : '#f4f8ff'; c.lineWidth = 0.017 * K; c.beginPath(); c.moveTo(X(a + 0.05), Y(y1 + 0.012)); c.lineTo(X(b + 0.1), Y(y1 - 0.035)); c.stroke(); });
      }
      if (s.tail) {
        const [a, b, y0, y1] = s.tail;
        both((c, k) => { smoothPoly(c, [[X(a - 0.1), Y(y1)], [X(b), Y(y1 - 0.02)], [X(b - 0.1), Y(y0 + 0.01)], [X(a - 0.1), Y(y0)]], 9); c.fillStyle = k ? 'rgb(46,255,0)' : '#a80d08'; c.fill(); });
        both((c, k) => { c.strokeStyle = k ? 'rgb(170,255,0)' : '#ff2a18'; c.lineWidth = 0.02 * K; c.beginPath(); c.moveTo(X(a - 0.1), Y(y1 - 0.03)); c.lineTo(X(b - 0.06), Y(y1 - 0.045)); c.stroke(); });
      }
    }, 4);
    A.cell(name + '_top', cab ? 300 : 700, 280, (g, w, h, m) => {
      const X = (x) => (x / s.L + 0.5) * w;
      g.fillStyle = '#fff'; g.fillRect(-6, -6, w + 12, h + 12);
      m.fillStyle = 'rgb(0,244,255)'; m.fillRect(-6, -6, w + 12, h + 12);
      for (const seg of [s.shield, s.back]) if (seg) {
        const [a, b] = seg;
        const P = (p) => [[X(a) - p, h * 0.135 - p], [X(b) + p, h * 0.075 - p], [X(b) + p, h * 0.925 + p], [X(a) - p, h * 0.865 + p]];
        for (const [c, k] of [[g, 0], [m, 1]]) { smoothPoly(c, P(5), 14); c.fillStyle = k ? 'rgb(0,240,0)' : '#060607'; c.fill(); }
        g.save(); g.globalCompositeOperation = 'destination-out'; smoothPoly(g, P(-3), 12); g.fill(); g.restore();
      }
      if (s.roof) for (const [c, k] of [[g, 0], [m, 1]]) { smoothPoly(c, [[X(-1.2), h * 0.2], [X(0.2), h * 0.2], [X(0.2), h * 0.8], [X(-1.2), h * 0.8]], 12); c.fillStyle = k ? 'rgb(0,255,0)' : '#050506'; c.fill(); }
      if (!cab) {
        g.strokeStyle = 'rgba(0,0,0,.75)'; g.lineWidth = 2;
        for (const v of [0.1, 0.9]) { g.beginPath(); g.moveTo(X(s.shield[1] + 0.05), h * v); g.quadraticCurveTo(X(1.95), h * (0.5 + (v - 0.5) * 0.95), w * 0.965, h * (0.5 + (v - 0.5) * 0.62)); g.stroke(); }
        g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 5;
        for (const v of [0.27, 0.73]) { g.beginPath(); g.moveTo(X(s.shield[1] + 0.1), h * v); g.lineTo(w * 0.94, h * (0.5 + (v - 0.5) * 0.75)); g.stroke(); }
      }
    }, 4);
  }
}

/** 차체 곡면을 g(불투명)와 gl(유리)에 함께 만든다 */
export function loft(g, gl, s, name, ox = 0, N = 104) {
  if (getLevel()) N = 40;
  const top = curve(s.top), belt = curve(s.belt), half = curve(s.half);
  const Ht = s.H + TEX_PAD;
  const side = g.uv(name + '_side'), roof = g.uv(name + '_top');
  const c0 = s.crease;
  const rings = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const x = -s.L / 2 + s.L * (t < 0.5 ? 0.5 * Math.pow(2 * t, 1.3) : 1 - 0.5 * Math.pow(2 * (1 - t), 1.3));
    const e = Math.abs(x) / (s.L / 2);
    const tuck = s.blunt ? 0 : Math.pow(clamp((e - 0.86) / 0.14), 1.6);
    const w = half(x), yt = top(x), yb = (s.yb ?? 0.19) + 0.2 * tuck;
    const b = Math.min(belt(x), yt - 0.012);
    const gh = clamp((yt - b) / (s.H - 0.98));
    const wr = w * (0.955 - (s.blunt ? 0.1 : 0.235) * gh);
    const flare = (y) => { let f = 0; for (const wx of s.wheels) f += 0.014 * Math.exp(-(((x - wx) / 0.44) ** 2)) * clamp((c0 - y) / 0.3); return f; };
    const cr = Math.min(c0, b - 0.06);
    const P = [[0.8, yb], [0.925, yb + 0.012], [0.962, yb + 0.05], [0.972, yb + (cr - yb) * 0.26], [0.977, yb + (cr - yb) * 0.42], [0.99, yb + (cr - yb) * 0.66], [0.999, yb + (cr - yb) * 0.88], [1.0, cr], [0.988, cr + (b - cr) * 0.22], [0.979, cr + (b - cr) * 0.55], [0.967, cr + (b - cr) * 0.86], [0.948, b]].map(([k, y]) => [w * k + flare(y), y]);
    const G = (k, h) => [w * 0.938 + (wr - w * 0.938) * k, b + (yt - b) * h];
    P.push(G(0.28, 0.28), G(0.56, 0.56), G(0.8, 0.79), [wr * 0.985, b + (yt - b) * 0.905], [wr * 0.93, b + (yt - b) * 0.962], [wr * 0.82, yt - 0.012], [wr * 0.62, yt + 0.002], [wr * 0.34, yt + 0.011], [0, yt + 0.015]);
    rings.push({ x, pts: P });
  }
  const LAST = rings[0].pts.length - 1, SP = 15;
  const put = (T, from, to, topPart, kind) => {
    for (const sg of [1, -1]) {
      const base = T.p.length / 3, cnt = to - from + 1;
      rings.forEach(({ x, pts }, i) => {
        for (let k = from; k <= to; k++) {
          const [z, y] = pts[k];
          const a = rings[Math.max(0, i - 1)], b = rings[Math.min(N, i + 1)];
          const k0 = Math.max(0, k - 1), k1 = Math.min(LAST, k + 1);
          const U = [b.x - a.x, b.pts[k][1] - a.pts[k][1], b.pts[k][0] - a.pts[k][0]];
          const S = [0, pts[k1][1] - pts[k0][1], (k === LAST ? -pts[k - 1][0] : pts[k1][0]) - pts[k0][0]];
          let n = [U[1] * S[2] - U[2] * S[1], U[2] * S[0] - U[0] * S[2], U[0] * S[1] - U[1] * S[0]];
          const l = Math.hypot(...n) || 1;
          n = n.map((v) => v / l);
          if ((k < LAST - 4 ? n[2] + n[1] * 0.3 : n[1]) < 0) n = n.map((v) => -v);
          const c = topPart ? roof : side;
          const u = x / s.L + 0.5, v = topPart ? (z * sg) / s.W + 0.5 : y / Ht;
          const ao = kind === KIND.body ? 0.45 + 0.55 * clamp((y - 0.16) / 0.3) : 1;
          T.vert([x + ox, y, z * sg], [n[0], n[1], n[2] * sg], c.u0 + (c.u1 - c.u0) * clamp(u, 0.002, 0.998), c.v0 + (c.v1 - c.v0) * clamp(v, 0.004, 0.996), [ao, ao, ao], [topPart ? 0 : 5, 1, kind]);
        }
      });
      for (let i = 0; i < N; i++) for (let k = 0; k < cnt - 1; k++) { const a = base + i * cnt + k; T.i.push(a, a + cnt, a + 1, a + 1, a + cnt, a + cnt + 1); }
    }
  };
  put(g, 0, SP, false, KIND.body);
  put(g, SP, LAST, true, KIND.body);
  put(gl, 9, SP, false, KIND.body);
  put(gl, SP, LAST, true, KIND.body);
  const wt = g.uv('white'), wu = (wt.u0 + wt.u1) / 2, wv = (wt.v0 + wt.v1) / 2;
  for (const e of [0, N]) {
    const { x, pts } = rings[e], d = e ? 1 : -1;
    const col = s.blunt && !e ? [1, 1, 1] : [0.05, 0.05, 0.055], mat = [0, 0.7, 0];
    const c = g.vert([x + ox, 0.55, 0], [d, 0, 0], wu, wv, col, mat);
    for (const sg of [1, -1]) {
      const r0 = pts.map((p) => g.vert([x + ox, p[1], p[0] * sg], [d, 0, 0], wu, wv, col, mat));
      for (let k = 0; k < r0.length - 1; k++) g.i.push(c, r0[k], r0[k + 1]);
    }
  }
  // 바퀴집 안쪽
  for (const wx of s.wheels) for (const sg of [1, -1]) {
    const R = s.R + 0.06, zo = sg * (s.W / 2 - 0.03), zi = sg * (s.W / 2 - 0.36);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI, b = ((i + 1) / 14) * Math.PI;
      g.quad([wx + ox + Math.cos(a) * R, s.R + Math.sin(a) * R, zo], [wx + ox + Math.cos(b) * R, s.R + Math.sin(b) * R, zo], [wx + ox + Math.cos(b) * R, s.R + Math.sin(b) * R, zi], [wx + ox + Math.cos(a) * R, s.R + Math.sin(a) * R, zi], { col: [0.006, 0.006, 0.007], gloss: 0.1 });
    }
    g.quad([wx + ox - R, 0.1, zi], [wx + ox + R, 0.1, zi], [wx + ox + R, s.R + R, zi], [wx + ox - R, s.R + R, zi], { col: [0.004, 0.004, 0.005], gloss: 0.1, n: [0, 0, sg] });
  }
}

/** 타이어, 휠, 브레이크 */
export function wheel(g, x, z, R, w = 0.215, rim = 0.68) {
  const o = z > 0 ? 1 : -1, SG = getLevel() ? 14 : 30;
  const T = { col: [0.013, 0.013, 0.014], gloss: 0.38, caps: false, ref: [1, 0, 0] };
  g.tube([[x, R, z - w / 2], [x, R, z - w * 0.4], [x, R, z + w * 0.4], [x, R, z + w / 2]], [R * 0.93, R, R, R * 0.93], SG, T);
  const q = g.uv('wheel');
  const disc = (r0, r1, z0, z1, u0, u1, kind, col = [1, 1, 1], gloss = 0.85) => {
    const S = SG, b = g.p.length / 3, dz = z1 - z0, l = Math.hypot(r1 - r0, dz) || 1;
    for (let i = 0; i <= S; i++) {
      const a = (i / S) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      for (const [r, zz, u] of [[r0, z0, u0], [r1, z1, u1]]) g.vert([x + c * r, R + s * r, zz], [(-c * dz * o) / l, (-s * dz * o) / l, ((r1 - r0) / l) * o], (q.u0 + q.u1) / 2 + (c * u * (q.u1 - q.u0)) / 2, (q.v0 + q.v1) / 2 + (s * u * (q.v1 - q.v0)) / 2, col, [0, gloss, kind]);
    }
    for (let i = 0; i < S; i++) { const a = b + i * 2; g.i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  };
  const zo = z + (o * w) / 2;
  disc(R * rim, R * 0.93, zo + o * 0.004, zo, 0.9, 0.97, KIND.wheel, [1, 1, 1], 0.35); // 타이어 옆면
  disc(R * rim * 0.93, R * rim, zo - o * 0.012, zo + o * 0.006, 0.6, 0.66, 0, [0.42, 0.43, 0.45], 1); // 림 테두리
  disc(0.001, R * rim * 0.93, zo - o * 0.055, zo - o * 0.02, 0, 0.7, KIND.wheel); // 안으로 들어간 휠
}

function interior(g, s, r, ox) {
  const o = (col, x = {}) => ({ col, gloss: 0.2, kind: KIND.carIn, ...x });
  const W = s.W / 2 - 0.12, cab = s.blunt;
  const fy = s.H > 1.6 ? 0.62 : 0.42;
  const [ga, gb] = s.glass;
  g.box(ox + (ga + gb) / 2, fy - 0.03, 0, gb - ga + 0.5, 0.05, W * 2, o([0.02, 0.02, 0.021], { faces: 't' }));
  for (const sg of [1, -1]) g.quad([ox + ga - 0.1, fy, sg * W], [ox + gb + 0.2, fy, sg * W], [ox + gb + 0.2, fy + 0.52, sg * W * 0.99], [ox + ga - 0.1, fy + 0.52, sg * W * 0.99], o([0.022, 0.021, 0.021], { n: [0, 0, -sg] }));
  const dx = s.seats[0] + (cab ? 0.72 : 0.86);
  g.tube([[ox + dx, fy + 0.47, -W], [ox + dx, fy + 0.5, 0], [ox + dx, fy + 0.47, W]], [[0.13, 0.2], [0.13, 0.2], [0.13, 0.2]], 10, { ...o([0.016, 0.016, 0.017]), ref: [0, 1, 0] });
  g.quad([ox + dx - 0.215, fy + 0.5, -0.56], [ox + dx - 0.215, fy + 0.5, -0.24], [ox + dx - 0.2, fy + 0.6, -0.24], [ox + dx - 0.2, fy + 0.6, -0.56], { col: [0.35, 0.6, 0.9], emi: 0.10, kind: KIND.screen, n: [-1, 0, 0] });
  g.quad([ox + dx - 0.23, fy + 0.46, -0.13], [ox + dx - 0.23, fy + 0.46, 0.15], [ox + dx - 0.215, fy + 0.64, 0.15], [ox + dx - 0.215, fy + 0.64, -0.13], { col: r.pick([[0.35, 0.75, 0.55], [0.75, 0.8, 0.7], [0.4, 0.55, 0.95]]), emi: 0.16, kind: KIND.screen, n: [-1, 0, 0] });
  const hoop = [];
  for (let i = 0; i <= 20; i++) { const a = (i / 20) * Math.PI * 2; hoop.push([ox + dx - 0.34 + Math.sin(a) * 0.08, fy + 0.46 + Math.sin(a) * 0.17, -0.4 + Math.cos(a) * 0.185]); }
  g.tube(hoop, 0.014, 6, { ...o([0.012, 0.012, 0.012]), caps: false, ref: [1, 0, 0.2] });
  g.box(ox + dx - 0.16, s.H - 0.17 - (s.H > 1.9 ? 0.05 : 0), 0, 0.02, 0.065, 0.23, o([0.01, 0.01, 0.01], { faces: 'fbklrt' }));
  s.seats.forEach((sx, row) => {
    for (const z of row && !cab ? [-0.42, 0.42] : [-0.4, 0.4]) {
      const c = [0.03, 0.028, 0.027];
      g.tube([[ox + sx - 0.12, fy, z], [ox + sx - 0.17, fy + 0.3, z], [ox + sx - 0.25, fy + 0.6, z], [ox + sx - 0.27, fy + 0.66, z]], [[0.09, 0.23], [0.085, 0.24], [0.06, 0.2], [0.03, 0.14]], 12, o(c));
      g.ball(ox + sx - 0.28, fy + 0.76, z, 0.055, 0.1, 0.13, o(c), 10);
      const driver = !row && z < 0;
      if (driver) seatPerson(g, r.pick([5, 6]), r, [ox + sx, fy + 0.02 - (s.H < 1.5 ? 0.07 : 0), z], { kind: KIND.carIn });
      else if (r.chance(row ? 0.22 : 0.42)) seatPerson(g, r.pick([0, 1, 2, 3]), r, [ox + sx, fy + 0.02 - (s.H < 1.5 ? 0.07 : 0), z], { kind: KIND.carIn });
    }
  });
}

function details(g, gl, s, name) {
  const f = s.L / 2;
  const [ga, gb] = s.glass, belt = curve(s.belt), top = curve(s.top), half = curve(s.half);
  for (const z of [-1, 1]) {
    // 옆거울
    const mx = gb - 0.06, my = belt(mx) + 0.1, mz = z * (half(mx) + 0.115);
    g.ball(mx, my, mz, 0.085, 0.068, 0.105, { gloss: 1 }, 16);
    g.ball(mx - 0.035, my, mz, 0.06, 0.055, 0.09, { col: [0.02, 0.025, 0.03], gloss: 1 }, 12);
    g.tube([[mx + 0.02, my - 0.07, z * (half(mx) - 0.03)], [mx, my - 0.05, mz - z * 0.05]], [0.026, 0.022], 7, { col: BLACK, gloss: 0.7 });
    // 손잡이
    const doors = s.pillars.length ? s.pillars.map(([p]) => p + 0.16).concat(s.pillars.length > 1 && name !== 'van' ? [] : []) : [ga + 0.2];
    for (const p of doors) g.tube([[p - 0.1, s.crease + 0.075, z * (half(p) * 0.985)], [p - 0.08, s.crease + 0.08, z * (half(p) + 0.02)], [p + 0.08, s.crease + 0.08, z * (half(p) + 0.02)], [p + 0.1, s.crease + 0.075, z * (half(p) * 0.985)]], 0.012, 7, { gloss: 1 });
    // 전조등과 후미등
    const [, lb, ly0, ly1] = s.lamp;
    g.ball(lb - 0.12, (ly0 + ly1) / 2 - 0.005, z * (half(lb - 0.12) - 0.13), 0.13, 0.05, 0.075, { col: [1, 0.95, 0.86], emi: 26, kind: KIND.head }, 12);
    if (s.tail) { const [ta, , ty0, ty1] = s.tail; g.ball(ta + 0.12, (ty0 + ty1) / 2, z * (half(ta + 0.12) - 0.17), 0.13, (ty1 - ty0) * 0.4, 0.17, { col: [1, 0.03, 0.012], emi: 4.6, kind: KIND.tail }, 12); }
  }
  if (s.tail) {
    const ty = (s.tail[2] + s.tail[3]) / 2;
    g.box(-f - 0.002, name === 'van' ? 1.02 : ty, 0, 0.02, 0.02, s.W - 0.75, { col: [1, 0.03, 0.012], emi: 2.6, kind: KIND.tail, faces: 'fklt' });
    g.box(-f - 0.012, 0.62, 0, 0.02, 0.115, 0.52, { cell: 'white', col: [0.62, 0.62, 0.6], faces: 'l', gloss: 0.6 });
    g.box(-f - 0.024, 0.62, 0, 0.002, 0.07, 0.4, { col: [0.05, 0.05, 0.06], faces: 'l' });
  }
  // 앞면: 그릴, 번호판, 엠블럼
  const gy = s.lamp[2] - 0.06;
  g.box(f - 0.004, gy, 0, 0.02, 0.2, 0.9, { col: [0.008, 0.008, 0.009], gloss: 0.8, faces: 'r' });
  for (let i = 0; i < 5; i++) g.box(f + 0.008, gy - 0.075 + i * 0.037, 0, 0.012, 0.009, 0.86, { col: [0.3, 0.31, 0.32], gloss: 1, faces: 'rtb' });
  g.box(f + 0.01, gy - 0.19, 0, 0.015, 0.11, 0.52, { col: [0.62, 0.62, 0.6], gloss: 0.6, faces: 'rtb' });
  g.box(f + 0.019, gy - 0.19, 0, 0.002, 0.065, 0.4, { col: [0.05, 0.05, 0.06], faces: 'r' });
  // 와이퍼
  const [wa, wb] = s.shield;
  for (const z of [-0.45, 0.2]) { const xb = wb - 0.03, xt = wa + (wb - wa) * 0.45; g.tube([[xb, top(xb) + 0.02, z], [xt, top(xt) + 0.024, z + 0.42]], 0.0065, 5, { col: BLACK, gloss: 0.6 }); }
}

export function buildCars(mk, r) {
  const mkCar = (key, name, extra, after) => {
    const s = CARS[name];
    mk(key, { L: s.L, W: s.W, H: s.H, hy: (s.lamp[2] + s.lamp[3]) / 2, ty: (s.tail[2] + s.tail[3]) / 2, hz: s.W / 2 - 0.26, ...extra }, (g, gl) => {
      loft(g, gl, s, name);
      interior(g, s, r, 0);
      details(g, gl, s, name);
      for (const x of s.wheels) for (const z of [-1, 1]) wheel(g, x, z * (s.W / 2 - 0.125), s.R);
      if (s.roof) for (const z of [-1, 1]) g.tube([[-1.65, s.H - 0.045, z * 0.62], [-1.5, s.H + 0.03, z * 0.63], [0.0, s.H + 0.03, z * 0.64], [0.18, s.H - 0.03, z * 0.64]], 0.014, 7, { col: [0.3, 0.31, 0.32], gloss: 1 });
      if (!s.roof && name === 'sedan') g.tube([[-1.18, s.H - 0.12, 0], [-1.24, s.H - 0.045, 0], [-1.33, s.H - 0.13, 0]], [[0.02, 0.05], [0.012, 0.022], [0.012, 0.03]], 8, { gloss: 1 });
      after?.(g, s);
    });
  };
  mkCar('sedan', 'sedan');
  mkCar('sedan2', 'sedan');
  mkCar('suv', 'suv');
  mkCar('van', 'van');
  mkCar('taxi', 'sedan', { taxi: true }, (g, s) => {
    const H = s.H;
    for (const z of [-1, 1]) g.quad([-0.09 * z, H + 0.02, z * 0.262], [0.09 * z, H + 0.02, z * 0.262], [0.075 * z, H + 0.135, z * 0.25], [-0.075 * z, H + 0.135, z * 0.25], { cell: 'taxi', emi: 1.5, n: [0, 0, z] });
    for (const x of [-1, 1]) g.quad([x * 0.09, H + 0.02, x * 0.262], [x * 0.09, H + 0.02, -x * 0.262], [x * 0.075, H + 0.135, -x * 0.25], [x * 0.075, H + 0.135, x * 0.25], { cell: 'taxi', emi: 1.5, n: [x, 0, 0] });
    g.box(0, H + 0.136, 0, 0.15, 0.01, 0.5, { col: [0.8, 0.7, 0.42], emi: 1.1, faces: 't' });
    g.box(0, H + 0.012, 0, 0.2, 0.02, 0.56, { col: BLACK, faces: 'fklr' });
    g.quad([0.72, 1.06, 0.32], [0.72, 1.06, 0.62], [0.7, 1.17, 0.62], [0.7, 1.17, 0.32], { cell: 'empty', emi: 5, n: [1, 0, 0] });
  });
}

/** 1톤 트럭의 운전석 */
export function buildCab(g, gl, r, ox) {
  const s = CARS.cab;
  loft(g, gl, s, 'cab', ox, 60);
  interior(g, s, r, ox);
  for (const z of [-1, 1]) {
    g.ball(ox + 0.72, 0.8, z * 0.62, 0.07, 0.07, 0.13, { col: [1, 0.93, 0.8], emi: 22, kind: KIND.head }, 12);
    g.tube([[ox + 0.42, 1.2, z * 0.86], [ox + 0.62, 1.26, z * 1.0], [ox + 0.62, 1.5, z * 1.02]], 0.012, 6, { col: BLACK });
    g.box(ox + 0.6, 1.48, z * 1.03, 0.05, 0.3, 0.16, { col: BLACK, gloss: 0.8, faces: 'fbklrt' });
    g.tube([[ox - 0.45, 1.0, z * 0.865], [ox - 0.28, 1.0, z * 0.885]], 0.013, 6, { col: BLACK, gloss: 0.8 });
    wheel(g, ox - 0.02, z * 0.74, s.R, 0.2, 0.6);
  }
  g.box(ox + 0.8, 0.56, 0, 0.02, 0.12, 1.2, { col: BLACK, gloss: 0.6, faces: 'r' });
}

// 옆 차로와 맞은편 차로의 흐름, 인도를 걷는 사람들
import { rng, clamp } from '../util.js';
import { zoneAt, HALTS, LOOP, LEN_A } from '../ride.js';

const PAINT = [[0.62, 0.63, 0.64], [0.72, 0.72, 0.7], [0.014, 0.014, 0.016], [0.02, 0.02, 0.023], [0.1, 0.105, 0.115], [0.26, 0.27, 0.28], [0.02, 0.035, 0.09], [0.2, 0.012, 0.015], [0.05, 0.055, 0.05]];
const TAXI = [[0.62, 0.17, 0.035], [0.62, 0.17, 0.035], [0.6, 0.61, 0.62], [0.72, 0.72, 0.7]];
const BUSC = { 143: [0.03, 0.11, 0.42], 401: [0.03, 0.11, 0.42], 406: [0.03, 0.11, 0.42], 421: [0.03, 0.11, 0.42], 740: [0.03, 0.11, 0.42], '110B': [0.03, 0.11, 0.42] };

export const LANES = {
  A: [{ z: -3.12, dir: -1, v: 7.5, gap: 13 }, { z: -4.0, dir: -1, v: 10, gap: 75, bikes: true }],
  B: [
    { z: -3.1, dir: 1, v: 11, gap: 11 }, { z: -6.2, dir: 1, v: 13, gap: 13 }, { z: -9.3, dir: 1, v: 14, gap: 16 }, { z: -1.62, dir: 1, v: 14, gap: 95, bikes: true },
    { z: -15.4, dir: -1, v: 13, gap: 13 }, { z: -18.5, dir: -1, v: 12, gap: 14 }, { z: -21.6, dir: -1, v: 11, gap: 16 }, { z: -24.3, dir: -1, v: 9, gap: 30 },
  ],
};

/** 길을 걷는 사람 수 (버스 앞뒤 84m 안) */
export const WALKER_COUNT = 23;

export class Traffic {
  constructor(specs, seed = 41) {
    this.V = specs;
    this.r = rng(seed);
    this.list = [];
    this.walkers = [];
    for (let i = 0; i < WALKER_COUNT; i++) this.walkers.push(this.walker({}, -42 + (84 * (i + this.r())) / WALKER_COUNT)); // 뭉치지 않게 고루
    this.passBy = null; // 소리용: 가까이 스치는 차
  }

  walker(w, rel) {
    const { r } = this;
    w.rel = rel;
    w.dir = r.chance(0.55) ? 1 : -1;
    w.v = r.range(1.25, 2.05); // 바삐 걷는다
    w.lane = r();
    w.type = Math.floor(r() * 8);
    w.seed = r();
    w.ph = r() * 6.28;
    w.pause = 0;
    return w;
  }

  pick(zone, lane) {
    const { r } = this;
    if (lane.bikes) return { type: 'bike', tint: r.pick([[0.6, 0.6, 0.6], [0.02, 0.02, 0.02], [0.3, 0.02, 0.02], [0.03, 0.08, 0.2]]) };
    const u = r();
    if (zone === 'A') {
      if (u < 0.09) return { type: 'village', tint: [0.08, 0.3, 0.06] };
      if (u < 0.27) return { type: 'taxi', tint: r.pick(TAXI) };
      if (u < 0.37) return { type: 'truck', tint: r.pick([[0.62, 0.63, 0.64], [0.05, 0.13, 0.36]]) };
      if (u < 0.46) return { type: 'bike', tint: r.pick(PAINT) };
      if (u < 0.54) return { type: 'van', tint: r.pick(PAINT) };
      return { type: r.pick(['sedan', 'sedan2', 'suv']), tint: r.pick(PAINT) };
    }
    if (u < 0.13) { const n = r.pick(Object.keys(BUSC)); return { type: 'bus' + n, tint: BUSC[n] }; }
    if (u < 0.33) return { type: 'taxi', tint: r.pick(TAXI) };
    if (u < 0.41) return { type: 'truck', tint: r.pick([[0.62, 0.63, 0.64], [0.05, 0.13, 0.36]]) };
    if (u < 0.52) return { type: 'van', tint: r.pick(PAINT) };
    return { type: r.pick(['sedan', 'sedan2', 'suv']), tint: r.pick(PAINT) };
  }

  /** 같은 방향 차로가 멈춰야 하는 신호 */
  redLight(ride) {
    if (ride.halt && ride.halt.kind === 'light' && ride.halt.left > 1.2) return ride.halt.at + 5;
    if (!ride.halt && ride.target.kind === 'light' && ride.target.at - ride.s < 60) return ride.target.at + 5;
    return null;
  }

  update(dt, ride) {
    const { r } = this;
    const s = ride.s;
    const z = zoneAt(s);
    const reach = z.id === 'A' ? 42 : 66;
    const red = this.redLight(ride);
    // 새 차
    LANES[z.id].forEach((lane, li) => {
      const id = z.id + li;
      const mine = this.list.filter((c) => c.lane === id);
      const flow = lane.dir > 0 ? lane.v * (0.45 + 0.55 * ride.jam) : lane.v;
      const front = lane.dir < 0 || flow < ride.v;
      const at = s + (front ? reach : -reach);
      const zz = zoneAt(at);
      if (zz.start !== z.start || at > z.end - 12 || at < z.start + 12) return;
      const near = mine.reduce((m, c) => Math.min(m, Math.abs(c.s - at) - this.V[c.type].L / 2), 1e9);
      if (near < (lane.nextGap ?? lane.gap)) return;
      const p = this.pick(z.id, lane);
      const L = this.V[p.type].L;
      const gap = near - L / 2;
      if (gap < 7) return;
      const ahead = mine.reduce((m, c) => (!m || Math.abs(c.s - at) < Math.abs(m.s - at) ? c : m), null);
      const safe = ahead ? ahead.v * 0.8 + Math.sqrt(2 * 1.0 * (gap - 5)) : 99; // 앞차가 서 있어도 멈출 수 있는 속도
      lane.nextGap = 5 + L * 0.5 + lane.gap * -Math.log(1 - r() * 0.93) * 0.8;
      this.list.push({ ...p, lane: id, z: lane.z + r.range(-0.12, 0.12), dir: lane.dir, s: at, v: Math.min(flow * 0.9, safe), want: flow * r.range(0.86, 1.14), base: lane.v, a: 0, spin: 0, seed: r(), zone: z.start, end: z.end });
    });
    // 앞차 따라가기
    const byLane = {};
    for (const c of this.list) (byLane[c.lane] ||= []).push(c);
    for (const arr of Object.values(byLane)) {
      const dir = arr[0].dir;
      arr.sort((a, b) => (b.s - a.s) * dir);
      arr.forEach((c, i) => {
        const L = this.V[c.type].L;
        let gap = 1e9, dv = 0;
        if (i) { const f = arr[i - 1]; gap = Math.abs(f.s - c.s) - (L + this.V[f.type].L) / 2; dv = c.v - f.v; }
        if (red !== null && dir > 0 && c.type !== 'bike') {
          const g = red - (c.s + L / 2);
          if (g > -0.5 && g < gap) { gap = g; dv = c.v; }
        }
        let want = dir > 0 ? c.want * (0.45 + 0.55 * ride.jam) : c.want;
        if (dir > 0 && s > c.end - 60 && red === null) {
          // 큰길은 곧게 이어지고 우리 버스만 골목으로 꺾는다: 앞의 차는 먼저 빠지고 뒤의 차는 보내 준다
          want = c.s > s - 5 ? c.base * 1.5 : Math.min(want, ride.v * 0.45);
        }
        const star = 2 + Math.max(0, c.v * 1.1 + (c.v * dv) / (2 * Math.sqrt(1.6 * 2.2)));
        const a = 1.6 * (1 - Math.pow(c.v / Math.max(want, 0.5), 4) - Math.pow(star / Math.max(gap, 0.3), 2));
        c.a += (clamp(a, -5, 1.6) - c.a) * Math.min(1, dt * 6);
        c.v = Math.max(0, c.v + c.a * dt);
        c.s += c.v * dir * dt;
        c.spin -= (c.v * dt) / 0.33;
      });
    }
    let near = null;
    this.list = this.list.filter((c) => {
      const rel = c.s - s;
      if (Math.abs(rel) > reach + 14) return false;
      if (c.lane[0] === 'B' ? c.s > c.end + 13 || c.s < c.zone - 13 : zoneAt(c.s).start !== c.zone && Math.abs(rel) > 20) return false;
      if (c.z > -5 && Math.abs(rel) < 9 && (!near || Math.abs(rel) < Math.abs(near.s - s))) near = c;
      return true;
    });
    this.passBy = near ? { rel: near.s - s, dv: near.v * near.dir - ride.v, v: near.v, z: near.z, type: near.type } : null;

    for (const w of this.walkers) {
      if (w.pause > 0) w.pause -= dt;
      const v = w.pause > 0 ? 0 : w.v;
      w.amp = clamp((w.amp ?? 1) + (v ? dt * 3 : -dt * 3), 0, 1);
      w.rel += (w.dir * v - ride.v) * dt;
      w.ph += v * dt * 4.1;
      if (Math.abs(w.rel) > 44) this.walker(w, w.rel < 0 ? 43 : -43);
    }
  }
}

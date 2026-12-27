// 길가에 무엇이 서 있는지 정한다. 바퀴 번호가 씨앗이라 매번 다르고, 같은 자리는 늘 같다.
import { rng } from '../util.js';
import { LEN_A, LOOP } from '../ride.js';

export const FACADE_A = -6.9;
export const FACADE_B = -30;
export const CURB_A = -4.75;
export const CURB_B = -25.6;
const JUNCTION = 15; // 교차로 절반 폭

/** protosA/B: [{w}] 건물 원형의 폭 목록 */
export function makeLoop(loop, protosA, protosB) {
  const r = rng(loop * 7919 + 1224);
  const items = [];
  const base = loop * LOOP;
  const fill = (from, to, protos, z, alley, zone) => {
    let x = from;
    let recent = [];
    while (x < to) {
      const fits = protos.map((p, i) => i).filter((i) => !recent.includes(i) && x + protos[i].w <= to);
      if (!fits.length) break;
      const proto = r.pick(fits);
      const w = protos[proto].w;
      items.push({ kind: 'bldg', zone, proto, x: base + x, w, z, seed: r(), tint: r() });
      recent = [...recent, proto].slice(-Math.min(6, protos.length - 3));
      x += w + (r.chance(alley.p) ? r.range(alley.lo, alley.hi) : 0.04);
    }
  };
  fill(JUNCTION, LEN_A - JUNCTION, protosA, FACADE_A, { p: 0.22, lo: 2.2, hi: 3.6 }, 'A');
  fill(LEN_A + JUNCTION + 4, LOOP - JUNCTION - 4, protosB, FACADE_B, { p: 0.4, lo: 1.5, hi: 7 }, 'B');
  for (let x = 26; x < LEN_A - 14; x += 30) items.push({ kind: 'pole', zone: 'A', x: base + x, z: CURB_A - 0.45, seed: r() });
  for (let x = LEN_A + 22; x < LOOP - 16; x += 33) items.push({ kind: 'lampB', zone: 'B', x: base + x, z: CURB_B - 0.7, seed: r() });
  for (let x = LEN_A + 30; x < LOOP - 20; x += 11) items.push({ kind: 'tree', zone: 'B', x: base + x + r.range(-1, 1), z: CURB_B - 1.4, seed: r() });
  for (let x = LEN_A + 18; x < LOOP - 18; x += 6) items.push({ kind: 'fence', zone: 'B', x: base + x, z: -12.45, seed: 0 });
  items.push({ kind: 'shelter', zone: 'B', x: base + LEN_A + 160, z: CURB_B - 1.6, seed: r(), name: 0 });
  items.push({ kind: 'shelter', zone: 'B', x: base + LEN_A + 505, z: CURB_B - 1.6, seed: r(), name: 1 });
  items.push({ kind: 'subway', zone: 'B', x: base + LEN_A + 478, z: CURB_B - 2.2, seed: r() });
  for (const x of [78, 236, 306, 398]) items.push({ kind: 'stopSign', zone: 'A', x: base + x, z: CURB_A - 0.35, seed: r() });
  // 길가 잡동사니
  for (let x = 18; x < LEN_A - 18; x += r.range(3.5, 9)) items.push({ kind: 'clutter', zone: 'A', x: base + x, z: FACADE_A + 0.55, seed: r() });
  for (const x of [LEN_A - 11, LEN_A + 12, LOOP - 11, LOOP + 12]) items.push({ kind: 'signal', zone: 'J', x: base + x, z: x < LEN_A || x > LOOP ? CURB_A - 0.6 : CURB_B - 0.6, seed: r() });
  return items;
}

export class Street {
  constructor(protosA, protosB) {
    this.pa = protosA;
    this.pb = protosB;
    this.cache = new Map();
  }
  loop(i) {
    if (!this.cache.has(i)) {
      this.cache.set(i, makeLoop(i, this.pa, this.pb));
      for (const k of this.cache.keys()) if (Math.abs(k - i) > 2) this.cache.delete(k);
    }
    return this.cache.get(i);
  }
  /** s 주변 [s-back, s+fwd] 안의 것 */
  near(s, back, fwd, out = []) {
    out.length = 0;
    const l0 = Math.floor((s - back) / LOOP);
    const l1 = Math.floor((s + fwd) / LOOP);
    for (let l = l0; l <= l1; l++) {
      for (const it of this.loop(l)) {
        const w = it.w || 1;
        if (it.x + w > s - back && it.x < s + fwd) out.push(it);
      }
    }
    return out;
  }
}

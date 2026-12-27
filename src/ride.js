// 용산03의 운행. 화면과 무관한 순수 로직이라 node로 시험할 수 있다.
import { clamp, rng } from './util.js';

/** A: 회나무로(경리단길) 2차로 내리막, B: 녹사평대로 8차로. 길이는 실제 지도 기준(m) */
export const LEN_A = 505;
export const LEN_B = 620;
export const LOOP = LEN_A + LEN_B;

/** 한 바퀴 안에서 서는 곳 */
export const HALTS = [
  { at: 45, kind: 'stop', name: '디지텍고등학교앞' },
  { at: 230, kind: 'stop', name: '성도약국' },
  { at: 313, kind: 'stop', name: '대성교회' },
  { at: 477, kind: 'light', name: '국군재정관리단 앞 신호' },
  { at: 655, kind: 'stop', name: '국군재정관리단' },
  { at: 835, kind: 'light', name: '녹사평대로 신호' },
  { at: 1005, kind: 'stop', name: '녹사평역' },
  { at: 1095, kind: 'light', name: '녹사평역 앞 신호' },
];

export function zoneAt(s) {
  const loop = Math.floor(s / LOOP);
  const local = s - loop * LOOP;
  return local < LEN_A
    ? { id: 'A', loop, local, start: loop * LOOP, end: loop * LOOP + LEN_A }
    : { id: 'B', loop, local, start: loop * LOOP + LEN_A, end: (loop + 1) * LOOP };
}

function nextHalt(s) {
  const loop = Math.floor(s / LOOP);
  for (let l = loop; ; l++) {
    for (const h of HALTS) {
      const at = l * LOOP + h.at;
      if (at > s + 0.01) return { ...h, at };
    }
  }
}

export class Ride {
  constructor({ s = HALTS[0].at, seed = 1224, waiting = true } = {}) {
    this.rand = rng(seed);
    this.s = s;
    this.v = 0;
    this.a = 0;
    this.t = 0;
    this.jam = 1;
    this.jamT = 0;
    this.target = nextHalt(s);
    this.halt = waiting ? { kind: 'stop', name: HALTS[0].name, left: Infinity } : null;
    if (!waiting) this.v = 5;
    this.events = [];
  }

  /** 처음 정류장에서 문을 닫고 출발 */
  depart(after = 0) {
    if (this.halt) this.halt.left = after;
  }

  update(dt) {
    dt = clamp(dt, 0, 0.1);
    this.t += dt;
    if (this.halt) {
      this.v = 0;
      this.a += (0 - this.a) * Math.min(1, dt * 5);
      this.halt.left -= dt;
      if (this.halt.left <= 0) {
        this.events.push({ type: 'depart', halt: this.halt });
        this.halt = null;
      }
      return;
    }
    const z = zoneAt(this.s);
    this.jamT -= dt;
    if (this.jamT <= 0) {
      // 퇴근 시간 정체: 가끔 확 막히고 다시 풀린다
      this.jamT = this.rand.range(6, 16);
      const jammed = this.rand.chance(z.id === 'B' ? 0.42 : 0.25);
      this.jam = jammed ? this.rand.range(0.28, 0.5) : this.rand.range(0.75, 1);
    }
    const cruise = (z.id === 'A' ? 7.0 : 11.5) * this.jam;
    const dist = this.target.at - this.s;
    const want = Math.min(cruise, Math.sqrt(Math.max(0, 2 * 0.75 * (dist - 0.25))));
    const aWant = clamp((want - this.v) * 1.1, -1.7, 0.95);
    this.a += clamp(aWant - this.a, -2.6 * dt, 1.5 * dt);
    this.v = Math.max(0, this.v + this.a * dt);
    this.s += this.v * dt;
    if (dist < 0.9 && this.v < 0.35) {
      this.v = 0;
      const left = this.target.kind === 'stop' ? this.rand.range(11, 16) : this.rand.range(11, 24);
      this.halt = { ...this.target, left };
      this.events.push({ type: 'arrive', halt: this.halt });
      this.target = nextHalt(Math.max(this.s, this.target.at) + 0.5);
    }
  }

  drain() {
    const e = this.events;
    this.events = [];
    return e;
  }
}

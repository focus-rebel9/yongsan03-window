// 버스의 움직임을 보고 어떤 녹음을 틀지 정한다. 소리와 무관한 순수 로직.
//  공회전(idle) → 출발(go, 한 번) → 주행(drive) → 감속(slow, 한 번) → 공회전
import { clamp } from './util.js';

/** 녹음 길이(초). 반복하는 것은 되감는 길이 */
export const LENGTH = { idle: 7.0, drive: 19.9, go: 12.8, slow: 11.9, rainbus: 7.1 };
/** 감속 녹음에서 버스가 완전히 멈추는 때 */
const SLOW_STOP = 8.9;
const BRAKE = 0.75; // ride.js가 정류장 앞에서 줄이는 정도

export class BusVoice {
  constructor() {
    this.phase = 'idle';
    this.t = 0;
    this.gain = { idle: 1, drive: 0 };
  }

  /** 반환: 새로 틀 녹음 [이름, 시작 위치] 또는 null */
  update(dt, ride) {
    this.t += dt;
    const v = ride.v;
    let cue = null;
    const to = (phase, at = 0) => { this.phase = phase; this.t = 0; cue = [phase, at]; };
    const dist = ride.halt ? 0 : ride.target.at - ride.s;
    const left = v / BRAKE; // 멈출 때까지 남은 시간
    const stopping = !ride.halt && v > 0.8 && ride.a < -0.12 && dist < (v * v) / (2 * BRAKE) + 5;

    if (this.phase === 'idle' && !ride.halt && ride.a > 0.05) to('go');
    else if ((this.phase === 'go' || this.phase === 'drive') && stopping) to('slow', clamp(SLOW_STOP - left, 0, 7));
    else if (this.phase === 'go' && this.t > LENGTH.go - 2.6) { this.phase = 'drive'; this.t = 0; }
    else if ((this.phase === 'go' || this.phase === 'drive') && ride.halt) { this.phase = 'idle'; this.t = 0; }
    else if (this.phase === 'slow' && (ride.halt || v < 0.15)) { this.phase = 'idle'; this.t = 0; }

    const run = 0.42 + 0.58 * clamp(v / 8); // 막혀서 기어갈 때는 작게
    this.gain.idle = this.phase === 'idle' ? 1 : 0;
    this.gain.drive = this.phase === 'drive' ? run : 0;
    this.gain.go = this.phase === 'go' ? 0.55 + 0.45 * clamp((v + this.t * 0.25) / 6) : 0;
    this.gain.slow = this.phase === 'slow' ? 0.7 + 0.3 * clamp(v / 7) : 0;
    this.rate = 0.95 + 0.08 * clamp(v / 11);
    return cue;
  }
}

/** 문 여는 녹음에서 문이 다 열리는 때, 닫는 녹음에서 다 닫히는 때 */
export const DOOR = { open: 2.9, close: 2.6 };

/** 정류장에 선 뒤 들릴 소리의 순서. left: 서 있을 시간(초) */
export function stopPlan(left, rand = Math.random) {
  const open = 0.8, shut = left - 3.6;
  const plan = [[open, 'open'], [shut, 'close']];
  let t = open + DOOR.open + 0.3 + rand() * 0.5;
  const people = 1 + Math.floor(rand() * 3);
  for (let i = 0; i < people && t < shut - 0.4; i++) {
    plan.push([t, 'card']);
    t += 1.1 + rand() * 1.4;
  }
  return plan.sort((a, b) => a[0] - b[0]);
}

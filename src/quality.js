// 느린 기기에서 해상도를 낮춘다. 화면과 무관한 순수 로직.
const SLOW = 22; // ms. 이보다 오래 걸리면 끊겨 보인다
const GOAL = 16;

export class Quality {
  constructor(q = 1, min = 0.4) {
    this.q = q;
    this.min = min;
    this.time = this.frames = this.skip = 0;
    this.before = null; // 낮추기 직전의 {q, ms}
    this.locked = false;
  }

  /** 한 프레임에 걸린 시간(초)을 넣으면, 바꿔야 할 때만 새 배율을 돌려준다 */
  sample(sec) {
    if (this.locked || sec > 0.9) return null; // 창이 가려지면 브라우저가 1초에 한 번만 그린다
    if (this.skip > 0) { this.skip--; return null; } // 바꾼 직후의 덜컥임은 세지 않는다
    this.time += sec;
    this.frames++;
    if (this.time < 1.2 || this.frames < 6) return null;
    const ms = (this.time / this.frames) * 1000;
    this.time = this.frames = 0;
    if (this.before && ms > this.before.ms * 0.93) {
      // 낮춰도 빨라지지 않으면 해상도 탓이 아니다(30Hz 화면 등). 되돌리고 그만둔다
      this.q = this.before.q;
      this.locked = true;
      return this.q;
    }
    this.before = null;
    if (ms <= SLOW || this.q <= this.min) return null;
    this.before = { q: this.q, ms };
    // 그리는 시간은 넓이에 비례하므로 제곱근만큼 줄인다
    this.q = Math.max(this.min, this.q * Math.max(0.6, Math.min(0.88, Math.sqrt(GOAL / ms))));
    this.skip = 4;
    return this.q;
  }
}

// 유리 위 물방울. 단위는 m, 원점은 유리 왼쪽 아래, y는 위쪽.
//  - outer: 바깥 빗방울. 달리면 바람에 밀려 뒤(-x)로 흐른다
//  - inner: 안쪽 습기가 맺혀 흐르는 물. 지나간 자리의 습기를 지운다
import { rng, clamp } from '../util.js';

const CELL = 0.012;

export class Drops {
  constructor({ w, h, max = 2200, seed = 3 }) {
    this.w = w;
    this.h = h;
    this.max = max;
    this.r = rng(seed);
    this.rain = 1;
    this.still = []; // 붙어 있는 바깥 물방울
    this.run = []; // 흐르는 바깥 물방울
    this.inner = []; // 흐르는 안쪽 물방울
    this.grid = new Map();
    this.spawnAcc = 0;
    this.innerAcc = 0;
    for (let i = 0; i < max * 0.75; i++) this.addStill(this.r() * w, this.r() * h, this.size());
  }

  size() {
    const u = this.r();
    return 0.0006 + 0.0034 * Math.pow(u, 5) + 0.0009 * u;
  }

  key(x, y) {
    return Math.floor(x / CELL) * 4096 + Math.floor(y / CELL);
  }

  addStill(x, y, rad) {
    if (this.still.length >= this.max) this.removeStill(Math.floor(this.r() * Math.min(200, this.still.length)));
    const d = { x, y, r: rad, sx: this.r.range(0.88, 1.12), seed: this.r(), i: this.still.length, k: this.key(x, y) };
    this.still.push(d);
    let c = this.grid.get(d.k);
    if (!c) this.grid.set(d.k, (c = []));
    c.push(d);
    return d;
  }

  removeStill(i) {
    const d = this.still[i];
    const last = this.still.pop();
    if (last !== d) {
      this.still[i] = last;
      last.i = i;
    }
    const c = this.grid.get(d.k);
    c.splice(c.indexOf(d), 1);
    if (!c.length) this.grid.delete(d.k);
  }

  /** (x,y) 둘레의 붙은 물방울 가운데 닿는 것 */
  touching(x, y, rad, out) {
    out.length = 0;
    const R = Math.ceil((rad + 0.004) / CELL);
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    for (let i = -R; i <= R; i++)
      for (let j = -R; j <= R; j++) {
        const c = this.grid.get((cx + i) * 4096 + cy + j);
        if (!c) continue;
        for (const d of c) {
          const dx = d.x - x;
          const dy = d.y - y;
          const lim = (d.r + rad) * 0.86;
          if (dx * dx + dy * dy < lim * lim) out.push(d);
        }
      }
    return out;
  }

  update(dt, busV, shake = 0) {
    dt = clamp(dt, 0, 0.05);
    const { r } = this;
    const hits = this._hits || (this._hits = []);
    // 새 빗방울
    this.spawnAcc += dt * 130 * this.rain;
    while (this.spawnAcc > 1) {
      this.spawnAcc--;
      const x = r() * this.w;
      const y = r() * this.h;
      const rad = this.size();
      this.touching(x, y, rad, hits);
      if (hits.length) {
        let vol = rad ** 3;
        let big = hits[0];
        for (const d of hits) {
          vol += d.r ** 3;
          if (d.r > big.r) big = d;
        }
        const bx = big.x;
        const by = big.y;
        for (const d of [...hits]) this.removeStill(d.i);
        this.settleOrRun(bx, by, Math.cbrt(vol));
      } else this.settleOrRun(x, y, rad);
    }
    // 위쪽 틀에서 굵게 흘러내리는 물
    if (r.chance(dt * 3.2 * this.rain)) this.startRun(r() * this.w, this.h - 0.001, r.range(0.0028, 0.0046));
    if (shake > 0 && this.still.length && r.chance(dt * 6 * shake)) {
      const d = this.still[Math.floor(r() * this.still.length)];
      if (d.r > 0.0021) {
        this.removeStill(d.i);
        this.startRun(d.x, d.y, d.r);
      }
    }

    const wind = -clamp(busV * busV * 0.0032 + busV * 0.006, 0, 0.62);
    for (let i = this.run.length - 1; i >= 0; i--) {
      const d = this.run[i];
      d.hold -= dt;
      if (d.hold <= 0) {
        // 멈칫하다 미끄러지는 움직임
        d.gait = r.chance(0.3) ? r.range(0.05, 0.25) : r.range(0.6, 1.35);
        d.hold = r.range(0.08, 0.5);
        d.drift = r.range(-0.16, 0.16);
      }
      const m = clamp((d.r - 0.0017) / 0.0028, 0.05, 1.3);
      const vy = -(0.05 + 0.42 * m) * d.gait;
      const vx = (wind * (0.35 + m) + d.drift * 0.06 * (1 + m)) * (0.35 + 0.65 * d.gait);
      d.vx += (vx - d.vx) * Math.min(1, dt * 9);
      d.vy += (vy - d.vy) * Math.min(1, dt * 9);
      d.px = d.x;
      d.py = d.y;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      const step = Math.hypot(d.x - d.px, d.y - d.py);
      d.trail += step;
      if (d.trail > d.nextBead) {
        d.trail = 0;
        d.nextBead = r.range(0.006, 0.034);
        const br = d.r * r.range(0.16, 0.4);
        d.r = Math.cbrt(Math.max(1e-10, d.r ** 3 - br ** 3 * 1.1));
        this.addStill(d.px + r.range(-0.3, 0.3) * d.r, d.py + d.r * 0.8, br);
      }
      this.touching(d.x, d.y, d.r, hits);
      for (const h of [...hits]) {
        if (h.y > d.y + d.r * 0.55) continue; // 방금 흘린 방울은 남긴다
        d.r = Math.min(0.0056, Math.cbrt(d.r ** 3 + h.r ** 3));
        d.x += (h.x - d.x) * 0.25;
        this.removeStill(h.i);
      }
      if (d.r < 0.0014) {
        this.run.splice(i, 1);
        this.addStill(d.x, d.y, d.r);
      } else if (d.y < -0.01 || d.x < -0.02 || d.x > this.w + 0.02) this.run.splice(i, 1);
    }

    // 안쪽 습기가 모여 흐르는 물
    this.innerAcc += dt * 0.8;
    if (this.innerAcc > 1) {
      this.innerAcc -= 1;
      if (this.inner.length < 34) this.startInner(r() * this.w, r.range(0.35, 1) * this.h);
    }
    for (let i = this.inner.length - 1; i >= 0; i--) {
      const d = this.inner[i];
      d.hold -= dt;
      if (d.hold <= 0) {
        d.go = r.chance(0.55) ? 0 : r.range(0.2, 1);
        d.hold = d.go ? r.range(0.3, 1.8) : r.range(0.6, 5);
        d.drift = r.range(-0.12, 0.12);
      }
      const v = d.go * (0.018 + (d.r - 0.0012) * 22);
      d.v += (v - d.v) * Math.min(1, dt * 5);
      d.px = d.x;
      d.py = d.y;
      d.y -= d.v * dt;
      d.x += d.v * d.drift * dt;
      d.r = Math.min(0.0034, d.r + d.v * dt * 0.0012);
      d.life -= dt;
      if (d.y < -0.01 || d.life < 0) this.inner.splice(i, 1);
    }
  }

  settleOrRun(x, y, rad) {
    if (rad > 0.0029) this.startRun(x, y, rad);
    else this.addStill(x, y, rad);
  }

  startRun(x, y, rad) {
    if (this.run.length > 90) return;
    this.run.push({ x, y, px: x, py: y, r: rad, vx: 0, vy: 0, gait: 1, hold: 0, drift: 0, trail: 0, nextBead: 0.01, seed: this.r() });
  }

  startInner(x, y) {
    this.inner.push({ x, y, px: x, py: y, r: this.r.range(0.0013, 0.0021), v: 0, go: 1, hold: 0, drift: 0, life: this.r.range(25, 80), seed: this.r() });
  }
}

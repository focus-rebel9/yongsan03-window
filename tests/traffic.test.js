import test from 'node:test';
import assert from 'node:assert/strict';
import { Ride, zoneAt } from '../src/ride.js';
import { Traffic } from '../src/world/traffic.js';

const dim = (L) => ({ L, W: 1.9, H: 1.5 });
const V = { village: dim(8.7), taxi: dim(4.9), truck: dim(5.1), bike: dim(1.95), van: dim(5.2), sedan: dim(4.9), sedan2: dim(4.9), suv: dim(4.7) };
for (const n of ['143', '401', '406', '421', '740', '110B']) V['bus' + n] = dim(10.9);

test('차는 자기 구간을 벗어나 건물 안으로 들어가지 않고, 서로 겹치지 않는다', () => {
  const ride = new Ride({ waiting: false });
  const t = new Traffic(V);
  let vanished = 0, seen = 0, overlap = 0;
  let before = new Map();
  for (let i = 0; i < 60 * 60 * 25; i++) {
    ride.update(1 / 60);
    t.update(1 / 60, ride);
    const now = new Map();
    for (const c of t.list) {
      now.set(c, c.s - ride.s);
      if (c.lane[0] === 'B' && zoneAt(c.s).id === 'A') {
        const z = zoneAt(c.s);
        const inside = Math.min(c.s - z.start, z.end - c.s);
        assert.ok(inside < 14.5, `${c.type} 골목 안 ${inside.toFixed(1)}m`);
      }
    }
    // 바로 눈앞에서 사라지는 차가 없어야 한다
    for (const [c, rel] of before) if (!now.has(c)) { seen++; if (Math.abs(rel) < 9) vanished++; }
    before = now;
    if (i % 30 === 0) for (const a of t.list) for (const b of t.list) if (a !== b && a.lane === b.lane && Math.abs(a.s - b.s) < (V[a.type].L + V[b.type].L) / 2 - 0.3) overlap++;
  }
  assert.ok(seen > 300, `지나간 차 ${seen}`);
  assert.equal(overlap, 0);
  assert.ok(vanished / seen < 0.004, `눈앞에서 사라진 차 ${vanished}/${seen}`);
});

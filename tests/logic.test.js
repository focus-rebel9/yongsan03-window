import test from 'node:test';
import assert from 'node:assert/strict';
import { Ride, HALTS, LOOP, zoneAt } from '../src/ride.js';
import { Street, makeLoop } from '../src/world/layout.js';
import { Drops } from '../src/glass/drops.js';

test('출발하기 전에는 움직이지 않는다', () => {
  const r = new Ride();
  for (let i = 0; i < 600; i++) r.update(1 / 60);
  assert.equal(r.s, HALTS[0].at);
});

test('모든 정류장과 신호에 1.5m 안쪽으로 서고, 끝없이 이어진다', () => {
  const r = new Ride();
  r.depart(1);
  const seen = [];
  for (let i = 0; i < 60 * 60 * 14; i++) {
    r.update(1 / 60);
    assert.ok(r.v >= 0 && Number.isFinite(r.s));
    for (const e of r.drain()) if (e.type === 'arrive') {
      assert.ok(Math.abs(r.s - e.halt.at) < 1.5, `${e.halt.name}: ${r.s - e.halt.at}`);
      seen.push(e.halt.name);
    }
  }
  assert.ok(r.s > LOOP * 1.5, `진행 거리 ${r.s}`);
  for (const h of HALTS) assert.ok(seen.includes(h.name), h.name);
});

test('탭을 숨겼다 돌아와 시간이 크게 튀어도 조금만 나아간다', () => {
  const r = new Ride({ waiting: false });
  const s = r.s;
  r.update(500);
  assert.ok(r.s - s < 2);
});

test('구간 판별', () => {
  assert.equal(zoneAt(10).id, 'A');
  assert.equal(zoneAt(600).id, 'B');
  assert.equal(zoneAt(LOOP + 10).loop, 1);
});

const pa = [4, 5, 6, 5.5, 7, 4.5, 6.5, 5].map((w) => ({ w }));
const pb = [12, 14, 10, 16, 11].map((w) => ({ w }));

test('건물은 겹치지 않고, 바퀴마다 다르고, 다시 물으면 같다', () => {
  const a = makeLoop(0, pa, pb).filter((i) => i.kind === 'bldg');
  for (let i = 1; i < a.length; i++) assert.ok(a[i].x >= a[i - 1].x + a[i - 1].w - 1e-6);
  assert.ok(a.length > 60);
  const b = makeLoop(1, pa, pb).filter((i) => i.kind === 'bldg');
  assert.notDeepEqual(a.slice(0, 12).map((i) => i.proto), b.slice(0, 12).map((i) => i.proto));
  assert.deepEqual(makeLoop(3, pa, pb), makeLoop(3, pa, pb));
});

test('바퀴 경계에서도 양쪽이 모두 보인다', () => {
  const st = new Street(pa, pb);
  const n = st.near(LOOP, 60, 60);
  assert.ok(n.some((i) => i.x < LOOP - 20) && n.some((i) => i.x > LOOP + 15));
});

test('물방울 수는 상한을 넘지 않고 숫자가 깨지지 않는다', () => {
  const d = new Drops({ w: 1.6, h: 0.9, max: 1500 });
  for (let i = 0; i < 60 * 90; i++) d.update(1 / 60, 8, 0.5);
  assert.ok(d.still.length <= 1500 && d.still.length > 300, `${d.still.length}`);
  assert.ok(d.run.length <= 91);
  for (const p of [...d.still, ...d.run, ...d.inner]) assert.ok(Number.isFinite(p.x + p.y + p.r));
});

test('서 있으면 똑바로, 달리면 뒤로 밀려 흐른다', () => {
  const drift = (v) => {
    const d = new Drops({ w: 1.6, h: 0.9, seed: 9 });
    let x = 0, y = 0;
    for (let i = 0; i < 60 * 20; i++) { d.update(1 / 60, v); for (const p of d.run) { x += p.vx; y += p.vy; } }
    return x / -y;
  };
  assert.ok(Math.abs(drift(0)) < 0.12, `정차 ${drift(0)}`);
  assert.ok(drift(11) < -0.5, `주행 ${drift(11)}`);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { Quality } from '../src/quality.js';

/** cost(q) => 한 프레임 ms. seconds초 동안 돌린다 */
const run = (cost, seconds) => {
  const Q = new Quality();
  let t = 0, settled = 0, changes = 0;
  while (t < seconds) {
    const s = cost(Q.q) / 1000;
    t += s;
    if (Q.sample(s) !== null) { changes++; settled = t; }
  }
  return { q: Q.q, ms: cost(Q.q), settled, changes, locked: Q.locked };
};

test('빠른 기기는 화질을 건드리지 않는다', () => {
  for (const ms of [4, 7, 16.7]) assert.equal(run(() => ms, 60).changes, 0);
});
test('느린 기기는 6초 안에 부드러워진다', () => {
  const r = run((q) => 3 + 60 * q * q, 60);
  assert.ok(r.ms <= 22, `${r.ms}ms`);
  assert.ok(r.settled < 6, `${r.settled}초`);
});
test('아주 느린 기기도 10초 안에 가장 낮은 화질까지 간다', () => {
  const r = run((q) => 6 + 180 * q * q, 60);
  assert.equal(r.q, 0.4);
  assert.ok(r.settled < 10, `${r.settled}초`);
});
test('30Hz 화면처럼 해상도 탓이 아니면 원래 화질로 되돌린다', () => {
  const r = run(() => 33.3, 60);
  assert.equal(r.q, 1);
  assert.ok(r.locked);
});
test('탭을 숨겼다 돌아온 긴 공백은 무시한다', () => {
  const Q = new Quality();
  for (let i = 0; i < 50; i++) { assert.equal(Q.sample(30), null); for (let k = 0; k < 20; k++) assert.equal(Q.sample(0.0167), null); }
});
test('창이 가려져 초당 한 번만 그려질 때는 느린 기기로 보지 않는다', () => {
  const Q = new Quality();
  for (let i = 0; i < 120; i++) assert.equal(Q.sample(0.98 + (i % 5) * 0.01), null);
  assert.equal(Q.q, 1);
  assert.equal(Q.locked, false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { BusVoice, LENGTH, DOOR, stopPlan } from '../src/voice.js';
import { Ride } from '../src/ride.js';
import { rng } from '../src/util.js';

test('출발할 때마다 출발 녹음, 멈출 때마다 감속 녹음을 한 번씩만 튼다', () => {
  const ride = new Ride(), v = new BusVoice();
  ride.depart(2);
  const log = [];
  for (let i = 0; i < 60 * 60 * 15; i++) {
    ride.update(1 / 60);
    for (const e of ride.drain()) log.push(e.type);
    const cue = v.update(1 / 60, ride);
    if (cue) { assert.ok(cue[1] >= 0 && cue[1] < LENGTH[cue[0]]); log.push(cue[0]); }
  }
  // depart → go → slow → arrive 가 되풀이된다
  const s = log.join(' ');
  assert.ok(log.filter((x) => x === 'arrive').length > 12);
  assert.ok(!/go go|slow slow/.test(s), '같은 녹음을 겹쳐 틀지 않는다');
  for (const part of s.split('depart ').slice(1, -1)) assert.match(part, /^go (slow )?arrive ?$/, part);
});

test('감속 녹음은 버스가 실제로 멈추는 때에 맞춰 끝난다', () => {
  const ride = new Ride(), v = new BusVoice();
  ride.depart(1);
  let start = null, t = 0;
  const off = [];
  for (let i = 0; i < 60 * 60 * 15; i++) {
    t += 1 / 60;
    ride.update(1 / 60);
    const cue = v.update(1 / 60, ride);
    if (cue?.[0] === 'slow') start = [t, cue[1]];
    for (const e of ride.drain()) if (e.type === 'arrive' && start) { off.push(start[1] + t - start[0] - 8.9); start = null; }
  }
  assert.ok(off.length > 10);
  const avg = off.reduce((a, b) => a + Math.abs(b), 0) / off.length;
  assert.ok(avg < 2, `평균 ${avg.toFixed(2)}초 어긋남`);
});

test('엔진 소리가 비는 순간이 없다', () => {
  const ride = new Ride(), v = new BusVoice();
  ride.depart(1);
  for (let i = 0; i < 60 * 60 * 10; i++) {
    ride.update(1 / 60);
    v.update(1 / 60, ride);
    const g = v.gain;
    assert.ok(g.idle + g.drive + (g.go || 0) + (g.slow || 0) >= 0.4, `${v.phase} ${JSON.stringify(g)}`);
  }
});

test('정류장 순서: 문이 다 열린 뒤 카드, 카드가 끝난 뒤 문 닫힘, 다 닫힌 뒤 출발', () => {
  const r = rng(4);
  for (let i = 0; i < 400; i++) {
    const left = 11 + r() * 5, p = stopPlan(left, r), at = (n) => p.filter((q) => q[1] === n).map((q) => q[0]);
    const cards = at('card');
    assert.ok(cards.length >= 1 && cards.length <= 3);
    assert.ok(Math.min(...cards) > at('open')[0] + DOOR.open);
    assert.ok(Math.max(...cards) < at('close')[0]);
    assert.ok(at('close')[0] + DOOR.close < left);
  }
});

test('녹음 파일이 모두 있고, 합쳐도 1.2MB를 넘지 않는다', () => {
  const dir = new URL('../src/sounds/', import.meta.url), files = readdirSync(dir);
  for (const n of ['idle', 'drive', 'go', 'slow', 'rainbus', 'open', 'close', 'brake', 'bell', 'card']) assert.ok(files.includes(`${n}.mp3`), n);
  assert.ok(files.reduce((a, f) => a + statSync(new URL(f, dir)).size, 0) < 1.2 * 1048576);
});

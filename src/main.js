import * as THREE from 'three';
import '@fontsource/black-han-sans/korean-400.css';
import '@fontsource/black-han-sans/latin-400.css';
import '@fontsource/do-hyeon/korean-400.css';
import '@fontsource/do-hyeon/latin-400.css';
import '@fontsource/jua/korean-400.css';
import '@fontsource/jua/latin-400.css';
import '@fontsource/gowun-batang/korean-400.css';
import '@fontsource/gowun-batang/latin-400.css';
import { Ride, HALTS } from './ride.js';
import { World } from './world/world.js';
import { Glass } from './glass/glass.js';
import { Cabin } from './cabin.js';
import { Post } from './post.js';
import { Sound } from './audio.js';
import { stopPlan } from './voice.js';
import { Quality } from './quality.js';
import { clamp, damp, lerp, smooth } from './util.js';

const $ = (id) => document.getElementById(id);
const Q = new URLSearchParams(location.search); // 확인용: ?s=520&skip&view=out&q=0.8
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.25 : 1;

async function boot() {
  const intro = $('intro'), go = intro.querySelector('.go');
  await Promise.all(['Black Han Sans', 'Do Hyeon', 'Jua', 'Gowun Batang'].map((f) => document.fonts.load(`40px "${f}"`, '가힣용산03A').catch(() => {})));
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance', alpha: false });
  } catch {
    go.textContent = '이 브라우저에서는 3D 화면을 열 수 없습니다. 최신 크롬이나 엣지로 열어 주세요.';
    return;
  }
  $('c').addEventListener('webglcontextlost', (e) => { e.preventDefault(); intro.hidden = false; intro.classList.remove('gone'); go.textContent = '그래픽 연결이 끊겼습니다. 새로고침해 주세요.'; });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x000000, 1);
  renderer.autoClear = false;
  renderer.info.autoReset = false;

  const start = Number(Q.get('s') || HALTS[0].at);
  const skip = Q.has('skip');
  const ride = new Ride({ s: start, waiting: !Q.has('go') });
  const world = new World(renderer, { atlasSize: Math.min(4096, renderer.capabilities.maxTextureSize) });
  const glass = new Glass();
  const cabin = new Cabin(world.atlas, glass);
  const post = new Post();
  const sound = new Sound();
  const cam = new THREE.PerspectiveCamera(54, 1, 0.05, 300);
  const out = new THREE.PerspectiveCamera(54, 1, 0.3, 400);
  out.matrixAutoUpdate = true;
  let rtIn, rtCabin, W, H;

  // 해상도: 느리면 조금씩 낮춘다
  let q = Number(Q.get('q')) || 1;
  const maxPx = 2200 * 1240;
  function resize() {
    const cw = innerWidth || 1280, ch = innerHeight || 720;
    let k = Math.min(devicePixelRatio || 1, 2) * q;
    k = Math.min(k, Math.sqrt(maxPx / (cw * ch)));
    W = Math.max(2, Math.round(cw * k));
    H = Math.max(2, Math.round(ch * k));
    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    const asp = W / H;
    const hmax = Math.tan((47 * Math.PI) / 180);
    const v = Math.min(Math.tan((27.5 * Math.PI) / 180), hmax / asp);
    cam.fov = out.fov = (Math.atan(v) * 360) / Math.PI;
    cam.aspect = out.aspect = asp;
    cam.updateProjectionMatrix();
    out.updateProjectionMatrix();
    // 창밖은 젖은 유리 너머라 조금 낮은 해상도로도 차이가 없다
    const ws = Math.min(1, Math.max(0.72, 1080 / H));
    world.setSize(Math.round(W * ws), Math.round(H * ws));
    glass.setSize(W, H);
    post.setSize(W, H);
    rtIn?.dispose();
    rtCabin?.dispose();
    const o = { type: THREE.HalfFloatType, depthBuffer: true };
    rtIn = new THREE.WebGLRenderTarget(Math.max(2, W >> 2), Math.max(2, H >> 2), { ...o, samples: 4 });
    rtCabin = new THREE.WebGLRenderTarget(W, H, { ...o, samples: 4 });
    glass.U.tIn.value = rtIn.texture;
  }
  resize();
  let rz;
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(resize, 120); });

  glass.prewarm(renderer);

  // 이야기의 흐름: title → boarding → riding
  let mode = skip ? 'riding' : 'title';
  let mt = 0;
  let fade = 0, blur = 1;
  const seq = [];
  const at = (t, fn) => seq.push([t, fn]);
  function board() {
    if (mode !== 'title') return;
    mode = 'boarding';
    mt = 0;
    sound.start();
    intro.classList.add('gone');
    $('credit').classList.add('gone');
    at(0.4, () => sound.door(true));
    at(2.0, () => sound.step(0.5));
    at(2.5, () => sound.step(0.45));
    at(3.5, () => sound.card());
    at(4.3, () => sound.step(0.25));
    at(4.8, () => sound.step(0.1));
    at(5.3, () => sound.step(0));
    at(6.6, () => sound.sit());
    at(7.4, () => sound.door(false));
    at(11.0, () => ride.depart(0));
    at(11.2, () => { mode = 'riding'; });
    setTimeout(() => { $('tools').hidden = false; intro.hidden = true; }, 2600);
  }
  intro.addEventListener('click', board);
  if (skip) { intro.hidden = $('credit').hidden = true; fade = 1; blur = 0; ride.depart(Q.has('go') ? 0 : 6); $('tools').hidden = false; addEventListener('pointerdown', () => sound.start(), { once: true }); }
  $('snd').onclick = () => { sound.start(); $('snd').textContent = sound.toggle() ? '소리 끄기' : '소리 켜기'; };
  $('full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch?.(() => {});
  document.addEventListener('fullscreenchange', () => { $('full').textContent = document.fullscreenElement ? '전체 화면 끝내기' : '전체 화면'; });
  let hideT;
  addEventListener('pointermove', () => { $('tools').classList.add('show'); document.body.style.cursor = ''; clearTimeout(hideT); hideT = setTimeout(() => { $('tools').classList.remove('show'); if (mode !== 'title') document.body.style.cursor = 'none'; }, 2600); });

  // 마우스를 따라 고개를 돌린다. 손가락은 끌어서 움직인다
  const look = { x: 0, y: 0, tx: 0, ty: 0 };
  let drag = null;
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') { look.tx = clamp((e.clientX / innerWidth) * 2 - 1, -1, 1); look.ty = clamp((e.clientY / innerHeight) * 2 - 1, -1, 1); return; }
    if (!drag) return;
    look.tx = clamp(drag.x - ((e.clientX - drag.px) / innerWidth) * 2.2, -1, 1);
    look.ty = clamp(drag.y - ((e.clientY - drag.py) / innerHeight) * 2.2, -1, 1);
  });
  addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') drag = { px: e.clientX, py: e.clientY, x: look.tx, y: look.ty }; });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { drag = null; });
  // 마우스가 화면 밖으로 나가면 마지막으로 보던 곳을 그대로 본다

  const body = { roll: 0, pitch: 0, y: 0, vy: 0, vr: 0, rr: 0 };
  let t = 0, last = 0, focus = 0.55, focusT = 0.75, focusHold = 9, bellWas = 0;
  const quality = new Quality(q);
  cabin.message('이번 정류장은 디지텍고등학교앞입니다');

  function frame(now) {
    requestAnimationFrame(frame);
    const raw = (now - last) / 1000 || 0.016;
    last = now;
    const dt = clamp(raw, 0.001, 0.05);
    if (!window.__bus.paused) tick(dt);
    if (document.hidden || window.__bus.paused || Q.has('q')) return;
    const nq = quality.sample(raw);
    if (nq !== null) { q = nq; resize(); }
  }

  // 정해 둔 시간 뒤에 할 일. 화면이 멈추면 함께 멈춘다
  const queue = [];
  const later = (sec, fn) => queue.push([t + sec, fn]);

  function tick(dt) {
    t += dt;
    for (let i = queue.length - 1; i >= 0; i--) if (queue[i][0] <= t) queue.splice(i, 1)[0][1]();
    if (mode === 'boarding') {
      mt += dt;
      while (seq.length && seq[0][0] <= mt) seq.shift()[1]();
      fade = 0.5 * (1 - smooth(0, 1.3, mt)) + smooth(1.9, 6.4, mt);
      blur = 1 - smooth(3.0, 8.4, mt);
    } else if (mode === 'riding') { fade = damp(fade, 1, 1, dt); blur = damp(blur, 0, 2, dt); } else { fade = damp(fade, 0.5, 0.9, dt); blur = 1; }

    ride.update(dt);
    for (const e of ride.drain()) {
      if (e.type === 'arrive') {
        if (e.halt.kind === 'stop') for (const [t, cue] of stopPlan(e.halt.left)) later(t, () => sound.cue(cue));
      }
      if (e.type === 'depart' && e.halt.kind === 'light') sound.brake(); // 신호가 바뀌면 브레이크를 푼다
      if (e.type === 'depart' && ride.target) cabin.message(ride.target.kind === 'stop' ? `다음 정류장은 ${ride.target.name}입니다` : '용산03   12월 24일   안전 운행');
    }
    world.eye.yaw = -cam.rotation.y;
    world.eye.half = Math.atan(Math.tan((cam.fov * Math.PI) / 360) * cam.aspect);
    world.update(dt, ride);
    cabin.update(dt, ride, world, t);
    if (cabin.bell && !bellWas) sound.bellRing();
    bellWas = cabin.bell;
    sound.update(dt, ride, world.traffic.passBy);

    // 차체의 흔들림
    const sp = Math.min(1, ride.v / 7);
    const bump = (Math.sin(ride.s * 1.9) * Math.sin(ride.s * 0.73 + 1) + Math.sin(ride.s * 4.7 + 2) * 0.35) * sp;
    body.vy += (-body.y * 190 - body.vy * 11 + bump * 0.72) * dt; body.y += body.vy * dt;
    body.vr += (-body.rr * 60 - body.vr * 6 + (Math.sin(ride.s * 0.83) + Math.sin(ride.s * 2.1 + 3) * 0.6) * sp * 0.16) * dt; body.rr += body.vr * dt;
    body.pitch = damp(body.pitch, -ride.a * 0.0085, 5, dt);
    const idle = (1 - sp * 0.75) * 0.00042;
    const vib = Math.sin(t * 71) * idle + Math.sin(t * 47.3) * idle * 0.6;

    // 앉은 사람의 시선
    const k = mode === 'title' ? 0 : mode === 'boarding' ? smooth(2.6, 8.0, mt) : 1;
    const e = k * k * (3 - 2 * k);
    const walk = mode === 'boarding' ? Math.sin(mt * 6.4) * 0.018 * (1 - smooth(4.6, 5.6, mt)) : 0;
    const br = Math.sin(t * 1.05) * 0.0016;
    const lookX = (Math.sin(t * 0.071) * 0.5 + Math.sin(t * 0.0437 + 1.3) * 0.5) * calm;
    const lookY = Math.sin(t * 0.0593 + 0.6) * calm;
    cam.position.set(lerp(-0.42, 0, e) - ride.a * 0.012 * calm + lookX * 0.018, lerp(2.36, 2.02, e) + walk + br + (body.y * 0.6 + vib) * calm, lerp(0.0, -0.45, e) + body.rr * 0.12 * calm);
    look.x = damp(look.x, look.tx, 3.4, dt);
    look.y = damp(look.y, look.ty, 3.4, dt);
    const ease = (v) => v * (0.6 + 0.4 * v * v); // 가운데서는 천천히, 끝으로 갈수록 크게
    const yaw = -ease(look.x) * (look.x > 0 ? 0.62 : 0.52) * e, tilt = -ease(look.y) * 0.21 * e;
    cam.position.x += Math.sin(-yaw) * 0.09; // 목을 축으로 돌면 눈도 조금 움직인다
    cam.position.z += (1 - Math.cos(yaw)) * -0.05;
    cam.position.y += tilt * 0.05;
    cam.rotation.order = 'YXZ';
    out.rotation.order = 'YXZ';
    cam.rotation.set(tilt + lerp(-0.22, -0.078, e) + lookY * 0.012 + body.y * 0.16 * calm, yaw + lerp(-0.5, -0.075, e) - lookX * 0.045, (body.pitch * 0.35 + body.rr * 0.06) * calm);
    cam.updateMatrixWorld();
    out.position.copy(cam.position);
    out.rotation.copy(cam.rotation);
    out.position.y += (body.y * 0.7) * calm;
    out.rotation.z += -body.pitch * calm;
    out.rotation.x += body.rr * 0.05 * calm;
    out.updateMatrixWorld();

    // 눈의 초점이 유리의 물방울과 창밖을 천천히 오간다
    focusHold -= dt;
    if (focusHold < 0) { focusHold = 9 + Math.random() * 16; focusT = Math.random() < 0.3 ? 0.12 + Math.random() * 0.2 : 0.62 + Math.random() * 0.3; }
    focus = damp(focus, focusT, 0.55, dt);

    const ceil = ride.halt && ride.halt.kind === 'stop' ? 1.15 : 0.82;
    const C = glass.U.uCeil.value;
    const c = damp(C.g, 0.95 * ceil * 0.46, 2.2, dt);
    C.setRGB(c * 1.05, c, c * 0.88);
    cabin.led.color.setRGB(c * 0.36, c * 0.34, c * 0.29);
    glass.U.uEyeP.value.copy(cam.position);

    draw(dt);
  }

  function draw(dt) {
    renderer.info.reset();
    renderer.autoClear = false;
    const src = world.render(renderer, out);
    if (Q.get('view') === 'out') {  post.final.u.uFade.value = 1; post.render(renderer, world.rtMain); return; }
    glass.step(renderer, dt, ride.v, clamp(ride.v / 9 + Math.abs(ride.a) * 0.4));
    glass.drawDrops(renderer);
    glass.process(renderer, src, focus);
    renderer.setRenderTarget(rtIn);
    renderer.clear();
    renderer.render(cabin.inner, cam);
    renderer.setRenderTarget(rtCabin);
    renderer.clear();
    renderer.render(cabin.scene, cam);
    const F = post.final.u;
    F.uT.value = t % 100;
    F.uFade.value = fade;
    F.uBlur.value = blur;
    post.render(renderer, rtCabin);
  }

  // 확인용 손잡이
  window.__bus = { paused: false, look, ride, world, glass, cabin, post, cam, out, sound, renderer, tick, get q() { return q; }, set q(v) { q = v; resize(); }, setFocus(v) { focus = focusT = v; focusHold = 1e9; }, size: () => [W, H] };
  tick(0.016);
  world.warm(renderer, out); // 처음 나타날 때 끊기지 않게 모든 모형을 미리 올린다
  window.__bus.ready = performance.now();
  intro.dataset.state = 'ready';
  go.textContent = '창가에 앉기';
  requestAnimationFrame((n) => { last = n; frame(n); });
}
boot().catch((e) => {
  console.error(e);
  document.querySelector('#intro .go').textContent = '화면을 준비하지 못했습니다. 새로고침해 주세요.';
});

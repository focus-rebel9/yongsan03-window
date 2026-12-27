// 버스 안에서 들리는 소리. 엔진, 문, 카드, 하차벨은 실제 녹음을 잘라 쓴다 (출처는 README와 시작 화면).
import { BusVoice, LENGTH } from './voice.js';

// 소리 파일을 글자로 품어 한 장짜리 HTML에서도 들리게 한다
const FILES = import.meta.glob('./sounds/*.mp3', { eager: true, query: '?inline', import: 'default' });
const MASTER = 0.82;
const LOOP_AT = 0.15; // 되감는 자리. 파일 끝에 처음 0.4초가 겹쳐 있어 압축 여백과 무관하게 이어진다

const bytes = (uri) => {
  const s = atob(uri.slice(uri.indexOf(',') + 1)), b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b.buffer;
};

export class Sound {
  constructor() {
    this.on = true;
    this.ok = false;
    this.voice = new BusVoice();
  }

  async start(ctx) {
    if (this.c) return;
    try {
      const C = (this.c = ctx || new (window.AudioContext || window.webkitAudioContext)());
      this.out = C.createGain();
      this.out.gain.value = 0;
      const comp = C.createDynamicsCompressor();
      comp.threshold.value = -5; // 갑자기 큰 소리만 누른다. 더 누르면 서 있을 때와 달릴 때의 차이가 사라진다
      comp.ratio.value = 3;
      this.out.connect(comp).connect(C.destination);
      this.fx = {};
      await Promise.all(Object.entries(FILES).map(async ([path, uri]) => { this.fx[path.match(/(\w+)\.mp3$/)[1]] = await C.decodeAudioData(bytes(uri)); }));

      this.white = this.noise(4, false);
      this.brown = this.noise(6, true);
      // 지붕과 창에 떨어지는 비는 녹음 아래에 얇게 깐다
      this.rainLow = this.bed(this.brown, 'lowpass', 480, 0.5, 0.045);
      this.rainHi = this.bed(this.white, 'bandpass', 3600, 0.45, 0.011);
      this.pass = this.bed(this.white, 'bandpass', 1500, 0.5, 0, 0);
      this.loops = { idle: this.loop('idle', 1), drive: this.loop('drive', 0), rainbus: this.loop('rainbus', 0.2) };
      this.shot = null;

      this.ok = true;
      this.nextWipe = 2;
      this.fade(this.on ? 1 : 0, 2.5);
    } catch (e) {
      this.ok = false; // 소리가 막혀도 화면은 계속된다
    }
  }

  loop(name, gain) {
    const C = this.c, s = C.createBufferSource(), g = C.createGain();
    s.buffer = this.fx[name];
    s.loop = true;
    s.loopStart = LOOP_AT;
    s.loopEnd = LOOP_AT + LENGTH[name];
    g.gain.value = gain;
    s.connect(g).connect(this.out);
    s.start(0, LOOP_AT + Math.random() * (LENGTH[name] - 0.5));
    return { g: g.gain, rate: s.playbackRate };
  }

  noise(sec, brown) {
    const C = this.c, b = C.createBuffer(2, C.sampleRate * sec, C.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let l = 0;
      for (let i = 0; i < d.length; i++) {
        const w = Math.random() * 2 - 1;
        if (brown) { l = (l + 0.02 * w) / 1.02; d[i] = l * 3.4; } else d[i] = w;
      }
      const n = 2000;
      for (let i = 0; i < n; i++) d[i] = d[i] * (i / n) + d[d.length - n + i] * (1 - i / n);
    }
    return b;
  }

  bed(buf, type, f, q, gain, pan) {
    const C = this.c, s = C.createBufferSource(), fl = C.createBiquadFilter(), g = C.createGain();
    s.buffer = buf;
    s.loop = true;
    s.loopEnd = buf.duration - 0.05;
    fl.type = type;
    fl.frequency.value = f;
    fl.Q.value = q;
    g.gain.value = gain;
    s.connect(fl).connect(g);
    const r = { g: g.gain, f: fl.frequency };
    if (pan !== undefined) { const p = C.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(this.out); r.pan = p.pan; } else g.connect(this.out);
    s.start(0, Math.random() * 2);
    return r;
  }

  fade(v, t = 0.6) {
    if (!this.ok) return;
    const g = this.out.gain, now = this.c.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(v * MASTER, now + t);
  }
  toggle() {
    this.on = !this.on;
    this.fade(this.on ? 1 : 0);
    return this.on;
  }

  /** 녹음 한 토막을 튼다 */
  play(name, { gain = 1, pan = 0, at = 0, rate = 1 } = {}) {
    if (!this.ok) return null;
    const C = this.c, s = C.createBufferSource(), g = C.createGain(), p = C.createStereoPanner();
    s.buffer = this.fx[name];
    s.playbackRate.value = rate;
    g.gain.value = gain;
    p.pan.value = pan;
    s.connect(g).connect(p).connect(this.out);
    s.start(0, at);
    return { name, g: g.gain, s };
  }

  burst(buf, type, f0, f1, q, gain, a, d, pan = 0) {
    if (!this.ok) return;
    const C = this.c, t = C.currentTime, s = C.createBufferSource(), f = C.createBiquadFilter(), g = C.createGain(), p = C.createStereoPanner();
    s.buffer = buf;
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + a + d);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    p.pan.value = pan;
    s.connect(f).connect(g).connect(p).connect(this.out);
    s.start(t, Math.random() * 2, a + d + 0.05);
  }

  door(open) { this.play(open ? 'open' : 'close', { gain: 0.95, pan: 0.3 }); }
  brake() { this.play('brake', { gain: 0.8, pan: -0.1, rate: 0.96 + Math.random() * 0.08 }); }
  card() { this.play('card', { gain: 0.42 + Math.random() * 0.12, pan: 0.4 }); }
  bellRing() { this.play('bell', { gain: 0.5, pan: 0.15 }); }
  step(k) { this.burst(this.brown, 'lowpass', 220, 90, 0.7, 0.3, 0.012, 0.15, k); }
  sit() { this.burst(this.brown, 'lowpass', 180, 60, 0.7, 0.4, 0.03, 0.35, 0); }
  cue(name) {
    ({ open: () => this.door(true), close: () => this.door(false), card: () => this.card() })[name]?.();
  }

  update(dt, ride, pass) {
    const V = this.voice, cue = V.update(dt, ride);
    if (!this.ok) return;
    const T = this.c.currentTime, set = (p, v, k = 0.12) => p.setTargetAtTime(v, T, k);
    if (cue) {
      if (this.shot) { set(this.shot.g, 0, 0.45); this.shot.s.stop(T + 3); }
      this.shot = this.play(cue[0], { gain: 0, at: cue[1] });
      this.shot.k = cue[0] === 'slow' ? 0.35 : 0.12; // 달리던 소리와 겹치며 넘어간다
    }
    if (this.shot) set(this.shot.g, V.gain[this.shot.name] || (V.phase === 'drive' || V.phase === 'idle' ? 0.8 : 0), this.shot.k);
    set(this.loops.idle.g, V.gain.idle * 0.9, V.phase === 'idle' ? 0.9 : 0.7);
    set(this.loops.drive.g, V.gain.drive, V.phase === 'drive' ? 0.9 : 0.6);
    set(this.loops.drive.rate, V.rate, 0.6);
    set(this.loops.rainbus.g, 0.2 + 0.26 * Math.min(1, ride.v / 8), 0.8);
    if (pass) {
      const near = Math.exp(-(pass.rel * pass.rel) / 14) * (4.4 / (1.4 - pass.z));
      set(this.pass.g, near * Math.min(1, Math.abs(pass.dv) / 13 + pass.v / 30) * 0.1, 0.07);
      set(this.pass.pan, Math.max(-0.9, Math.min(0.9, pass.rel / 6)), 0.08);
      set(this.pass.f, 1050 + Math.min(1, Math.abs(pass.dv) / 16) * 900, 0.1);
    } else set(this.pass.g, 0, 0.3);
    this.nextWipe -= dt;
    if (this.nextWipe < 0) {
      this.nextWipe = 1.55;
      this.wipe = !this.wipe;
      this.burst(this.white, 'bandpass', this.wipe ? 420 : 620, this.wipe ? 640 : 400, 2.2, 0.011, 0.22, 0.42, 0.55);
    }
    if (Math.random() < dt * 4) this.burst(this.white, 'bandpass', 1500 + Math.random() * 2600, 900, 7, 0.008 + Math.random() * 0.02, 0.001, 0.03, Math.random() * 1.6 - 0.9);
  }
}

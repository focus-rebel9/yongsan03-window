// 거리의 모든 그림을 한 장(색)과 한 장(성질: R 발광, G 광택, B 색입힘)에 그린다.
import * as THREE from 'three';
import { rng, clamp } from '../util.js';

const SANS = '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif';
export const FONT = { black: `"Black Han Sans",${SANS}`, dohyeon: `"Do Hyeon",${SANS}`, jua: `"Jua",${SANS}`, sans: SANS };

export class Atlas {
  constructor(size = 4096) {
    this.size = size;
    this.high = size * 1.25;
    this.c = canvas(size, this.high);
    this.m = canvas(size / 2, this.high / 2);
    this.x = this.c.getContext('2d');
    this.mx = this.m.getContext('2d');
    this.mx.fillStyle = 'rgb(255,70,255)';
    this.mx.fillRect(0, 0, size, this.high);
    this.mx.scale(0.5, 0.5);
    this.cells = {};
    this.cx = this.cy = this.rowH = 0;
  }
  /** draw(ctx, w, h, mask) */
  cell(name, w, h, draw, pad = 6) {
    if (this.cx + w + pad * 2 > this.size) {
      this.cx = 0;
      this.cy += this.rowH;
      this.rowH = 0;
    }
    if (this.cy + h + pad * 2 > this.high) throw new Error('atlas full at ' + name);
    const x = this.cx + pad;
    const y = this.cy + pad;
    for (const g of [this.x, this.mx]) {
      g.save();
      g.beginPath();
      g.rect(x - pad, y - pad, w + pad * 2, h + pad * 2);
      g.clip();
      g.translate(x, y);
    }
    draw(this.x, w, h, this.mx);
    this.x.restore();
    this.mx.restore();
    this.cx += w + pad * 2;
    this.rowH = Math.max(this.rowH, h + pad * 2);
    const S = this.size, T = this.high;
    return (this.cells[name] = { u0: x / S, v0: 1 - (y + h) / T, u1: (x + w) / S, v1: 1 - y / T, w, h });
  }
  textures(aniso) {
    const mk = (cv, srgb) => {
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = aniso;
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.onUpdate = () => { cv.width = cv.height = 1; }; // 올린 뒤에는 원본(100MB)을 비운다
      return t;
    };
    return { tA: mk(this.c, true), tM: mk(this.m, false) };
  }
}

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

const fill = (g, c, x, y, w, h) => {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
};
const maskFill = (m, e, gl, t, x, y, w, h) => fill(m, `rgb(${e},${gl},${t})`, x, y, w, h);
const glow = (g, x, y, r, c, a = 1) => {
  const q = g.createRadialGradient(x, y, 0, x, y, r);
  q.addColorStop(0, c.replace('A', a));
  q.addColorStop(1, c.replace('A', 0));
  g.fillStyle = q;
  g.fillRect(x - r, y - r, r * 2, r * 2);
};
function noise(g, w, h, r, n, a, cols, s0 = 1, s1 = 4) {
  for (let i = 0; i < n; i++) {
    g.globalAlpha = r() * a;
    g.fillStyle = r.pick(cols);
    const s = r.range(s0, s1);
    g.fillRect(r() * w, r() * h, s * r.range(0.6, 2.2), s);
  }
  g.globalAlpha = 1;
}
function text(g, s, x, y, size, font, color, maxW, align = 'center') {
  g.font = `${size}px ${font}`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(s, x, y, maxW);
}

/** 앉거나 선 사람 그림자 */
function person(g, x, y, h, c, r, sit = false) {
  g.save();
  g.filter = `blur(${Math.round(h * 0.03)}px)`; // 뒷벽 쪽 사람은 흐릿한 그림자로만
  g.globalAlpha = 0.6;
  g.fillStyle = c;
  const hd = h * (sit ? 0.12 : 0.075);
  g.beginPath();
  g.ellipse(x, y - h + hd, hd * 0.82, hd, 0, 0, 7);
  g.fill();
  g.beginPath();
  const sw = h * (sit ? 0.24 : 0.14);
  const top = y - h + hd * 2.1;
  g.moveTo(x - sw * 0.35, top);
  g.quadraticCurveTo(x - sw, top + sw * 0.15, x - sw * 1.05, top + h * 0.3);
  g.lineTo(x - sw * 0.8, y);
  g.lineTo(x + sw * 0.8, y);
  g.lineTo(x + sw * 1.05, top + h * 0.3);
  g.quadraticCurveTo(x + sw, top + sw * 0.15, x + sw * 0.35, top);
  g.fill();
  g.restore();
}

function shelves(g, x, y, w, h, rows, cols, r, back = '#d8dcd8') {
  fill(g, back, x, y, w, h);
  const rh = h / rows;
  for (let i = 0; i < rows; i++) {
    let px = x + 2;
    while (px < x + w - 3) {
      const pw = r.range(4, 11);
      const ph = rh * r.range(0.45, 0.8);
      const n = r.chance(0.6) ? 1 + Math.floor(r() * 4) : 1;
      const c = r.pick(cols);
      for (let k = 0; k < n && px < x + w - pw; k++) {
        fill(g, c, px, y + (i + 1) * rh - ph - 3, pw - 1, ph);
        g.globalAlpha = 0.35;
        fill(g, '#fff', px + 1, y + (i + 1) * rh - ph * 0.7 - 3, pw - 3, ph * 0.22);
        g.globalAlpha = 1;
        px += pw;
      }
      px += r() * 3;
    }
    fill(g, 'rgba(60,60,60,.55)', x, y + (i + 1) * rh - 3, w, 3);
    fill(g, 'rgba(0,0,0,.22)', x, y + i * rh, w, rh * 0.16);
  }
}

const PRODUCTS = ['#d23b32', '#e8b83a', '#2f6fb3', '#3f9a52', '#f0ece2', '#e07a2e', '#7b3f98', '#f4f4f4', '#222', '#c9486b', '#57b7c9'];
const INT = {
  mart(g, w, h, r) {
    fill(g, '#eef2ee', 0, 0, w, h);
    shelves(g, 0, h * 0.2, w * 0.52, h * 0.8, 5, PRODUCTS, r);
    fill(g, '#cfe6f2', w * 0.54, h * 0.16, w * 0.46, h * 0.84);
    for (let i = 0; i < 4; i++) {
      const x = w * (0.55 + i * 0.112);
      shelves(g, x, h * 0.2, w * 0.1, h * 0.76, 6, ['#d23b32', '#2f8f4a', '#f2f2ee', '#2e64b0', '#e8a53a', '#6b3a1e'], r, '#e8f6ff');
    }
    fill(g, '#2c8a57', 0, h * 0.09, w, h * 0.05);
    for (let i = 0; i < 6; i++) fill(g, r.pick(['#ffdf4a', '#e0463c', '#fff']), w * (0.03 + i * 0.165), h * 0.02, w * 0.12, h * 0.11);
    person(g, w * 0.4, h, h * 0.62, '#2b3440', r);
  },
  cafe(g, w, h, r) {
    fill(g, '#4a2f1d', 0, 0, w, h);
    for (let i = 0; i < 26; i++) fill(g, r.pick(['#54351f', '#432a19', '#5d3c25']), 0, (i * h) / 26, w, h / 27);
    fill(g, '#15130f', w * 0.3, h * 0.1, w * 0.42, h * 0.27);
    g.strokeStyle = 'rgba(240,232,210,.75)';
    g.lineWidth = 2;
    for (let i = 0; i < 7; i++) for (const k of [0.33, 0.54]) {
      g.beginPath();
      g.moveTo(w * k, h * (0.14 + i * 0.031));
      g.lineTo(w * (k + r.range(0.07, 0.15)), h * (0.14 + i * 0.031));
      g.stroke();
    }
    shelves(g, w * 0.03, h * 0.16, w * 0.22, h * 0.36, 3, ['#e9dcc3', '#8b5a34', '#c0a07a', '#efe9dd'], r, '#3a2417');
    fill(g, '#c9a877', w * 0.24, h * 0.66, w * 0.6, h * 0.05);
    fill(g, '#6b4529', w * 0.24, h * 0.7, w * 0.6, h * 0.3);
    fill(g, '#b9bec2', w * 0.6, h * 0.53, w * 0.13, h * 0.13);
    person(g, w * 0.46, h * 0.98, h * 0.64, '#1d1a18', r);
    person(g, w * 0.13, h, h * 0.42, '#241d1a', r, true);
    person(g, w * 0.93, h, h * 0.44, '#2e2622', r, true);
    for (let i = 0; i < 4; i++) glow(g, w * (0.16 + i * 0.23), h * 0.12, h * 0.42, 'rgba(255,190,105,A)', 0.75);
  },
  pub(g, w, h, r) {
    fill(g, '#3c2114', 0, 0, w, h);
    for (let i = 0; i < 9; i++) for (let j = 0; j < 18; j++) fill(g, r.pick(['#4b2716', '#55301d', '#432013']), j * w / 18 + (i % 2) * w / 36, i * h * 0.075, w / 18.6, h * 0.07);
    shelves(g, w * 0.55, h * 0.16, w * 0.4, h * 0.34, 3, ['#8a4b18', '#c98a2e', '#2f5a34', '#d9c9a0', '#5a1e16'], r, '#5a3216');
    for (let i = 0; i < 3; i++) fill(g, r.pick(['#e6d9b8', '#c33a2a', '#d9a53c']), w * (0.05 + i * 0.15), h * 0.14, w * 0.11, h * 0.24);
    for (let i = 0; i < 6; i++) person(g, w * (0.08 + i * 0.165) + r() * 14, h, h * r.range(0.4, 0.47), r.pick(['#1a1411', '#2c1d18', '#1c2028', '#38241c']), r, true);
    fill(g, '#7b4a26', 0, h * 0.86, w, h * 0.03);
    for (let i = 0; i < 9; i++) glow(g, w * (0.05 + i * 0.112), h * (0.08 + 0.03 * Math.sin(i * 1.8)), h * 0.2, 'rgba(255,176,82,A)', 0.95);
  },
  diner(g, w, h, r) {
    fill(g, '#ead9b4', 0, 0, w, h);
    fill(g, '#b98a53', 0, h * 0.62, w, h * 0.38);
    for (let i = 0; i < 7; i++) {
      const x = w * (0.04 + i * 0.137);
      fill(g, '#fbf7ea', x, h * 0.12, w * 0.1, h * 0.26);
      text(g, r.pick(['국밥', '제육', '김밥', '라면', '순대', '떡볶이', '만두', '냉면', '비빔밥']), x + w * 0.05, h * 0.19, h * 0.075, FONT.dohyeon, '#b3261e', w * 0.09);
      text(g, r.pick(['8,000', '7,500', '9,000', '4,500']), x + w * 0.05, h * 0.3, h * 0.055, FONT.sans, '#333', w * 0.09);
    }
    for (let i = 0; i < 5; i++) person(g, w * (0.1 + i * 0.2) + r() * 12, h, h * r.range(0.42, 0.5), r.pick(['#2a2f3a', '#4a3a30', '#23262b', '#5a4a44']), r, true);
    fill(g, '#d8c19a', 0, h * 0.85, w, h * 0.04);
  },
  pharmacy(g, w, h, r) {
    fill(g, '#f3f6f3', 0, 0, w, h);
    shelves(g, 0, h * 0.13, w, h * 0.5, 4, ['#fff', '#dfe9f4', '#4a9a6a', '#d9534a', '#3a78b8', '#f1d36a', '#eee'], r, '#dfe5e2');
    fill(g, '#fff', w * 0.1, h * 0.7, w * 0.8, h * 0.3);
    fill(g, '#2e9a5b', w * 0.1, h * 0.68, w * 0.8, h * 0.04);
    person(g, w * 0.6, h * 0.98, h * 0.62, '#eef0f2', r);
    person(g, w * 0.32, h, h * 0.66, '#2b2d38', r);
  },
  laundry(g, w, h, r) {
    fill(g, '#dfe6ea', 0, 0, w, h);
    fill(g, '#8b9298', 0, h * 0.1, w, 4);
    fill(g, '#8b9298', 0, h * 0.5, w, 4);
    for (const y of [0.11, 0.51]) for (let x = 4; x < w; x += r.range(8, 17)) {
      const c = r.pick(['#22252c', '#3b4454', '#7a5a48', '#c9c2b4', '#5b2a2f', '#8a8f96', '#efe9df', '#2f3f34']);
      fill(g, c, x, h * y, r.range(9, 15), h * r.range(0.26, 0.38));
      fill(g, 'rgba(255,255,255,.22)', x + 1, h * y, 3, h * 0.3);
    }
    person(g, w * 0.72, h, h * 0.62, '#39424e', r);
  },
  realty(g, w, h, r) {
    fill(g, '#eee9d9', 0, 0, w, h);
    fill(g, '#cfe0c8', w * 0.08, h * 0.12, w * 0.38, h * 0.42);
    g.strokeStyle = '#8aa08a';
    for (let i = 0; i < 22; i++) {
      g.lineWidth = r.range(1, 4);
      g.beginPath();
      g.moveTo(w * r.range(0.08, 0.46), h * r.range(0.12, 0.54));
      g.lineTo(w * r.range(0.08, 0.46), h * r.range(0.12, 0.54));
      g.stroke();
    }
    fill(g, '#6b4a30', w * 0.52, h * 0.66, w * 0.36, h * 0.34);
    fill(g, '#20242a', w * 0.62, h * 0.5, w * 0.12, h * 0.15);
    person(g, w * 0.78, h * 0.92, h * 0.46, '#2c3038', r, true);
  },
  bank(g, w, h, r) {
    fill(g, '#e9f0f8', 0, 0, w, h);
    for (let i = 0; i < 5; i++) {
      const x = w * (0.04 + i * 0.19);
      fill(g, '#2f63a8', x, h * 0.14, w * 0.17, h * 0.86);
      fill(g, '#dfe7f0', x + 5, h * 0.3, w * 0.17 - 10, h * 0.52);
      fill(g, '#9fe0ff', x + w * 0.03, h * 0.36, w * 0.11, h * 0.14);
      fill(g, '#444c58', x + w * 0.03, h * 0.55, w * 0.11, h * 0.07);
      text(g, '365', x + w * 0.085, h * 0.22, h * 0.09, FONT.dohyeon, '#fff');
    }
    person(g, w * 0.33, h, h * 0.68, '#23262e', r);
  },
  bakery(g, w, h, r) {
    fill(g, '#f3dfb4', 0, 0, w, h);
    shelves(g, w * 0.05, h * 0.14, w * 0.9, h * 0.36, 3, ['#c98a3e', '#a8652a', '#e0b060', '#8a4a20', '#f0d9a0'], r, '#fff0cf');
    fill(g, '#fff6dc', w * 0.06, h * 0.58, w * 0.88, h * 0.24);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = r.pick(['#c07a30', '#a55f24', '#d99b4a', '#8d4a1c']);
      g.beginPath();
      g.ellipse(w * r.range(0.08, 0.92), h * r.pick([0.67, 0.79]), 13, 8, r() * 3, 0, 7);
      g.fill();
    }
    fill(g, '#8a5a34', w * 0.05, h * 0.82, w * 0.9, h * 0.18);
    person(g, w * 0.55, h * 0.84, h * 0.52, '#fff', r);
  },
  boutique(g, w, h, r) {
    fill(g, '#d9cfc4', 0, 0, w, h);
    for (let i = 0; i < 16; i++) fill(g, r.pick(['#3a3a40', '#8c6a58', '#c8b8a4', '#6d2f33', '#2f4238', '#efe6da']), w * (0.55 + i * 0.026), h * 0.3, w * 0.022, h * 0.45);
    fill(g, '#444', w * 0.54, h * 0.29, w * 0.43, 3);
    person(g, w * 0.14, h * 0.98, h * 0.74, '#6b2a30', r);
    person(g, w * 0.3, h * 0.98, h * 0.74, '#d8ccba', r);
    tree(g, w * 0.44, h, h * 0.62, r);
    for (let i = 0; i < 5; i++) glow(g, w * (0.1 + i * 0.2), h * 0.05, h * 0.6, 'rgba(255,226,180,A)', 0.55);
  },
  bar(g, w, h, r) {
    fill(g, '#1c0f1c', 0, 0, w, h);
    shelves(g, w * 0.18, h * 0.18, w * 0.64, h * 0.42, 3, ['#7a3a18', '#c88a3a', '#d9e2e6', '#2a5a48', '#6b1a24', '#3a4a7a'], r, '#6a2a52');
    glow(g, w * 0.5, h * 0.35, h * 0.9, 'rgba(255,70,130,A)', 0.55);
    glow(g, w * 0.08, h * 0.3, h * 0.6, 'rgba(110,90,255,A)', 0.55);
    fill(g, '#2b1712', 0, h * 0.72, w, h * 0.28);
    for (let i = 0; i < 4; i++) person(g, w * (0.2 + i * 0.2) + r() * 10, h, h * 0.52, '#0c080b', r, true);
  },
};

function tree(g, x, y, h, r) {
  g.fillStyle = '#17351f';
  for (let i = 0; i < 5; i++) {
    const ty = y - h * (0.12 + i * 0.17);
    const tw = h * (0.32 - i * 0.055);
    g.beginPath();
    g.moveTo(x - tw, ty);
    g.lineTo(x, ty - h * 0.3);
    g.lineTo(x + tw, ty);
    g.fill();
  }
  for (let i = 0; i < 60; i++) {
    const k = r();
    const w = h * 0.31 * (1 - k);
    const px = x + r.range(-w, w);
    const py = y - h * (0.14 + k * 0.8);
    glow(g, px, py, h * 0.035, r.pick(['rgba(255,214,130,A)', 'rgba(255,90,70,A)', 'rgba(255,240,210,A)', 'rgba(255,200,90,A)']), 1);
  }
  glow(g, x, y - h * 0.99, h * 0.12, 'rgba(255,235,160,A)', 1);
}

/** [글자, 배경, 글자색, 글꼴, 가게 내부, 모양: box 라이트박스 / letter 글자만 빛남] */
export const SHOPS = [
  ['24시 편의점', '#1f7f4c', '#ffffff', 'dohyeon', 'mart', 'box'],
  ['커피 볶는 집', '#2a1a10', '#ffd9a0', 'jua', 'cafe', 'letter'],
  ['남산 호프 · 치킨', '#a8201a', '#ffe9b0', 'black', 'pub', 'box'],
  ['엄마손 김밥', '#f4ecd4', '#c2281e', 'jua', 'diner', 'box'],
  ['온누리 약국', '#f7fbf7', '#16834a', 'dohyeon', 'pharmacy', 'box'],
  ['백조 세탁소', '#1e4f9a', '#ffffff', 'dohyeon', 'laundry', 'box'],
  ['언덕 부동산', '#f2c230', '#1c2b5a', 'black', 'realty', 'box'],
  ['365 자동화코너', '#1d4c93', '#eaf4ff', 'dohyeon', 'bank', 'box'],
  ['옛날 꽈배기', '#f8e2a8', '#8a3a12', 'jua', 'bakery', 'box'],
  ['소품샵 모퉁이', '#e9e2d6', '#4a3a30', 'dohyeon', 'boutique', 'letter'],
  ['BAR 밤비', '#140a14', '#ff5a8c', 'dohyeon', 'bar', 'letter'],
  ['수제 맥주', '#1a1a1a', '#ffc24a', 'black', 'pub', 'letter'],
  ['골목 케밥', '#c8371f', '#fff2c8', 'black', 'diner', 'box'],
  ['동네 슈퍼', '#2d6fb0', '#fff36a', 'black', 'mart', 'box'],
  ['헤어살롱 봄', '#f3eef0', '#b0406a', 'jua', 'boutique', 'letter'],
  ['장수 족발 보쌈', '#e8a51e', '#7a1410', 'black', 'diner', 'box'],
  ['타코와 맥주', '#0f3f3a', '#ffe08a', 'jua', 'pub', 'letter'],
  ['철물 · 전기', '#dfe3e6', '#1a3f8a', 'black', 'realty', 'box'],
  ['할머니 국수', '#efe5cc', '#2a1c12', 'jua', 'diner', 'letter'],
  ['빈티지 옷방', '#241c18', '#f2d8b0', 'dohyeon', 'boutique', 'letter'],
];
export const BLADES = [
  ['노래방', '#d8203a', '#fff6c0'], ['호프', '#e8a01e', '#5a1410'], ['당구장', '#16703f', '#ffffff'], ['한의원', '#f4f0e2', '#14663a'],
  ['치과', '#eaf4fb', '#1a62b0'], ['태권도', '#1c3f9a', '#ffffff'], ['포차', '#c8281c', '#fff0b0'], ['공방', '#efe6d6', '#4a2f1d'], ['여관', '#7a1a4a', '#ffd8ec'], ['약', '#18924e', '#ffffff'],
];

function windowCell(g, w, h, m, r, type) {
  fill(g, '#0b0e13', 0, 0, w, h);
  maskFill(m, 0, 235, 0, 0, 0, w, h);
  const lit = { warm: '#ffc987', white: '#e9f0ee', dim: '#9a6a3c', tv: '#5a7fc0', curtain: '#e8a765', green: '#cfd8b8' }[type];
  if (lit) {
    maskFill(m, 255, 170, 0, 0, 0, w, h);
    fill(g, lit, 0, 0, w, h);
    const q = g.createLinearGradient(0, 0, 0, h);
    q.addColorStop(0, 'rgba(255,255,240,.28)');
    q.addColorStop(0.35, 'rgba(0,0,0,0)');
    q.addColorStop(1, 'rgba(20,8,0,.5)');
    fill(g, q, 0, 0, w, h);
    if (type === 'curtain') for (let x = 0; x < w; x += 9) fill(g, `rgba(80,30,0,${0.1 + 0.18 * Math.abs(Math.sin(x * 0.7))})`, x, 0, 6, h);
    if (type === 'white') {
      fill(g, 'rgba(60,60,60,.5)', w * 0.08, h * 0.5, w * 0.24, h * 0.5);
      person(g, w * 0.7, h, h * 0.62, 'rgba(30,34,40,.9)', r);
    }
    if (type === 'warm') {
      fill(g, 'rgba(90,50,20,.5)', w * 0.1, h * 0.28, w * 0.28, h * 0.2);
      fill(g, 'rgba(60,30,10,.55)', w * 0.62, h * 0.42, w * 0.3, h * 0.58);
    }
    if (type === 'dim') fill(g, 'rgba(10,6,4,.55)', 0, 0, w * 0.55, h);
    if (type === 'green') for (let y = 0; y < h; y += 10) fill(g, 'rgba(40,50,30,.35)', 0, y, w, 3);
  }
  const f = '#8b8f92';
  for (const [x, y, ww, hh] of [[0, 0, w, 9], [0, h - 9, w, 9], [0, 0, 9, h], [w - 9, 0, 9, h], [w / 2 - 5, 0, 10, h]]) {
    fill(g, f, x, y, ww, hh);
    fill(g, 'rgba(0,0,0,.35)', x, y + hh - 2, ww, 2);
    maskFill(m, 0, 110, 60, x, y, ww, hh);
  }
}

export function buildAtlas(size) {
  const A = new Atlas(size);
  const r = rng(77);
  A.cell('white', 24, 24, (g, w, h) => fill(g, '#fff', -6, -6, w + 12, h + 12));

  // 벽
  const wall = (name, base, paint, gloss = 90) =>
    A.cell(name, 720, 720, (g, w, h, m) => {
      fill(g, base, -6, -6, w + 12, h + 12);
      maskFill(m, 0, gloss, 200, -6, -6, w + 12, h + 12);
      paint(g, w, h, m);
      for (let i = 0; i < 26; i++) {
        const x = r() * w;
        const q = g.createLinearGradient(0, 0, 0, h);
        q.addColorStop(0, 'rgba(0,0,0,.28)');
        q.addColorStop(r.range(0.3, 1), 'rgba(0,0,0,0)');
        fill(g, q, x, 0, r.range(3, 20), h);
      }
    }, 0);
  wall('brick', '#54433c', (g, w, h, m) => {
    const bw = 36, bh = 12;
    for (let y = 0; y < h / bh; y++) for (let x = -1; x < w / bw; x++) {
      fill(g, r.pick(['#7c4434', '#86493a', '#6e3a2d', '#91523f', '#74402f', '#5f3227']), x * bw + (y % 2) * bw / 2, y * bh, bw - 2.5, bh - 2.5);
    }
    maskFill(m, 0, 105, 200, 0, 0, w, h);
  });
  wall('tile', '#b9b1a2', (g, w, h) => {
    for (let y = 0; y < 60; y++) for (let x = 0; x < 30; x++) fill(g, r.pick(['#c6beae', '#bfb6a5', '#cdc6b8', '#b4ab9a']), x * 24, y * 12, 22.5, 10.5);
  }, 150);
  wall('stucco', '#a39b8e', (g, w, h) => noise(g, w, h, r, 9000, 0.16, ['#fff', '#000', '#6b6256'], 1, 5));
  wall('panel', '#33373c', (g, w, h) => {
    for (let i = 0; i <= 6; i++) { fill(g, '#1c1f22', i * w / 6 - 2, 0, 4, h); fill(g, '#1c1f22', 0, i * h / 6 - 2, w, 4); }
    noise(g, w, h, r, 1500, 0.1, ['#fff', '#000'], 1, 6);
  }, 170);

  for (const k of Object.keys(INT)) A.cell('in_' + k, 640, 400, (g, w, h) => {
    INT[k](g, w, h, rng(k.length * 97 + k.charCodeAt(0)));
    const q = g.createLinearGradient(0, 0, 0, h);
    q.addColorStop(0, 'rgba(255,255,255,.12)');
    q.addColorStop(0.5, 'rgba(0,0,0,0)');
    q.addColorStop(1, 'rgba(0,0,0,.42)');
    fill(g, q, 0, 0, w, h);
  });

  SHOPS.forEach(([t, bg, fg, font, , style], i) => A.cell('sign' + i, 600, 112, (g, w, h, m) => {
    fill(g, bg, -6, -6, w + 12, h + 12);
    if (style === 'box') {
      const q = g.createLinearGradient(0, 0, 0, h);
      q.addColorStop(0, 'rgba(0,0,0,.25)');
      q.addColorStop(0.25, 'rgba(255,255,255,.12)');
      q.addColorStop(0.75, 'rgba(255,255,255,.12)');
      q.addColorStop(1, 'rgba(0,0,0,.3)');
      fill(g, q, -6, -6, w + 12, h + 12);
      maskFill(m, 235, 120, 0, -6, -6, w + 12, h + 12);
    } else maskFill(m, 3, 100, 0, -6, -6, w + 12, h + 12);
    for (const [c, isMask] of [[g, 0], [m, 1]]) {
      if (!isMask && style === 'letter') { c.shadowColor = fg; c.shadowBlur = 18; }
      if (isMask && style === 'letter') { c.shadowColor = 'rgb(120,100,0)'; c.shadowBlur = 16; }
      text(c, t, w / 2, h * 0.53, h * 0.68, FONT[font], isMask ? 'rgb(255,120,0)' : fg, w * 0.9);
      c.shadowBlur = 0;
    }
  }));
  BLADES.forEach(([t, bg, fg], i) => A.cell('blade' + i, 104, 300, (g, w, h, m) => {
    fill(g, bg, -6, -6, w + 12, h + 12);
    maskFill(m, 225, 120, 0, -6, -6, w + 12, h + 12);
    const n = [...t];
    n.forEach((ch, k) => text(g, ch, w / 2, h * ((k + 0.5) / n.length) + 3, Math.min(82, h / n.length * 0.86), FONT.black, fg, w * 0.86));
  }));
  for (const t of ['dark', 'warm', 'white', 'dim', 'tv', 'curtain', 'green']) A.cell('win_' + t, 220, 220, (g, w, h, m) => windowCell(g, w, h, m, r, t));

  // 정류장 표지, 노선 번호
  const plate = (name, w, h, bg, lines, e = 200) => A.cell(name, w, h, (g, ww, hh, m) => {
    fill(g, bg, -6, -6, ww + 12, hh + 12);
    maskFill(m, e, 130, 0, -6, -6, ww + 12, hh + 12);
    for (const [t, x, y, s, f, c] of lines) text(g, t, ww * x, hh * y, hh * s, FONT[f], c, ww * 0.92);
  });
  ['디지텍고등학교앞', '성도약국', '대성교회', '남산 아래길'].forEach((t, i) => plate('stopA' + i, 150, 200, '#f4f6f4', [['BUS', 0.5, 0.14, 0.13, 'dohyeon', '#2d8a4e'], [t, 0.5, 0.4, 0.12, 'dohyeon', '#1c2430'], ['용산03', 0.5, 0.66, 0.15, 'dohyeon', '#3a9a3a'], ['하얏트호텔 방면', 0.5, 0.86, 0.075, 'sans', '#555']], 60));
  plate('stopB0', 420, 60, '#20262c', [['국군재정관리단', 0.5, 0.54, 0.62, 'dohyeon', '#ffffff']], 200);
  plate('stopB1', 420, 60, '#20262c', [['녹사평역', 0.5, 0.54, 0.62, 'dohyeon', '#ffffff']], 200);
  plate('subway', 420, 90, '#b5701e', [['6  녹사평역  Noksapyeong', 0.5, 0.54, 0.44, 'dohyeon', '#ffffff']], 220);
  ['143', '401', '406', '421', '740', '110B'].forEach((n) => plate('num' + n, 150, 64, '#0a0a0a', [[n, 0.5, 0.55, 0.86, 'dohyeon', '#ffb84a']], 255));
  plate('num03', 220, 64, '#0a0a0a', [['용산03 하얏트', 0.5, 0.55, 0.56, 'dohyeon', '#ffb84a']], 255);
  plate('taxi', 90, 36, '#fff6d8', [['TAXI', 0.5, 0.56, 0.8, 'dohyeon', '#1a1a1a']], 255);
  plate('empty', 96, 48, '#160303', [['빈차', 0.5, 0.55, 0.8, 'dohyeon', '#ff4a30']], 255);
  A.cell('ad0', 260, 400, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#f6d8c8'); q.addColorStop(1, '#c8607a'); fill(g, q, -6, -6, w + 12, h + 12); text(g, '따뜻한', w / 2, h * 0.3, 60, FONT.jua, '#fff'); text(g, '연말 보내세요', w / 2, h * 0.46, 36, FONT.jua, '#fff'); tree(g, w / 2, h * 0.96, h * 0.4, r); });
  A.cell('ad1', 260, 400, (g, w, h) => { fill(g, '#0f2344', -6, -6, w + 12, h + 12); for (let i = 0; i < 70; i++) glow(g, r() * w, r() * h, r.range(2, 6), 'rgba(255,255,255,A)', 0.8); text(g, 'Merry', w / 2, h * 0.38, 70, FONT.jua, '#ffe6a8'); text(g, 'Christmas', w / 2, h * 0.55, 50, FONT.jua, '#ffe6a8'); });
  A.cell('xtree', 220, 400, (g, w, h) => { g.clearRect(-6, -6, w + 12, h + 12); tree(g, w / 2, h * 0.98, h * 0.93, r); }, 6);
  A.cell('paper', 200, 280, (g, w, h) => { fill(g, '#f2efe6', -6, -6, w + 12, h + 12); for (let i = 0; i < 9; i++) { text(g, r.pick(['전세', '월세', '매매', '급매', '투룸', '상가']), 46, 22 + i * 30, 24, FONT.dohyeon, r.pick(['#c2281e', '#1c3f8a', '#222'])); fill(g, '#777', 84, 18 + i * 30, r.range(50, 100), 7); } });
  A.cell('paving', 256, 256, (g, w, h, m) => {
    fill(g, '#4c4a48', -6, -6, w + 12, h + 12);
    for (let y = 0; y < 16; y++) for (let x = -1; x < 8; x++) fill(g, r.pick(['#67625d', '#5d5955', '#6f6963', '#585450', '#6b5a50']), x * 32 + (y % 2) * 16, y * 16, 30.5, 14.5);
    maskFill(m, 0, 190, 200, -6, -6, w + 12, h + 12);
  });
  A.cell('wheel', 180, 180, (g, w, h, m) => {
    maskFill(m, 0, 60, 0, -6, -6, w + 12, h + 12);
    fill(g, '#0b0b0c', -6, -6, w + 12, h + 12);
    g.translate(w / 2, h / 2);
    g.fillStyle = '#15161a'; g.beginPath(); g.arc(0, 0, 88, 0, 7); g.fill();
    g.fillStyle = '#5c6168'; g.beginPath(); g.arc(0, 0, 62, 0, 7); g.fill();
    g.fillStyle = '#121317'; g.beginPath(); g.arc(0, 0, 56, 0, 7); g.fill();
    g.fillStyle = '#9aa0a8';
    for (let i = 0; i < 5; i++) { g.rotate(Math.PI * 0.4); g.beginPath(); g.moveTo(-7, 0); g.lineTo(-13, -58); g.lineTo(-3, -58); g.lineTo(0, -14); g.lineTo(3, -58); g.lineTo(13, -58); g.lineTo(7, 0); g.fill(); }
    g.beginPath(); g.arc(0, 0, 11, 0, 7); g.fill();
  });
  return A;
}

/** 멀리 보이는 언덕의 집들: 창 불빛과 붉은 십자가 */
export function hillTexture() {
  const c = canvas(2048, 512);
  const g = c.getContext('2d');
  const r = rng(5);
  g.clearRect(0, 0, 2048, 512);
  for (let layer = 0; layer < 3; layer++) {
    for (let i = 0; i < 120; i++) {
      const w = r.range(26, 78);
      const x = r() * 2048;
      const ridge = 210 + 70 * Math.sin((x / 2048) * 6.283 * 2 + 1) + 40 * Math.sin((x / 2048) * 6.283 * 5);
      const top = ridge + layer * 78 + r.range(-26, 26);
      const s = 15 + layer * 5;
      for (const ox of [0, -2048]) {
        fill(g, `rgb(${s + 3},${s + 2},${s + 6})`, x + ox, top, w, 512 - top);
        fill(g, `rgba(255,255,255,.03)`, x + ox, top, w, 2);
      }
      for (let wy = top + 7; wy < 505; wy += 13) for (let wx = 5; wx < w - 8; wx += 11) {
        if (!r.chance(0.24)) continue;
        const col = r.pick(['255,196,120', '255,214,160', '230,238,240', '255,170,90', '200,220,255']);
        const a = r.range(0.25, 1);
        for (const ox of [0, -2048]) fill(g, `rgba(${col},${a})`, x + wx + ox, wy, 5, 6);
      }
    }
  }
  for (const x of [330, 1010, 1620]) {
    glow(g, x, 176, 34, 'rgba(255,30,30,A)', 0.7);
    fill(g, '#ff4a3a', x - 2, 158, 4, 34);
    fill(g, '#ff4a3a', x - 10, 168, 20, 4);
    fill(g, '#14131a', x - 5, 192, 10, 60);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** 부드러운 원형 빛 */
export function glowTexture() {
  const c = canvas(128, 128);
  const g = c.getContext('2d');
  const im = g.createImageData(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const d = Math.hypot(x - 63.5, y - 63.5) / 63.5;
    const v = clamp(0.62 * Math.exp(-d * d * 60) + 0.3 * Math.exp(-d * d * 12) + 0.12 * Math.exp(-d * 4.2)) * clamp((1 - d) * 3);
    const i = (y * 128 + x) * 4;
    im.data[i] = im.data[i + 1] = im.data[i + 2] = v * 255;
    im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

// 도형을 한 버퍼에 모으는 도구. 모든 창밖 물체는 같은 속성을 쓴다.
//  aCol: 색, aMat: (발광 세기, 광택, 종류)
import * as THREE from 'three';

/** 종류: 셰이더에서 특별히 다루는 것 */
export const KIND = { plain: 0, tail: 1, head: 2, wheel: 3, legL: 4, legR: 5, vinyl: 6, twinkle: 7, cutout: 8, rider: 9, inside: 10, umbrella: 11, body: 12, swing: 13, swingSkin: 14, carIn: 15, skin: 16, hair: 17, pane: 18, screen: 19 };

export class Geo {
  constructor(atlas) {
    this.at = atlas;
    this.p = [];
    this.n = [];
    this.t = [];
    this.c = [];
    this.m = [];
    this.i = [];
    this.lights = []; // 가게 불빛 {x, w, y, z, color}
  }
  uv(name) {
    const c = this.at.cells[name || 'white'];
    if (!c) throw new Error('no cell ' + name);
    return c;
  }
  vert(p, n, u, v, col, mat) {
    this.p.push(p[0], p[1], p[2]);
    this.n.push(n[0], n[1], n[2]);
    this.t.push(u, v);
    this.c.push(col[0], col[1], col[2]);
    this.m.push(mat[0], mat[1], mat[2]);
    return this.p.length / 3 - 1;
  }
  /** a 왼쪽아래, b 오른쪽아래, c 오른쪽위, d 왼쪽위 (앞면은 반시계) */
  quad(a, b, c, d, o = {}) {
    const col = o.col || [1, 1, 1];
    const mat = [o.emi || 0, o.gloss ?? 0.3, o.kind || 0];
    const q = this.uv(o.cell);
    const [fu0, fv0, fu1, fv1] = o.sub || [0, 0, 1, 1];
    const U = (f) => q.u0 + (q.u1 - q.u0) * f;
    const V = (f) => q.v0 + (q.v1 - q.v0) * f;
    let n = o.n;
    if (!n) {
      const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
      n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const l = Math.hypot(...n) || 1;
      n = n.map((v) => v / l);
    }
    const i0 = this.vert(a, n, U(fu0), V(fv0), col, mat);
    this.vert(b, n, U(fu1), V(fv0), col, mat);
    this.vert(c, n, U(fu1), V(fv1), col, mat);
    this.vert(d, n, U(fu0), V(fv1), col, mat);
    this.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
  }
  /** 카메라(+z)를 보는 판 */
  front(x0, y0, w, h, z, o) {
    this.quad([x0, y0, z], [x0 + w, y0, z], [x0 + w, y0 + h, z], [x0, y0 + h, z], o);
  }
  /** 5m 그림을 벽 크기에 맞춰 이어 붙인다 */
  wall(x0, y0, w, h, z, cell, o = {}, M = 5) {
    for (let y = 0; y < h - 1e-4; y += M) for (let x = 0; x < w - 1e-4; x += M) {
      const ww = Math.min(M, w - x);
      const hh = Math.min(M, h - y);
      this.front(x0 + x, y0 + y, ww, hh, z, { ...o, cell, sub: [0, 0, ww / M, hh / M] });
    }
  }
  box(cx, cy, cz, sx, sy, sz, o = {}) {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    const f = o.faces || 'fblrt';
    const s = o.side || o;
    if (f.includes('f')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], o);
    if (f.includes('k')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], s);
    if (f.includes('l')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], s);
    if (f.includes('r')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], s);
    if (f.includes('t')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], s);
    if (f.includes('b')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], s);
  }
  /** 점들을 잇는 관. pts:[[x,y,z]], rad: 수 또는 [ [ra, rb] ] 단면 두 축 */
  tube(pts, rad, seg = 8, o = {}) {
    const col = o.col || [1, 1, 1];
    const mat = [o.emi || 0, o.gloss ?? 0.3, o.kind || 0];
    const q = this.uv('white');
    const u = (q.u0 + q.u1) / 2;
    const v = (q.v0 + q.v1) / 2;
    const P = pts.map((p) => new THREE.Vector3(...p));
    const ref = new THREE.Vector3(...(o.ref || [0, 0, 1]));
    const base = this.p.length / 3;
    const T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3();
    P.forEach((p, k) => {
      T.copy(P[Math.min(k + 1, P.length - 1)]).sub(P[Math.max(k - 1, 0)]).normalize();
      A.crossVectors(T, ref);
      if (A.lengthSq() < 1e-6) A.crossVectors(T, new THREE.Vector3(1, 0, 0));
      A.normalize();
      B.crossVectors(A, T).normalize();
      const rr = Array.isArray(rad) ? rad[k] : rad;
      const [ra, rb] = Array.isArray(rr) ? rr : [rr, rr];
      for (let j = 0; j <= seg; j++) {
        const t = (j / seg) * Math.PI * 2;
        const ca = Math.cos(t), sb = Math.sin(t);
        const nx = A.x * ca * rb + B.x * sb * ra, ny = A.y * ca * rb + B.y * sb * ra, nz = A.z * ca * rb + B.z * sb * ra;
        const l = Math.hypot(nx, ny, nz) || 1;
        this.vert([p.x + A.x * ca * ra + B.x * sb * rb, p.y + A.y * ca * ra + B.y * sb * rb, p.z + A.z * ca * ra + B.z * sb * rb], [nx / l, ny / l, nz / l], u, v, col, mat);
      }
    });
    const W = seg + 1;
    for (let k = 0; k < P.length - 1; k++) for (let j = 0; j < seg; j++) {
      const a = base + k * W + j;
      this.i.push(a, a + W, a + 1, a + 1, a + W, a + W + 1);
    }
    if (o.caps !== false) for (const k of [0, P.length - 1]) {
      const c = this.vert([P[k].x, P[k].y, P[k].z], k ? [T.x, T.y, T.z] : [-T.x, -T.y, -T.z], u, v, col, mat);
      for (let j = 0; j < seg; j++) {
        const a = base + k * W + j;
        if (k) this.i.push(c, a, a + 1); else this.i.push(c, a + 1, a);
      }
    }
  }
  ball(cx, cy, cz, rx, ry, rz, o = {}, seg = 12) {
    const col = o.col || [1, 1, 1];
    const mat = [o.emi || 0, o.gloss ?? 0.3, o.kind || 0];
    const q = this.uv('white');
    const u = (q.u0 + q.u1) / 2, v = (q.v0 + q.v1) / 2;
    const base = this.p.length / 3;
    const R = Math.max(5, seg >> 1);
    const lo = o.from ?? 0, hi = o.to ?? 1; // 위(0)에서 아래(1)
    for (let i = 0; i <= R; i++) {
      const th = Math.PI * (lo + (hi - lo) * (i / R));
      for (let j = 0; j <= seg; j++) {
        const ph = (j / seg) * Math.PI * 2;
        const n = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
        const l = Math.hypot(n[0] / rx, n[1] / ry, n[2] / rz);
        this.vert([cx + n[0] * rx, cy + n[1] * ry, cz + n[2] * rz], [n[0] / rx / l, n[1] / ry / l, n[2] / rz / l], u, v, col, mat);
      }
    }
    for (let i = 0; i < R; i++) for (let j = 0; j < seg; j++) {
      const a = base + i * (seg + 1) + j;
      this.i.push(a, a + 1, a + seg + 1, a + 1, a + seg + 2, a + seg + 1);
    }
  }
  build() {
    const n = this.p.length / 3;
    const nr = new Int8Array(n * 4), uv = new Uint16Array(n * 2), col = new Float32Array(n * 4), mat = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) {
        nr[i * 4 + k] = Math.round(Math.max(-1, Math.min(1, this.n[i * 3 + k])) * 127);
        col[i * 4 + k] = this.c[i * 3 + k];
        mat[i * 4 + k] = this.m[i * 3 + k];
      }
      uv[i * 2] = Math.round(this.t[i * 2] * 65535);
      uv[i * 2 + 1] = Math.round(this.t[i * 2 + 1] * 65535);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nr, 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
    g.setAttribute('aCol', new THREE.Float16BufferAttribute(col, 4));
    g.setAttribute('aMat', new THREE.Float16BufferAttribute(mat, 4));
    g.setIndex(this.i);
    g.computeBoundingBox();
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    g.userData.lights = this.lights;
    // 그래픽 카드로 올라간 뒤에는 원본이 필요 없다
    const drop = function () { this.array = new this.array.constructor(0); };
    for (const k of ['position', 'normal', 'uv', 'aCol', 'aMat']) g.attributes[k].onUpload(drop);
    g.index.onUpload(drop);
    return g;
  }
}

/** 같은 버퍼를 함께 쓰는 또 하나의 모형 (복사하지 않는다) */
export function share(geo) {
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv', 'aCol', 'aMat']) g.setAttribute(k, geo.attributes[k]);
  g.setIndex(geo.index);
  g.boundingBox = geo.boundingBox;
  g.boundingSphere = geo.boundingSphere;
  return g;
}

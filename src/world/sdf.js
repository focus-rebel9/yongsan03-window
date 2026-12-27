// 거리 함수로 빚은 덩어리를 매끄러운 그물로 바꾼다. 몸, 옷, 얼굴이 이음매 없이 이어진다.
export const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
export const smax = (a, b, k) => -smin(-a, -b, k);
// Math.hypot은 안전하지만 열 배쯤 느려서 직접 계산한다
export const len2 = (a, b) => Math.sqrt(a * a + b * b);
export const len3 = (a, b, c) => Math.sqrt(a * a + b * b + c * c);
export const ball = (x, y, z, cx, cy, cz, r) => len3(x - cx, y - cy, z - cz) - r;
export const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => {
  const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz;
  const k0 = Math.sqrt(a * a + b * b + c * c);
  const p = a / rx, q = b / ry, s = c / rz;
  const k1 = Math.sqrt(p * p + q * q + s * s);
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};
/** 양 끝 굵기가 다른 막대 */
export const limb = (x, y, z, a, b, ra, rb) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const px = x - a[0], py = y - a[1], pz = z - a[2];
  let t = (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return len3(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t);
};
export const box = (x, y, z, cx, cy, cz, hx, hy, hz, r) => {
  const a = Math.abs(x - cx) - hx + r, b = Math.abs(y - cy) - hy + r, c = Math.abs(z - cz) - hz + r;
  return len3(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - r;
};
/** 값 잡음 (주름용) */
const H = (i, j) => { let n = (i * 374761393 + j * 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
export const noise2 = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y);
  let u = x - i, v = y - j;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  return (H(i, j) * (1 - u) + H(i + 1, j) * u) * (1 - v) + (H(i, j + 1) * (1 - u) + H(i + 1, j + 1) * u) * v;
};

/**
 * f: (x,y,z) => 거리, mat: (x,y,z,n) => 재질 번호
 * 반환: 꼭짓점마다 위치, 법선, 오목한 정도(ao)와 사각형마다 재질 번호
 */
export function surface(f, lo, hi, h, mat = () => 0) {
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1;
  const F = new Float32Array(nx * ny * nz);
  const at = (i, j, k) => i + nx * (j + ny * k);
  const B = 4, R = h * B * 0.87;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = f(lo[0] + (i + 1.5) * h, lo[1] + (j + 1.5) * h, lo[2] + (k + 1.5) * h);
    const far = Math.abs(c) > R * 2.7; // 깎아 낸 자리는 거리가 부풀려지므로 넉넉히
    for (let kk = k; kk < Math.min(k + B, nz); kk++) for (let jj = j; jj < Math.min(j + B, ny); jj++) for (let ii = i; ii < Math.min(i + B, nx); ii++)
      F[at(ii, jj, kk)] = far ? c : f(lo[0] + ii * h, lo[1] + jj * h, lo[2] + kk * h);
  }
  const idx = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [], nrm = [], ao = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0;
    for (let q = 0; q < 8; q++) { v[q] = F[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (v[q] < 0) m |= 1 << q; }
    if (m === 0 || m === 255) continue;
    let x = 0, y = 0, z = 0, c = 0;
    for (const [a, b] of E) {
      if ((v[a] < 0) === (v[b] < 0)) continue;
      const t = v[a] / (v[a] - v[b]);
      x += (a & 1) + ((b & 1) - (a & 1)) * t;
      y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
      z += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
      c++;
    }
    x /= c; y /= c; z /= c;
    // 칸 여덟 귀퉁이 값의 기울기가 곧 법선이다
    const X = 1 - x, Y = 1 - y, Z = 1 - z;
    let gx = ((v[1] - v[0]) * Y + (v[3] - v[2]) * y) * Z + ((v[5] - v[4]) * Y + (v[7] - v[6]) * y) * z;
    let gy = ((v[2] - v[0]) * X + (v[3] - v[1]) * x) * Z + ((v[6] - v[4]) * X + (v[7] - v[5]) * x) * z;
    let gz = ((v[4] - v[0]) * X + (v[5] - v[1]) * x) * Y + ((v[6] - v[2]) * X + (v[7] - v[3]) * x) * y;
    const l = len3(gx, gy, gz) || 1;
    gx /= l; gy /= l; gz /= l;
    x = lo[0] + (i + x) * h; y = lo[1] + (j + y) * h; z = lo[2] + (k + z) * h;
    const o = Math.max(0, 0.03 - f(x + gx * 0.03, y + gy * 0.03, z + gz * 0.03)) / 0.03 * 1.5 + Math.max(0, 0.1 - f(x + gx * 0.1, y + gy * 0.1, z + gz * 0.1)) / 0.1 * 1.2;
    idx[at(i, j, k)] = pos.length / 3;
    pos.push(x, y, z);
    nrm.push(gx, gy, gz);
    ao.push(Math.max(0.22, 1 - o * 0.42));
  }
  const quads = [], mats = [];
  const add = (a, b, c, d) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    quads.push(a, b, c, d);
    const X = (q) => (pos[a * 3 + q] + pos[b * 3 + q] + pos[c * 3 + q] + pos[d * 3 + q]) / 4;
    mats.push(mat(X(0), X(1), X(2), [nrm[a * 3], nrm[a * 3 + 1], nrm[a * 3 + 2]]));
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = F[at(i, j, k)] < 0;
    if (s !== F[at(i + 1, j, k)] < 0) add(idx[at(i, j - 1, k - 1)], idx[at(i, j, k - 1)], idx[at(i, j, k)], idx[at(i, j - 1, k)]);
    if (s !== F[at(i, j + 1, k)] < 0) add(idx[at(i - 1, j, k - 1)], idx[at(i, j, k - 1)], idx[at(i, j, k)], idx[at(i - 1, j, k)]);
    if (s !== F[at(i, j, k + 1)] < 0) add(idx[at(i - 1, j - 1, k)], idx[at(i, j - 1, k)], idx[at(i, j, k)], idx[at(i - 1, j, k)]);
  }
  return { pos, nrm, ao, quads, mats };
}

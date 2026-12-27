// 창밖 세계를 조립하고 그린다. 매 프레임 가까이 있는 것만 모아 한꺼번에 그린다.
import * as THREE from 'three';
import { clamp, damp, lerp, rng } from '../util.js';
import { LOOP, LEN_A, zoneAt } from '../ride.js';
import { Street, FACADE_A, FACADE_B, CURB_A, CURB_B } from './layout.js';
import { buildAtlas, hillTexture, glowTexture } from './atlas.js';
import { buildProtos, buildProps } from './buildings.js';
import { buildVehicles, paintVehicles } from './vehicles.js';
import { buildWalkers } from './people.js';
import { share } from './geo.js';
import { Traffic } from './traffic.js';
import { UBER_VERT, UBER_FRAG, GLASS_FRAG_OUT, ROAD_VERT, ROAD_FRAG, SKY_FRAG } from './shaders.js';

const WHITE = [1, 1, 1];
const NL = 6, NV = 10;

class Pool {
  constructor(geo, mat, max) {
    this.max = max;
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.t = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iA', this.a);
    geo.setAttribute('iTint', this.t);
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.n = 0;
  }
  begin() { this.n = 0; this.twin?.begin(); }
  push(x, y, z, ry, rz, sx, sy, sz, vel, spin, brake, seed, tint) {
    if (this.n >= this.max) return;
    this.twin?.push(x, y, z, ry, rz, sx, sy, sz, vel, spin, brake, seed, tint); // 같은 자리의 유리
    const i = this.n++;
    const m = this.mesh.instanceMatrix.array;
    const o = i * 16;
    const cy = Math.cos(ry), syy = Math.sin(ry), cz = Math.cos(rz), sz_ = Math.sin(rz);
    // Rz * Ry * S
    m[o] = cz * cy * sx; m[o + 1] = sz_ * cy * sx; m[o + 2] = -syy * sx; m[o + 3] = 0;
    m[o + 4] = -sz_ * sy; m[o + 5] = cz * sy; m[o + 6] = 0; m[o + 7] = 0;
    m[o + 8] = cz * syy * sz; m[o + 9] = sz_ * syy * sz; m[o + 10] = cy * sz; m[o + 11] = 0;
    m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
    const a = this.a.array, t = this.t.array, p = i * 4, q = i * 3;
    a[p] = vel; a[p + 1] = spin; a[p + 2] = brake; a[p + 3] = seed;
    t[q] = tint[0]; t[q + 1] = tint[1]; t[q + 2] = tint[2];
  }
  end() {
    this.twin?.end();
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (!this.n) return;
    for (const [b, k] of [[this.mesh.instanceMatrix, 16], [this.a, 4], [this.t, 3]]) { b.clearUpdateRanges(); b.addUpdateRange(0, this.n * k); b.needsUpdate = true; }
  }
}

/** 카메라를 보는 빛무리 */
class Glows {
  constructor(tex, U, max = 260) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.p = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    this.c = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    g.setAttribute('iP', this.p);
    g.setAttribute('iC', this.c);
    this.max = max;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { tG: { value: tex }, uClip: U.uClip },
      vertexShader: `attribute vec4 iP,iC; varying vec2 vU; varying vec3 vC; varying float vY;
        void main(){ vU=position.xy*.5+.5; vC=iC.rgb; vec4 m=viewMatrix*vec4(iP.xyz,1.); m.xy+=position.xy*iP.w*vec2(iC.a,1.); m.z+=.25; vY=iP.y; gl_Position=projectionMatrix*m; }`,
      fragmentShader: `uniform sampler2D tG; varying vec2 vU; varying vec3 vC; void main(){ gl_FragColor=vec4(vC*texture2D(tG,vU).r,0.); }`,
      ...ADD,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.n = 0;
  }
  begin() { this.n = 0; }
  push(x, y, z, size, r, g, b, k, wide = 1) {
    if (this.n >= this.max || k <= 0) return;
    this.p.array.set([x, y, z, size], this.n * 4);
    this.c.array.set([r * k, g * k, b * k, wide], this.n * 4);
    this.n++;
  }
  end() {
    this.mesh.geometry.instanceCount = this.n;
    this.p.needsUpdate = this.c.needsUpdate = true;
  }
}
const ADD = {
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
};

export class World {
  constructor(renderer, { atlasSize = 4096 } = {}) {
    this.scene = new THREE.Scene();
    this.scene.matrixWorldAutoUpdate = true;
    const A = buildAtlas(atlasSize);
    paintVehicles(A);
    this.atlas = A;
    const { tA, tM } = A.textures(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
    const w = A.cells.wheel;
    this.stripF = new Float32Array(256 * 4 * 4);
    this.stripH = new Uint16Array(256 * 4 * 4);
    this.strip = new THREE.DataTexture(this.stripH, 256, 4, THREE.RGBAFormat, THREE.HalfFloatType);
    this.strip.magFilter = this.strip.minFilter = THREE.LinearFilter;
    this.strip.wrapS = this.strip.wrapT = THREE.ClampToEdgeWrapping;

    const v4 = (n) => Array.from({ length: n }, () => new THREE.Vector4(0, 5, 999, 0));
    this.U = {
      tA: { value: tA }, tM: { value: tM }, tStrip: { value: this.strip },
      uFac: { value: new THREE.Vector2(FACADE_A, FACADE_A) }, uBx: { value: 999 },
      uLamp: { value: v4(NL) }, uLampCol: { value: new THREE.Color(1.0, 0.8, 0.56) },
      uVP: { value: v4(NV) }, uVC: { value: Array.from({ length: NV }, () => new THREE.Vector3()) },
      uSky: { value: new THREE.Color(0.017, 0.021, 0.036) }, uHaze: { value: new THREE.Color(0.030, 0.029, 0.038) },
      uRight: { value: new THREE.Color(0.16, 0.13, 0.1) }, uCam: { value: new THREE.Vector3() },
      uTime: { value: 0 }, uFog: { value: 0.011 }, uClip: { value: -5 }, uShut: { value: 1 / 90 },
      uWheel: { value: new THREE.Vector4((w.u0 + w.u1) / 2, (w.v0 + w.v1) / 2, 0, 0) },
      uS: { value: 0 }, uV: { value: 0 }, uZt: { value: new THREE.Vector2() }, uRes: { value: new THREE.Vector2(1, 1) }, tRefl: { value: null },
      tHill: { value: hillTexture() }, uS2: { value: 0 }, uHillY: { value: 0.0 }, uHillK: { value: 1 },
    };
    const U = this.U;
    this.mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: UBER_VERT, fragmentShader: UBER_FRAG, side: THREE.DoubleSide });

    // 유리: 반사는 더하고 뒤 풍경은 비치는 만큼만 남긴다. 알파(속도)는 건드리지 않는다
    this.glassMat = new THREE.ShaderMaterial({
      uniforms: U, vertexShader: UBER_VERT, fragmentShader: GLASS_FRAG_OUT, side: THREE.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    const { protosA, protosB } = buildProtos(A);
    const props = buildProps(A);
    this.V = buildVehicles(A);
    const low = buildVehicles(A, 1);
    const people = buildWalkers(A, 0.022), far = buildWalkers(A, 0.045);
    const pool = (geo, n, glass) => {
      const p = new Pool(geo, this.mat, n);
      this.scene.add(p.mesh);
      if (glass) { p.twin = new Pool(glass, this.glassMat, n); p.twin.mesh.renderOrder = 3; this.scene.add(p.twin.mesh); }
      return p;
    };
    this.pA = protosA.map((p) => { return { ...p, H: p.geo.boundingBox.max.y, pool: pool(p.geo, 5) }; });
    this.pB = protosB.map((p) => { return { ...p, H: p.geo.boundingBox.max.y, pool: pool(p.geo, 8) }; });
    this.street = new Street(this.pA, this.pB);
    this.props = {
      pole: pool(props.pole, 8), lampB: pool(props.lampB, 8), tree: pool(props.tree, 18), fence: pool(props.fence, 34),
      shelter: [pool(props.shelter0, 2), pool(props.shelter1, 2)], subway: pool(props.subway, 2), signal: pool(props.signal, 4),
      stopSign: props.stopSign.map((g) => pool(g, 2)), clutter: props.clutter.map((g) => pool(g, 10)), walk: pool(props.walk, 60),
    };
    for (const k of Object.keys(this.V)) {
      const v = this.V[k], n = k.startsWith('bus') ? 4 : 14;
      v.near = pool(v.geo, 4, v.glass);
      v.far = pool(low[k].geo, n, low[k].glass);
      v.mirror = pool(share(low[k].geo), 4);
    }
    // 가까우면 촘촘한 모형, 멀거나 바닥에 비치는 것은 성긴 모형
    this.people = people.map((p, i) => ({ near: pool(p.geo, 12, p.glass), far: pool(far[i].geo, 16, far[i].glass), mirror: pool(share(far[i].geo), 12) }));
    this.duo = [...this.people, ...Object.values(this.V)]; // 가까운 모형과 먼 모형을 함께 가진 것
    this.pools = [...this.pA, ...this.pB].map((x) => x.pool)
      .concat(Object.values(this.props).flat(), this.duo.flatMap((p) => [p.near, p.far, p.mirror]));
    // 앞에 있는 것부터 그리면 가려진 곳을 다시 칠하지 않는다
    const order = (list, n) => list.forEach((q) => { q.mesh.renderOrder = n; });
    order(Object.values(this.V).flatMap((v) => [v.near, v.far, v.mirror]), -9);
    order(this.people.flatMap((p) => [p.near, p.far, p.mirror]), -8);
    order(Object.values(this.props).flat(), -7);
    order([...this.pA, ...this.pB].map((x) => x.pool), -6);
    this.twins = this.pools.filter((q) => q.twin).map((q) => q.twin.mesh);
    this.traffic = new Traffic(this.V);

    // 도로
    const rg = new THREE.PlaneGeometry(190, 62, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, -31.6);
    this.road = new THREE.Mesh(rg, new THREE.ShaderMaterial({ uniforms: U, vertexShader: ROAD_VERT, fragmentShader: ROAD_FRAG }));
    this.road.frustumCulled = false;
    this.road.renderOrder = -5;
    this.scene.add(this.road);

    // 하늘과 먼 언덕
    this.sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { ...U, uInv: { value: new THREE.Matrix4() } },
      vertexShader: `uniform mat4 uInv; varying vec3 vP; void main(){ vec4 f=uInv*vec4(position.xy,1.,1.); vP=f.xyz/f.w; gl_Position=vec4(position.xy,.99999,1.); }`,
      fragmentShader: SKY_FRAG, depthWrite: false,
    }));
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -1; // 하늘은 남은 자리에만
    this.scene.add(this.sky);

    this.glows = new Glows(glowTexture(), U);
    this.scene.add(this.glows.mesh);
    this.shadow = this.makeShadow();
    this.scene.add(this.shadow.mesh);
    this.rain = this.makeRain();
    this.scene.add(this.rain);
    this.near = [];
    this.refCam = new THREE.PerspectiveCamera();
    this.refCam.matrixAutoUpdate = false;
    this.refCam.matrixWorldAutoUpdate = false;
    this.flip = new THREE.Matrix4().makeScale(1, -1, 1);
    this.lampList = [];
    this.eye = { yaw: 0, half: 0.75 };
  }

  makeShadow() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 1, 1, 0, 1, 1, 0, -1, -1, 0, -1], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const a = new THREE.InstancedBufferAttribute(new Float32Array(40 * 4), 4);
    g.setAttribute('iP', a);
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      vertexShader: `attribute vec4 iP; varying vec2 v; void main(){ v=position.xz; gl_Position=projectionMatrix*viewMatrix*vec4(iP.x+position.x*iP.z,.012,iP.y+position.z*iP.w,1.); }`,
      fragmentShader: `varying vec2 v; void main(){ vec2 a=abs(v); float k=smoothstep(1.,.62,a.x)*smoothstep(1.,.45,a.y); gl_FragColor=vec4(vec3(1.-.86*k),1.); }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    return { mesh, a };
  }

  makeRain() {
    const N = 7600;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const r = rng(8);
    const s = new Float32Array(N * 4);
    for (let i = 0; i < N * 4; i++) s[i] = r();
    g.setAttribute('iS', new THREE.InstancedBufferAttribute(s, 4));
    g.instanceCount = N;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...this.U, uTravel: { value: 0 }, uFall: { value: 0 } },
      vertexShader: `attribute vec4 iS; uniform float uTravel,uFall,uV; varying float vK; varying vec3 vP;
        void main(){
          float depth=mix(1.6,27.,iS.z*iS.z); float span=9.+depth*5.;
          float sp=mix(.85,1.15,iS.w);
          vec3 p; p.y=mod(iS.y*11.-uFall*sp,11.); p.x=(fract(iS.x-(uTravel+uFall*.09)/span)-.5)*span; p.z=-1.2-depth;
          vec3 vel=vec3(-uV-.8,-8.6*sp,0.);
          vec3 q=p-vel*position.y*.02;
          vec4 a=viewMatrix*vec4(q,1.);
          vec2 dir=normalize((viewMatrix*vec4(vel,0.)).xy); a.xy+=vec2(-dir.y,dir.x)*position.x*(.0022+depth*.00055);
          vP=q; vK=(1.-abs(position.y-.5)*1.2)/(1.+depth*.05);
          gl_Position=projectionMatrix*a; }`,
      fragmentShader: `uniform sampler2D tStrip; uniform vec4 uLamp[${NL}]; uniform vec3 uLampCol,uSky; varying float vK; varying vec3 vP;
        void main(){ vec3 c=uSky*2.+texture2D(tStrip,vec2(vP.x/128.+.5,.625)).rgb*.11*smoothstep(6.,1.,vP.y);
          for(int i=0;i<${NL};i++){ vec3 l=uLamp[i].xyz-vP; c+=uLampCol*uLamp[i].w*.5*step(0.,l.y)/(1.+dot(l,l)*.22); }
          gl_FragColor=vec4(c*vK*.34,0.); }`,
      ...ADD, side: THREE.DoubleSide, forceSinglePass: true,
    }));
    m.frustumCulled = false;
    m.renderOrder = 6;
    return m;
  }

  update(dt, ride) {
    const { U, near, props } = this;
    const s = ride.s, v = ride.v;
    U.uTime.value = (U.uTime.value + dt) % 3600;
    this.traffic.update(dt, ride);
    for (const p of this.pools) p.begin();
    this.glows.begin();
    this.lampList.length = 0;

    const z = zoneAt(s);
    const mid = z.id === 'A' ? LEN_A / 2 : LEN_A + (LOOP - LEN_A) / 2;
    const bnd = z.local < mid ? z.start : z.end; // 가까운 구간 경계
    const other = bnd === z.start ? (z.id === 'A' ? 'B' : 'A') : z.id;
    const right = other === 'A' ? 'B' : 'A';
    U.uBx.value = bnd - s;
    const fz = (id) => (id === 'A' ? FACADE_A : FACADE_B);
    U.uFac.value.set(fz(other), fz(right));
    U.uZt.value.set(other === 'B' ? 1 : 0, right === 'B' ? 1 : 0);
    U.uS.value = s % 4096;
    U.uV.value = v;
    U.uS2.value = (s * 0.00035) % 1;
    U.uHillK.value = 1;
    U.uHillY.value = z.id === 'A' ? 0.02 : 0.05;
    const kB = z.id === 'A' ? 0 : 1;
    U.uRight.value.setRGB(lerp(0.062, 0.045, kB), lerp(0.05, 0.04, kB), lerp(0.04, 0.036, kB)).multiplyScalar(0.8 + 0.35 * Math.sin(s * 0.19) + 0.2 * Math.sin(s * 0.47));

    this.stripF.fill(0);
    this.street.near(s, 64, 70, near);
    const small = { tree: 3.5, fence: 6.5, shelter: 4, subway: 5.5, signal: 5, stopSign: 1.5, clutter: 2 };
    const slope = (id) => (id === 'A' ? 0.052 : id === 'B' ? 0.01 : 0.02);
    for (const it of near) {
      const x = it.x - s;
      const rz = slope(it.zone);
      if (small[it.kind] && !this.sees(x, it.z, small[it.kind])) continue;
      if (it.kind === 'bldg') {
        const p = (it.zone === 'A' ? this.pA : this.pB)[it.proto];
        const k = 0.86 + it.tint * 0.28;
        if (Math.abs(x + it.w / 2) < 56 && this.sees(x + it.w / 2, it.z + 1, it.w / 2 + 1)) p.pool.push(x, 0.0, it.z, 0, rz * (it.zone === 'A' ? 0.62 : 1), 1, 1, 1, -v, 0, 0, it.seed, [k, k, k]);
        this.addStrip(x, it.w, p.geo.userData.lights, p.H);
      } else if (it.kind === 'pole') {
        props.pole.push(x, 0.1, it.z, 0, rz * 0.6, 1, 1, 1, -v, 0, 0, it.seed, WHITE);
        this.lampList.push([x, 5.75, it.z + 1.55, 0.62]);
      } else if (it.kind === 'lampB') {
        props.lampB.push(x, 0.1, it.z, 0, rz, 1, 1, 1, -v, 0, 0, it.seed, WHITE);
        this.lampList.push([x, 9.7, it.z + 2.2, 3.4], [x + 9, 9.4, 1.2, 3.0]);
      } else if (it.kind === 'tree') props.tree.push(x, 0.1, it.z, it.seed * 6, rz, 1, 0.9 + it.seed * 0.3, 1, -v, 0, 0, it.seed, WHITE);
      else if (it.kind === 'fence') props.fence.push(x, 0, it.z, 0, 0, 1, 1, 1, -v, 0, 0, 0, WHITE);
      else if (it.kind === 'shelter') props.shelter[it.name].push(x, 0.13, it.z, 0, 0, 1, 1, 1, -v, 0, 0, it.seed, WHITE);
      else if (it.kind === 'subway') props.subway.push(x, 0.13, it.z, 0, 0, 1, 1, 1, -v, 0, 0, it.seed, WHITE);
      else if (it.kind === 'signal') props.signal.push(x, 0.1, it.z, 0, 0, 1, 1, 1, -v, 0, 0, it.seed, WHITE);
      else if (it.kind === 'stopSign') props.stopSign[Math.floor(it.seed * 3.99)].push(x, 0.13, it.z, 0, rz, 1, 1, 1, -v, 0, 0, it.seed, WHITE);
      else if (it.kind === 'clutter') { const i = Math.floor(it.seed * 5.999); props.clutter[i].push(x, 0.13, it.z - (i === 0 ? 0 : 0.12), 0, rz, 1, 1, 1, -v, 0, 0, it.seed, WHITE); }
    }
    // 인도
    const x0 = Math.floor((s - 62) / 5) * 5;
    for (let wx = x0; wx < s + 66; wx += 5) {
      const q = zoneAt(wx + 2.5);
      const toEdge = Math.min(wx - q.start, q.end - wx - 5);
      if (toEdge < 12.5) continue;
      const a = q.id === 'A';
      props.walk.push(wx - s, 0, a ? CURB_A : CURB_B, 0, 0, 1, 1, a ? CURB_A - FACADE_A + 0.02 : CURB_B - FACADE_B + 0.02, -v, 0, 0, 0, WHITE);
    }
    this.flushStrip();
    this.placeTraffic(dt, ride);
    this.placeLamps();
    for (const p of this.pools) p.end();
    this.glows.end();
    const R = this.rain.material.uniforms;
    R.uTravel.value += v * dt;
    R.uFall.value = (R.uFall.value + dt * 8.6) % (11 * 200);
  }

  /** 지금 시선 안에 들어오는가. (x,z) 둘레 r(m) */
  sees(x, z, r) {
    const dz = Math.max(0.05, -z - 0.45), d = Math.hypot(x, dz);
    if (d < r + 1) return true;
    const a = Math.atan2(x, dz), m = Math.asin(Math.min(1, r / d)) + 0.09;
    return a > this.eye.yaw - this.eye.half - m && a < this.eye.yaw + this.eye.half + m;
  }

  addStrip(x, w, lights, H) {
    const F = this.stripF;
    const row = (r, i) => (r * 256 + i) * 4;
    const idx = (xx) => Math.round((xx / 128 + 0.5) * 256 - 0.5);
    for (let i = Math.max(0, idx(x)); i <= Math.min(255, idx(x + w)); i++) F[row(3, i)] = H / 12;
    for (const l of lights) {
      const cx = x + l.x;
      if (Math.abs(cx) > 76) continue;
      const c = l.col, g = l.sign;
      for (let i = Math.max(0, idx(cx - l.w / 2)); i <= Math.min(255, idx(cx + l.w / 2)); i++) { const o = row(0, i); for (let k = 0; k < 3; k++) F[o + k] += c[k] * 0.85; }
      for (const [r, sg] of [[1, 2.0], [2, 5.2]]) {
        const A = l.w / (sg * 2.5);
        for (let i = Math.max(0, idx(cx - sg * 3)); i <= Math.min(255, idx(cx + sg * 3)); i++) {
          const d = ((i + 0.5) / 256 - 0.5) * 128 - cx;
          const e = A * Math.exp((-d * d) / (2 * sg * sg));
          const o = row(r, i);
          for (let k = 0; k < 3; k++) F[o + k] += (c[k] * 0.27 + g[k] * 0.13) * e;
        }
      }
    }
  }
  flushStrip() {
    const F = this.stripF, H = this.stripH;
    for (let i = 0; i < F.length; i++) H[i] = THREE.DataUtils.toHalfFloat(Math.min(F[i], 60));
    this.strip.needsUpdate = true;
  }

  placeTraffic(dt, ride) {
    const { traffic: T, V, glows: G, U } = this;
    const s = ride.s, v = ride.v;
    const sh = this.shadow.a.array;
    let ns = 0;
    const cam = U.uCam.value;
    const lights = [];
    for (const c of T.list) {
      const spec = V[c.type];
      const x = c.s - s;
      const vel = c.v * c.dir - v;
      const brake = clamp(-c.a * 0.7 + (c.v < 0.3 ? 0.8 : 0));
      c.br = damp(c.br ?? 0, brake, 9, dt);
      const bob = Math.sin(c.s * 1.7 + c.seed * 9) * 0.006 * Math.min(1, c.v / 5);
      const close = c.z > -7.5 && Math.abs(x) < 10;
      if (this.sees(x, c.z, spec.L / 2 + 0.6)) for (const q of close ? [spec.near, spec.mirror] : [spec.far]) q.push(x, bob, c.z, c.dir > 0 ? 0 : Math.PI, 0, 1, 1, 1, vel, c.spin, c.br, c.seed, c.tint);
      if (ns < 40) sh.set([x, c.z, spec.L / 2 + 0.12, spec.W / 2 + 0.1], ns++ * 4);
      const fx = x + c.dir * (spec.L / 2 - 0.1);
      const bx = x - c.dir * (spec.L / 2 - 0.08);
      const hz = spec.hz;
      const dx = cam.x - fx, dz = cam.z - c.z, dist = Math.hypot(dx, dz, 1.2);
      const facing = clamp((dx * c.dir) / dist);
      const hk = 0.16 + 2.2 * Math.pow(facing, 3);
      const sides = hz ? [-1, 1] : [0];
      for (const q of sides) {
        G.push(fx, spec.hy, c.z + q * hz, 0.5 + 0.55 * facing + dist * 0.012, 1, 0.92, 0.8, hk);
        const bdx = cam.x - bx, bf = clamp((-bdx * c.dir) / Math.hypot(bdx, dz, 1));
        G.push(bx, spec.ty, c.z + q * hz, 0.36 + 0.2 * c.br + dist * 0.006, 1, 0.05, 0.02, (0.3 + 0.5 * bf) * (0.5 + c.br * 1.3));
      }
      // 바퀴가 일으키는 물보라
      if (c.v > 3) {
        const k = Math.min(1, c.v / 12) * 0.05;
        G.push(bx - c.dir * 0.5, 0.35, c.z, 0.9, 0.9, 0.75, 0.7, k, 1.7);
        G.push(bx - c.dir * 1.7, 0.5, c.z, 1.3, 0.9, 0.7, 0.66, k * 0.6, 1.8);
      }
      lights.push([Math.abs(x) + Math.abs(c.z) * 0.3, fx, spec.hy, c.z, c.dir, 1, 0.88, 0.7, 3.2]);
      lights.push([Math.abs(x) + Math.abs(c.z) * 0.3 + 2, bx, spec.ty, c.z, -c.dir, 1, 0.05, 0.02, 0.5 + c.br * 1.6]);
      if (spec.bus) { G.push(x, 1.9, c.z + (c.dir > 0 ? 1.3 : 1.3), 3.6, 0.9, 0.95, 0.85, 0.03, 1.8); }
    }
    this.shadow.mesh.geometry.instanceCount = ns;
    this.shadow.a.needsUpdate = true;
    lights.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < NV; i++) {
      const l = lights[i];
      if (l) { U.uVP.value[i].set(l[1], l[2], l[3], l[4]); U.uVC.value[i].set(l[5] * l[8], l[6] * l[8], l[7] * l[8]); }
      else U.uVC.value[i].set(0, 0, 0);
    }
    // 걷는 사람
    for (const w of T.walkers) {
      const q = zoneAt(s + w.rel);
      const a = q.id === 'A';
      const wz = a ? -5.15 - w.lane * 1.15 : CURB_B - 0.9 - w.lane * 2.6;
      w.z = w.z === undefined || Math.abs(w.rel) > 30 ? wz : damp(w.z, wz, 1.2, dt);
      
      if (Math.abs(w.rel) > 32 || !this.sees(w.rel, w.z, 1)) continue;
      const bob = Math.abs(Math.cos(w.ph)) * 0.03 * w.amp;
      const tall = 0.93 + 0.13 * ((w.seed * 7.7) % 1), fat = 0.94 + 0.12 * ((w.seed * 3.3) % 1);
      const close = a && Math.abs(w.rel) < 8;
      for (const q of close ? [this.people[w.type].near, this.people[w.type].mirror] : [this.people[w.type].far]) q.push(w.rel, 0.14 + bob, w.z, (w.dir > 0 ? 0 : Math.PI) + 0.12 * Math.sin(w.seed * 40), (a ? 0.052 : 0.01) - w.dir * 0.045, tall * fat, tall, tall * fat, w.dir * w.v * w.amp - v, w.ph, w.amp, w.seed, WHITE);
    }
  }

  placeLamps() {
    const L = this.lampList.sort((a, b) => Math.abs(a[0]) - Math.abs(b[0]));
    for (let i = 0; i < NL; i++) {
      const l = L[i];
      if (l) this.U.uLamp.value[i].set(l[0], l[1], l[2], l[3] * 1.5 * (1 - clamp((Math.abs(l[0]) - 40) / 20)));
      else this.U.uLamp.value[i].set(0, 5, 999, 0);
    }
    for (const l of L) {
      if (l[2] > 0) continue;
      this.glows.push(l[0], l[1], l[2], 1.6, 1, 0.8, 0.54, 1.5);
      this.glows.push(l[0], l[1] - 0.4, l[2], 4.2, 1, 0.8, 0.56, 0.1);
    }
  }

  setSize(w, h) {
    this.U.uRes.value.set(w, h);
    const mk = (ww, hh, samples) => new THREE.WebGLRenderTarget(ww, hh, { type: THREE.HalfFloatType, samples, depthBuffer: true, generateMipmaps: false });
    this.rtRefl?.dispose();
    this.rtMain?.dispose();
    this.rtRefl = mk(Math.max(2, w >> 1), Math.max(2, h >> 1), 0);
    this.rtMain = mk(w, h, 2);
    this.rtRefl.texture.name = 'refl';
    this.U.tRefl.value = this.rtRefl.texture;
  }

  render(renderer, cam) {
    const { U, refCam } = this;
    const inv = this.sky.material.uniforms.uInv.value;
    U.uCam.value.setFromMatrixPosition(cam.matrixWorld);
    const y = U.uCam.value.y;
    refCam.projectionMatrix.copy(cam.projectionMatrix);
    refCam.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    refCam.matrixWorld.multiplyMatrices(this.flip, cam.matrixWorld);
    refCam.matrixWorldInverse.multiplyMatrices(cam.matrixWorldInverse, this.flip);
    // 비치는 세상
    U.uClip.value = 0.002;
    U.uCam.value.y = -y;
    this.dirMatrix(refCam, inv);
    this.road.visible = this.rain.visible = this.shadow.mesh.visible = this.props.walk.mesh.visible = false;
    const tw = this.twins.map((m) => m.visible), nr = this.duo.map((p) => p.near.mesh.visible);
    this.twins.forEach((m) => { m.visible = false; });
    this.duo.forEach((p) => { p.near.mesh.visible = false; });
    renderer.setRenderTarget(this.rtRefl);
    renderer.clear();
    renderer.render(this.scene, refCam);
    // 실제 세상
    U.uClip.value = -5;
    U.uCam.value.y = y;
    this.dirMatrix(cam, inv);
    this.road.visible = this.rain.visible = this.shadow.mesh.visible = this.props.walk.mesh.visible = true;
    this.twins.forEach((m, i) => { m.visible = tw[i]; });
    this.duo.forEach((p, i) => { p.near.mesh.visible = nr[i]; p.mirror.mesh.visible = false; });
    renderer.setRenderTarget(this.rtMain);
    renderer.clear();
    renderer.render(this.scene, cam);
    return this.rtMain.texture;
  }
  /** 모든 모형을 크기 0으로 한 번 그려 그래픽 카드에 올려 둔다 */
  warm(renderer, cam) {
    const all = [...this.pools, ...this.pools.map((p) => p.twin).filter(Boolean)];
    const keep = all.map((p) => [p.mesh.visible, p.mesh.count, p.mesh.instanceMatrix.array.slice(0, 16)]);
    for (const p of all) { p.mesh.instanceMatrix.array.fill(0, 0, 16); p.mesh.instanceMatrix.needsUpdate = true; p.mesh.count = 1; p.mesh.visible = true; }
    renderer.setRenderTarget(this.rtMain); // 도로가 반사 그림을 읽으므로 거기에는 그리지 않는다
    renderer.render(this.scene, cam);
    all.forEach((p, i) => { [p.mesh.visible, p.mesh.count] = keep[i]; p.mesh.instanceMatrix.array.set(keep[i][2]); p.mesh.instanceMatrix.needsUpdate = true; });
  }
  dirMatrix(cam, out) {
    // 위치를 뺀 시선 방향
    const m = cam.matrixWorld.clone();
    m.setPosition(0, 0, 0);
    out.multiplyMatrices(m, cam.projectionMatrixInverse);
  }
}

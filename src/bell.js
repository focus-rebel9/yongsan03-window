// 하차벨. 서울 시내버스에 흔한 달걀꼴 벨을 사진에서 치수를 재어 옮겼다.
//   위 3분의 2  붉고 투명한 덮개. 속에 STOP 판이 떠 있고, 누가 누르면 판에 불이 켜진다
//   아래        아이보리색 몸체와 아치형 테두리, 그 안의 빨간 단추
//   위아래 끝   검은 십자나사
import * as THREE from 'three';
import { canvas } from './world/atlas.js';

const W = 0.062, H = 0.094; // m
// 사진 속 픽셀을 m로 바꾼다. 원점은 벨 한가운데
const px = (x) => (x - 341) * 1.311e-4, py = (y) => (503.5 - y) * 1.311e-4, len = (n) => n * 1.311e-4;
const HALF = [[145, 0], [151, 52], [168, 92], [195, 128], [250, 173], [310, 202], [400, 228], [470, 236], [550, 231], [645, 217], [700, 191], [750, 157], [800, 117], [832, 82], [853, 42], [862, 0]]; // [높이, 반폭]
const SPLIT = py(645); // 붉은 덮개와 아이보리색 몸체의 경계
const ARCH = { y: py(626), out: len(137), hole: len(108), btn: len(101) };
const PLATE = { y: py(384), w: len(238), h: len(92) };
const SCREWS = [[0, py(222), len(41), 0.0195], [0, py(797), len(39), 0.0209]]; // x, y, 반지름, 높이

/** 달걀꼴 둘레를 고르게 나눈 점 */
function outline(n) {
  const right = HALF.map(([y, w]) => [len(w), py(y)]), left = HALF.slice(1, -1).reverse().map(([y, w]) => [-len(w), py(y)]);
  const c = new THREE.CatmullRomCurve3([...right, ...left].map(([x, y]) => new THREE.Vector3(x, y, 0)), true, 'centripetal');
  return c.getSpacedPoints(n).slice(0, n).map((p) => [p.x, p.y]).reverse();
}
/** 위는 반원, 아래는 네모난 아치 둘레. tail을 주면 아래쪽이 그 점들을 따라 둥글게 끝난다 */
function arch(r, bottom, tail) {
  const o = [];
  for (let i = 0; i < 6; i++) o.push([r, bottom + ((ARCH.y - bottom) * i) / 6]);
  for (let i = 0; i <= 28; i++) { const a = (i / 28) * Math.PI; o.push([Math.cos(a) * r, ARCH.y + Math.sin(a) * r]); }
  for (let i = 5; i >= 0; i--) o.push([-r, bottom + ((ARCH.y - bottom) * i) / 6]);
  for (let i = 1; i < 10; i++) o.push(tail ? tail[i - 1] : [-r + (2 * r * i) / 10, bottom]);
  return o;
}

/** STOP. 사진의 글자처럼 가는 선으로, 모서리를 깎아 그린다 */
function stop(g, x, y, h, col, lw) {
  const w = h * 0.72, gap = h * 0.27, c = h * 0.17;
  const L = [
    [[[w, 0], [c, 0], [0, c], [0, h * 0.5 - c * 0.4], [c * 0.6, h * 0.5], [w - c * 0.6, h * 0.5], [w, h * 0.5 + c * 0.6], [w, h - c], [w - c, h], [0, h]]],
    [[[0, 0], [w, 0]], [[w / 2, 0], [w / 2, h]]],
    [[[c, 0], [w - c, 0], [w, c], [w, h - c], [w - c, h], [c, h], [0, h - c], [0, c], [c, 0], [w - c, 0]]],
    [[[0, h], [0, 0], [w - c, 0], [w, c], [w, h * 0.56 - c], [w - c, h * 0.56], [0, h * 0.56]]],
  ];
  g.strokeStyle = col; g.lineWidth = lw; g.lineJoin = 'miter'; g.lineCap = 'butt';
  let x0 = x - (w * 4 + gap * 3) / 2;
  for (const l of L) { for (const s of l) { g.beginPath(); s.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](x0 + a, y - h / 2 + b)); g.stroke(); } x0 += w + gap; }
}

/** 겉면, 덮개 속, 불빛(R 판, G 글자, B 번지는 빛) 세 장 */
function paint() {
  const S = 9000, w = Math.round(W * S), h = Math.round(H * S), X = (x) => w / 2 + x * S, Y = (y) => h / 2 - y * S;
  const [a, b, c] = [0, 1, 2].map(() => canvas(w, h)), [s, n, k] = [a, b, c].map((q) => q.getContext('2d'));
  const path = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](X(x), Y(y))); g.closePath(); };
  const disc = (g, x, y, r, col) => { g.beginPath(); g.arc(X(x), Y(y), r * S, 0, 7); g.fillStyle = col; g.fill(); };
  // 겉면: 아이보리색 플라스틱과 손때
  s.fillStyle = '#ece5d7'; s.fillRect(0, 0, w, h);
  for (let i = 0; i < 700; i++) { // 단추를 누르는 손이 닿는 아치 언저리
    const t = ((i * 0.618) % 1) * 1.5 - 0.25, side = i % 2 ? 1 : -1, r = ARCH.out + (((i * 0.383) % 1) - 0.35) * 0.0035;
    const x = t > 1 ? side * Math.cos((t - 1) * Math.PI) * r : side * r, y = t > 1 ? ARCH.y + Math.sin((t - 1) * Math.PI) * r : ARCH.y - (1 - t) * 0.017;
    disc(s, x, y, 0.0003 + 0.0007 * ((i * 0.271) % 1), 'rgba(92,70,38,.05)');
  }
  s.fillStyle = 'rgba(40,24,18,.7)'; for (const d of [-1, 1]) s.fillRect(X(d * (ARCH.out + 0.0088)) - 0.0088 * S, Y(SPLIT) - 2, 0.0176 * S, 4);
  for (const [x, y, r] of SCREWS) {
    disc(s, x, y, r + 0.0011, 'rgba(50,38,26,.75)'); disc(s, x, y, r, '#121213');
    s.save(); s.translate(X(x), Y(y)); s.rotate(y > 0 ? 0.62 : 0.05);
    for (const [col, d] of [['#77797d', 0], ['#050505', 2.6]]) { s.fillStyle = col; const u = r * S * 0.62, v = r * S * 0.17; s.fillRect(-u + d, -v + d, u * 2 - d, v * 2 - d); s.fillRect(-v + d, -u + d, v * 2 - d, u * 2 - d); }
    s.restore();
  }
  // 덮개 속: 밝은 테두리 안쪽에 어두운 기판, 그 위에 STOP 판
  n.fillStyle = '#7d1416'; n.fillRect(0, 0, w, h);
  const dark = outline(120).map(([x, y], i) => { const q = 0.87 - 0.012 * Math.sin(i * 0.55) - 0.01 * Math.sin(i * 1.7 + 1); return [x * q, y * q]; });
  path(n, dark); n.fillStyle = n.shadowColor = '#34090d'; n.shadowBlur = 26; n.fill(); n.shadowBlur = 0; n.strokeStyle = 'rgba(170,36,34,.28)'; n.lineWidth = 3; n.stroke();
  const rib = (r, col, lw) => { n.beginPath(); n.arc(X(0), Y(ARCH.y), r * S, Math.PI, 0); n.strokeStyle = col; n.lineWidth = lw; n.stroke(); };
  rib(len(152), '#1d0507', len(24) * S); rib(len(166), 'rgba(196,44,40,.7)', 4);
  for (let i = 0; i < 26; i++) { const t = (i / 25 - 0.5) * 2, x = t * len(120), y = ARCH.y + Math.sqrt(Math.max(0, len(172) ** 2 - x * x)) + 0.0006; disc(n, x, y, 0.0005 + 0.0006 * ((i * 0.618) % 1), 'rgba(168,36,32,.45)'); }
  disc(n, 0, SCREWS[0][1], len(62), '#8d1b1c'); disc(n, 0, SCREWS[0][1], len(50), '#2a0709');
  for (const d of [-1, 1]) { // 판 양옆의 전구 자리와 전선
    n.fillStyle = '#a92a28'; n.fillRect(X(d * len(141)) - len(24) * S, Y(PLATE.y) - len(28) * S, len(48) * S, len(56) * S);
    n.strokeStyle = 'rgba(178,38,34,.6)'; n.lineWidth = 9; n.beginPath(); n.moveTo(X(d * len(152)), Y(PLATE.y) + len(30) * S); n.lineTo(X(d * len(150)), Y(PLATE.y - len(140))); n.stroke();
  }
  const pl = [X(-PLATE.w / 2), Y(PLATE.y + PLATE.h / 2), PLATE.w * S, PLATE.h * S];
  n.fillStyle = '#c93a33'; n.fillRect(...pl); n.strokeStyle = '#6a1413'; n.lineWidth = 3; n.strokeRect(...pl);
  stop(n, X(0), Y(PLATE.y), len(50) * S, '#1a0506', len(7.5) * S);
  // 불빛
  k.fillStyle = '#000'; k.fillRect(0, 0, w, h);
  k.globalCompositeOperation = 'lighter';
  const halo = k.createRadialGradient(0, 0, 0, 0, 0, 1); halo.addColorStop(0, 'rgb(0,0,235)'); halo.addColorStop(0.35, 'rgb(0,0,120)'); halo.addColorStop(1, 'rgb(0,0,0)');
  k.save(); k.translate(X(0), Y(PLATE.y)); k.scale(W * S * 0.58, H * S * 0.36); k.fillStyle = halo; k.fillRect(-1, -1, 2, 2); k.restore();
  const lamp = k.createLinearGradient(pl[0], 0, pl[0] + pl[2], 0); // 양 끝 전구 쪽이 더 밝다
  lamp.addColorStop(0, 'rgb(255,0,0)'); lamp.addColorStop(0.5, 'rgb(196,0,0)'); lamp.addColorStop(1, 'rgb(255,0,0)');
  k.fillStyle = lamp; k.fillRect(...pl);
  k.fillStyle = 'rgb(255,0,0)'; for (const d of [-1, 1]) k.fillRect(X(d * len(141)) - len(20) * S, Y(PLATE.y) - len(24) * S, len(40) * S, len(48) * S);
  stop(k, X(0), Y(PLATE.y), len(50) * S, 'rgb(0,255,0)', len(8.5) * S);
  const tex = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; return t; };
  return { tS: tex(a, true), tI: tex(b, true), tK: tex(c, false) };
}

// 부분 번호: 0 몸체(그림이 덮개와 아이보리를 가른다), 1 아치 테두리, 2 단추, 3 나사
function shape() {
  const P = [], K = [], I = [], put = (x, y, z, k) => { P.push(x, y, z); K.push(k); return K.length - 1; };
  /** 점 개수가 같은 둘레들을 차례로 잇는다. rows: [점들, 높이 또는 높이(x,y)] */
  const loft = (rows, k, cap) => {
    const id = rows.map(([pts, z]) => pts.map(([x, y]) => put(x, y, typeof z === 'function' ? z(x, y) : z, k))), n = id[0].length;
    for (let j = 0; j < id.length - 1; j++) for (let i = 0; i < n; i++) { const e = (i + 1) % n; I.push(id[j][i], id[j][e], id[j + 1][e], id[j][i], id[j + 1][e], id[j + 1][i]); }
    if (cap) { const l = rows.at(-1)[0], cx = l.reduce((s, p) => s + p[0], 0) / n, cy = l.reduce((s, p) => s + p[1], 0) / n, m = put(cx, cy, cap, k), q = id.at(-1); for (let i = 0; i < n; i++) I.push(q[i], q[(i + 1) % n], m); }
  };
  const E = outline(96), at = (q) => E.map(([x, y]) => [x * q, y * q]);
  loft([[at(1), 0], [at(1), 0.0085], [at(0.992), 0.0112], [at(0.97), 0.0138], [at(0.935), 0.0158], [at(0.88), 0.0173], [at(0.8), 0.0184], [at(0.68), 0.0193], [at(0.5), 0.02], [at(0.25), 0.0204]], 0, 0.0205);
  // 아치 테두리: 바깥벽, 둥근 모서리, 앞면, 단추 구멍. 단추 아래는 나사 쪽으로 매끈하게 낮아진다
  const T = 0.0236, y0 = py(742), y1 = py(856), low = (z) => (x, y) => z - 0.0056 * Math.min(1, Math.max(0, (y0 - y) / (y0 - y1)));
  const TAIL = [[-133, 768], [-117, 795], [-90, 821], [-50, 846], [0, 856], [50, 846], [90, 821], [117, 795], [133, 768]];
  const grow = (d) => arch(ARCH.out - d, y0, TAIL.map(([x, y]) => { const u = len(x), v = py(y), l = Math.hypot(u, v - ARCH.y); return [u - (u / l) * d, v - ((v - ARCH.y) / l) * d]; }));
  loft([[grow(-0.0004), 0.0085], [grow(0), low(T - 0.0018)], [grow(0.0005), low(T - 0.0006)], [grow(0.0015), low(T)], [arch(ARCH.hole + 0.0004, py(741)), T], [arch(ARCH.hole, py(739)), T - 0.0005], [arch(ARCH.hole, py(739)), 0.016]], 1);
  // 단추: 테두리보다 아주 조금 낮고 가운데가 살짝 볼록하다
  const B = (d) => arch(ARCH.btn - d, py(733) + d), mid = py(640), bz = (x, y) => T + 0.0003 - (x * x + (y - mid) ** 2) * 4.2;
  loft([[B(0), 0.016], [B(0), (x, y) => bz(x, y) - 0.0009], [B(0.0004), (x, y) => bz(x, y) - 0.0002], [B(0.0012), bz], [B(0.005), bz], [B(0.0095), bz]], 2, T + 0.0003);
  for (const [x, y, r, z] of SCREWS) { const C = (q) => Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * Math.PI * 2; return [x + Math.cos(a) * r * q, y + Math.sin(a) * r * q]; }); loft([[C(1), 0.013], [C(1), z - 0.0009], [C(0.93), z - 0.0003], [C(0.6), z + 0.0002]], 3, z + 0.0003); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(K, 1));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}

// 실내의 빛: 천장등, 창밖에서 드는 빛, 비쳐 보이는 풍경
const LIGHT = `
  uniform sampler2D tL4,tL5; uniform vec2 uRes; uniform vec3 uCeil,uEye; varying vec3 vP,vN;
  vec2 scr(){ return gl_FragCoord.xy/uRes; }
  vec3 lit(vec3 N){ vec3 win=texture2D(tL5,clamp(scr()+vec2(-.12,.05),.02,.98)).rgb*.6+texture2D(tL5,vec2(.4,.5)).rgb*.4;
    return uCeil*(.16+.62*clamp(N.y,0.,1.)+.42*clamp(dot(N,normalize(vec3(.2,.75,.62))),0.,1.))+win*(.22+.9*clamp(dot(N,normalize(vec3(-.75,.1,.35))),0.,1.)); }
  vec3 shine(vec3 N,vec3 V,float gl){ vec3 R=reflect(-V,N); float F=.04+.45*pow(1.-max(dot(N,V),0.),5.);
    vec3 env=uCeil*(.06+smoothstep(.55,.95,R.y)*1.5)+texture2D(tL4,clamp(scr()+R.xy*.25,.02,.98)).rgb*.55;
    return env*F*gl*gl+uCeil*pow(max(dot(N,normalize(V+normalize(vec3(.1,.85,.45)))),0.),90.)*.5*gl; }`;

/** 실내와 같은 빛을 받는, 그림이 있는 재질. u: 실내 재질의 공용 값. tM의 B는 광택 */
export function litMaterial(u, tC, tM) {
  return new THREE.ShaderMaterial({
    uniforms: { ...u, tC: { value: tC }, tM: { value: tM } }, side: THREE.DoubleSide,
    vertexShader: `varying vec3 vP,vN; varying vec2 vU; void main(){ vP=(modelMatrix*vec4(position,1.)).xyz; vN=mat3(modelMatrix)*normal; vU=uv; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
    fragmentShader: `${LIGHT} uniform sampler2D tC,tM; varying vec2 vU;
      void main(){ vec3 V=normalize(uEye-vP),N=normalize(vN); if(dot(N,V)<0.) N=-N;
        gl_FragColor=vec4(texture2D(tC,vU).rgb*lit(N)*.9+shine(N,V,texture2D(tM,vU).b),1.); }`,
  });
}

function bellMaterial(u) {
  const t = paint(), f = (n) => n.toFixed(5);
  return new THREE.ShaderMaterial({
    uniforms: { ...u, tS: { value: t.tS }, tI: { value: t.tI }, tK: { value: t.tK } },
    vertexShader: `attribute float aPart; varying vec3 vP,vN,vL; varying float vK; void main(){ vL=position; vK=aPart; vP=(modelMatrix*vec4(position,1.)).xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
    fragmentShader: `${LIGHT} uniform sampler2D tS,tI,tK; uniform float uBell; varying vec3 vL; varying float vK;
      const vec2 SZ=vec2(${f(W)},${f(H)});
      void main(){
        vec3 V=normalize(uEye-vP),N=normalize(vN); if(dot(N,V)<0.) N=-N;
        vec2 uv=vL.xy/SZ+.5; vec3 S=texture2D(tS,uv).rgb, L=lit(N), c; float gl=.62;
        // 켜진 판에서 아이보리색 부분으로 번지는 빛
        vec2 d=vL.xy-vec2(0.,${f(PLATE.y)}); vec3 near=vec3(1.,.09,.04)*uBell*.34*exp(-dot(d,d)*1500.);
        float top=length(vL.xy-vec2(0.,${f(SCREWS[0][1])}));
        if(vK>2.5||(vK<.5&&top<${f(SCREWS[0][2] + 0.0004)})){ c=S*L*.9+near*.3; gl=.55; }
        else if(vK>1.5){ c=vec3(.36,.024,.02)*(L*.95+near*2.); gl=.5; }
        else if(vK>.5||vL.y<${f(SPLIT)}){ S=mix(vec3(.78,.72,.62),S,smoothstep(.35,.8,N.z)); c=S*(L*.9+near*1.6); }
        else {
          // 투명한 덮개: 시선이 꺾여 속에 있는 판이 조금 뒤로 물러나 보인다
          vec2 q=(vL.xy-V.xy/max(V.z,.3)*max(vL.z-.0125,0.)*.72)/SZ+.5;
          float in_=smoothstep(.0085,.0135,vL.z), rim=1.-clamp(N.z,0.,1.);
          vec3 I=mix(vec3(.10,.005,.006)+vec3(.13,.006,.006)*smoothstep(0.,.011,vL.z),texture2D(tI,q).rgb,in_), k=texture2D(tK,q).rgb*vec3(in_,in_,1.);
          c=I*(L*1.15+uCeil*.10)+vec3(.11,.004,.004)*rim*L;
          vec3 on=mix(vec3(1.5,.17,.07),vec3(2.1,.62,.38),smoothstep(.7,1.,k.r))*step(.3,k.r)*(1.-k.g)+vec3(.42,.008,.005)*k.g+vec3(1.,.04,.02)*(k.b*k.b*.55+rim*.10)*(1.-k.r);
          c=c*(1.-uBell*max(k.r,k.g)*.8)+on*uBell; gl=1.;
        }
        gl_FragColor=vec4(c+shine(N,V,gl)*smoothstep(.02,.3,dot(N,V)),1.); }`, // 옆면이 실처럼 보일 때 흰 점이 튀지 않게
  });
}

export function makeBells(u, places) {
  const mat = bellMaterial(u), g = shape();
  return places.map(([x, y, z]) => { const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.frustumCulled = false; return m; });
}

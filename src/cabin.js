// 버스 안: 창틀, 벽, 앞좌석, 하차벨. 그리고 유리에 비치는 실내.
import * as THREE from 'three';
import { Geo } from './world/geo.js';
import { FONT, canvas } from './world/atlas.js';
import { PANE, PANES } from './glass/glass.js';
import { bust, stamp, M } from './world/people.js';
import { clamp, damp, rng } from './util.js';
import { HALTS } from './ride.js';
import { makeBells, litMaterial } from './bell.js';

const Z = PANE.z;
/** 창 사이 기둥의 하차벨 자리 */
const BELLS = [[0.855, 2.0, Z + 0.012], [2.505, 2.0, Z + 0.012], [-1.095, 2.0, Z + 0.012]];

const VERT = `attribute vec3 aCol,aMat; varying vec3 vP,vN,vC,vM; void main(){ vP=(modelMatrix*vec4(position,1.)).xyz; vN=mat3(modelMatrix)*normal; vC=aCol; vM=aMat; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
// 종류: 0 매끈한 플라스틱, 1 오돌토돌한 플라스틱, 2 고무, 3 천, 4 금속, 6 옷, 7 머리카락
const FRAG = `
uniform sampler2D tL2,tL4,tL5; uniform vec2 uRes; uniform vec3 uCeil,uEye; uniform float uBell,uT;
varying vec3 vP,vN,vC,vM;
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
void main(){
  vec3 V=normalize(uEye-vP), N=normalize(vN); float k=floor(vM.z+.5); vec3 alb=vC; float gl=vM.y;
  vec2 q=abs(N.z)>.6?vP.xy:(abs(N.y)>.6?vP.xz:vP.zy);
  if(k==1.){ float g=vn(q*900.)+vn(q*430.); N=normalize(N+(vec3(vn(q*700.),vn(q*700.+9.),.5)-.5)*.35); alb*=.9+.12*g; alb*=.9+.16*vn(q*9.); }
  if(k==2.){ alb*=.8+.4*vn(q*300.); }
  if(k==3.){ float wv=.5+.5*sin(q.x*2600.)*sin(q.y*2600.); alb*=.75+.4*wv; float d=smoothstep(.012,.006,length(fract(q*22.)-.5)*.1); alb=mix(alb,alb*vec3(2.2,1.9,1.1),d*.5); }
  if(k==4.){ alb*=.92+.12*vn(q*vec2(20.,900.)); }
  if(k==6.){ vec2 u=vec2(vP.x*12.+vP.z*17.,vP.y*9.); float e=.12; vec3 T=normalize(cross(vec3(0.,1.,0.),N)+1e-4),B=cross(N,T); N=normalize(N-(T*(vn(u+vec2(e,0.))-vn(u-vec2(e,0.)))+B*(vn(u+vec2(0.,e))-vn(u-vec2(0.,e))))*1.7); alb*=.8+.35*vn(q*420.); }
  if(k==7.){ float h=vn(vec2(vP.x*230.+vP.z*170.,vP.y*14.)); alb*=.45+1.*h; N=normalize(N+vec3(h-.5,0.,h-.5)*.6); }
  vec2 scr=gl_FragCoord.xy/uRes;
  vec3 near=texture2D(tL5,clamp(scr+vec2(-.12,.08),.02,.98)).rgb, all=texture2D(tL5,vec2(.38,.55)).rgb*.5+texture2D(tL5,vec2(.65,.5)).rgb*.5;
  vec3 win=near*.6+all*.4;
  vec3 toW=normalize(vec3(-.12,2.05,${(Z - 0.25).toFixed(2)})-vP);
  float wl=clamp(dot(N,toW)*.75+.25,0.,1.);
  vec3 L=uCeil*(.16+.62*clamp(N.y,0.,1.)+.34*clamp(dot(N,normalize(vec3(.2,.75,.62))),0.,1.));
  L+=win*wl*1.35;
  vec3 c=alb*L*.85;
  vec3 R=reflect(-V,N); float F=.04+.96*pow(1.-max(dot(N,V),0.),5.); if(k==4.) F=.55+.45*F;
  vec3 env=uCeil*(.05+smoothstep(.72,.95,R.y)*.9); if(R.z<0.) env+=texture2D(tL4,clamp(scr+R.xy*.22,.02,.98)).rgb*smoothstep(0.,.5,-R.z);
  c+=env*F*gl*gl;
  // 켜진 하차벨이 벽에 번지는 붉은 빛
  if(uBell>.01) for(int i=0;i<3;i++){ vec3 bp=i==0?vec3(${BELLS[0].map((v) => v.toFixed(3))}):(i==1?vec3(${BELLS[1].map((v) => v.toFixed(3))}):vec3(${BELLS[2].map((v) => v.toFixed(3))})); vec3 l=bp+vec3(0.,.016,.034)-vP; float d2=dot(l,l); c+=alb*vec3(1.,.07,.03)*uBell*.0022*clamp(dot(N,normalize(l))*.7+.3,0.,1.)/(.0016+d2); }
  // 맺힌 물기
  if(vM.x>0.){ vec2 b=vP.xz*vec2(74.,90.)+vec2(vn(vP.xz*41.),vn(vP.zx*37.))*1.6; vec2 id=floor(b); vec2 rn=vec2(h21(id),h21(id+7.)); vec2 f=fract(b)-.5-(rn-.5)*.5; float r=.12+.3*rn.x; float d=length(f)/r; if(d<1.&&rn.y>.5){ c=c*.7+texture2D(tL2,clamp(scr+f*.25+vec2(0.,.12),.01,.99)).rgb*.55*(1.-d*d)+uCeil*.5*smoothstep(.35,.0,length(f/r-vec2(-.3,.35))); } }
  gl_FragColor=vec4(c,1.);
}`;

/** 둥근 사각형 둘레를 따라 단면을 두른다. profile: [바깥으로 벌어진 거리, z] */
function ring(g, x0, y0, x1, y1, rad, profile, o, square = false) {
  const pts = [];
  const N = 10; // 짝수여야 45도 모서리가 맞물린다
  const C = [[x1 - rad, y1 - rad, 0], [x0 + rad, y1 - rad, 1], [x0 + rad, y0 + rad, 2], [x1 - rad, y0 + rad, 3]];
  for (const [cx, cy, q] of C) for (let i = 0; i <= N; i++) { const a = (q + i / N) * Math.PI / 2; pts.push([cx, cy, Math.cos(a), Math.sin(a)]); }
  pts.push(pts[0]);
  const P = ([cx, cy, c, s], [d, z], outer) => { const k = square && outer ? 1 / Math.max(Math.abs(c), Math.abs(s)) : 1; return [cx + c * (rad + d) * k, cy + s * (rad + d) * k, Z + z]; };
  for (let j = 0; j < profile.length - 1; j++) {
    const a = profile[j], b = profile[j + 1];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    let nd = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
    if (nz < 0) { nd = -nd; nz = -nz; }
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i], q = pts[i + 1];
      const i0 = g.p.length / 3;
      for (const [pt, pr] of [[p, a], [q, a], [q, b], [p, b]]) g.vert(P(pt, pr, pr === b), [pt[2] * nd, pt[3] * nd, nz], 0, 0, o.col, [0, o.gloss, o.kind]);
      g.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
    }
  }
}

export class Cabin {
  constructor(atlas, glass) {
    this.scene = new THREE.Scene();
    this.scene.add(glass.mesh);
    const u = (this.u = {
      tL2: glass.U.tL2, tL4: glass.U.tL4, tL5: glass.U.tL5, uRes: glass.U.uRes, uCeil: glass.U.uCeil, uEye: glass.U.uEyeP, uBell: { value: 0 }, uT: { value: 0 },
    });
    const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
    const g = new Geo(atlas);
    const X0 = -4.6, X1 = 4.1; // 실내 앞뒤 끝
    const y0 = PANE.y + 0.02, y1 = PANE.y + PANE.h - 0.02;
    const rub = { col: [0.018, 0.018, 0.02], gloss: 0.62, kind: 2 };
    const wall = { col: [0.34, 0.335, 0.32], gloss: 0.35, kind: 1 };
    const al = { col: [0.36, 0.37, 0.38], gloss: 0.75, kind: 4 };
    const zw = Z + 0.012;
    const E = 0.06; // 창틀에서 네모난 벽까지
    PANES.forEach(([px, pw], n) => {
      const x0 = px + 0.02, x1 = px + pw - 0.02;
      ring(g, x0, y0, x1, y1, 0.07, [[-0.006, 0.0], [-0.007, 0.012], [-0.002, 0.021], [0.008, 0.025], [0.018, 0.021], [0.022, 0.012]], rub);
      ring(g, x0, y0, x1, y1, 0.07, [[0.022, 0.012], [0.03, 0.02], [0.038, 0.021], [0.046, 0.012]], wall);
      ring(g, x0, y0, x1, y1, 0.07, [[0.046, 0.012], [E, 0.012]], wall, true);
      // 미닫이 창의 가로대와 걸쇠
      const ry = 2.312, xm = n ? (x0 + x1) / 2 : 0.33;
      g.box((x0 + x1) / 2, ry, Z + 0.012, x1 - x0, 0.026, 0.022, { ...al, faces: 'ftb' });
      g.box((x0 + x1) / 2, ry - 0.0165, Z + 0.008, x1 - x0, 0.007, 0.014, { ...rub, faces: 'fb' });
      g.box((x0 + x1) / 2, ry + 0.0165, Z + 0.008, x1 - x0, 0.007, 0.014, { ...rub, faces: 'ft' });
      g.box(xm, ry + 0.115, Z + 0.012, 0.03, 0.21, 0.022, { ...al, faces: 'flr' });
      g.box(xm, ry + 0.045, Z + 0.032, 0.05, 0.034, 0.02, { col: [0.03, 0.03, 0.03], gloss: 0.6, kind: 0 });
    });
    // 벽: 창 사이 기둥, 아래, 위
    const flat = (a, b, c, d) => g.quad([a, c, zw], [b, c, zw], [b, d, zw], [a, d, zw], { ...wall, n: [0, 0, 1] });
    const order = [...PANES].sort((a, b) => a[0] - b[0]);
    let px = X0;
    for (const [x, w] of order) { flat(px, x + 0.02 - E, y0 - E, y1 + E); px = x + w - 0.02 + E; }
    flat(px, X1, y0 - E, y1 + E);
    flat(X0, X1, 0.85, y0 - E);
    flat(X0, X1, y1 + E, 2.62);
    // 천장으로 둥글게 이어지는 면과 광고판
    const arc = [];
    for (let i = 0; i <= 9; i++) { const a = (i / 9) * Math.PI * 0.5; arc.push([2.62 + Math.sin(a) * 0.34, zw + (1 - Math.cos(a)) * 0.46]); }
    arc.push([2.965, 0.5]);
    for (let i = 0; i < arc.length - 1; i++) {
      const [ya, za] = arc[i], [yb, zb] = arc[i + 1], l = Math.hypot(yb - ya, zb - za);
      g.quad([X0, ya, za], [X1, ya, za], [X1, yb, zb], [X0, yb, zb], { col: [0.44, 0.43, 0.41], gloss: 0.3, kind: 1, n: [0, -(zb - za) / l, (yb - ya) / l] });
    }
    for (let x = X0 + 0.5; x < X1 - 0.6; x += 0.98) g.quad([x, 2.665, zw + 0.045], [x + 0.8, 2.665, zw + 0.045], [x + 0.8, 2.83, zw + 0.14], [x, 2.83, zw + 0.14], { col: [[0.42, 0.37, 0.3], [0.27, 0.32, 0.38], [0.46, 0.44, 0.4], [0.4, 0.33, 0.29]][Math.abs(Math.round(x * 7)) % 4], gloss: 0.6, kind: 0, n: [0, -0.5, 0.86] });
    g.quad([X0, 0.85, 0.6], [X1, 0.85, 0.6], [X1, 0.85, zw], [X0, 0.85, zw], { col: [0.07, 0.07, 0.075], gloss: 0.5, kind: 1, n: [0, 1, 0] });
    g.quad([X1, 0.85, zw], [X1, 0.85, 0.6], [X1, 2.98, 0.6], [X1, 2.98, zw], { col: [0.16, 0.16, 0.16], gloss: 0.3, kind: 1, n: [-1, 0, 0] });
    // 창턱
    const sy = y0 - 0.042;
    g.quad([X0, sy, Z + 0.075], [X1, sy, Z + 0.075], [X1, sy + 0.012, zw], [X0, sy + 0.012, zw], { col: [0.3, 0.295, 0.28], gloss: 0.7, kind: 0, emi: 1, n: [0, 0.98, 0.18] });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 0.5, b = ((i + 1) / 6) * Math.PI * 0.5, R = 0.018; const p = (t) => [sy - R + Math.cos(t) * R, Z + 0.075 + Math.sin(t) * R]; const [ya, za] = p(a), [yb, zb] = p(b); g.quad([X0, yb, zb], [X1, yb, zb], [X1, ya, za], [X0, ya, za], { col: [0.3, 0.295, 0.28], gloss: 0.55, kind: 0, n: [0, Math.cos((a + b) / 2), Math.sin((a + b) / 2)] }); }
    g.quad([X0, 0.85, Z + 0.093], [X1, 0.85, Z + 0.093], [X1, sy - 0.018, Z + 0.093], [X0, sy - 0.018, Z + 0.093], { ...wall, n: [0, 0, 1] });

    // 좌석: 서울 마을버스(현대 글로벌900) 실내 사진을 따랐다. 왼쪽은 1인석 한 줄,
    // 회색 등판에 남색 천이 테두리로 보이고, 머리 쪽에 크림색 덮개, 통로 쪽 모서리에 검은 손잡이.
    // 버스는 +x로 가므로 등받이는 위로 갈수록 뒤(-x)로 젖혀진다
    const ZC = -0.745, HW = 0.212, ROWS = [0.74, 1.52, 2.3, 3.08, -0.5, -1.28, -2.06, -2.84];
    const lean = [[0.0, 1.2], [-0.035, 1.42], [-0.07, 1.6], [-0.1, 1.735], [-0.114, 1.79]];
    const seat = (sx) => {
      const tube = (rows, dx, th, hw, o) => g.tube(rows.map(([x, y]) => [sx + x + dx, y, ZC]), th.map((t, i) => [t, hw[i]]), 34, { ...o, ref: [0, 0, 1] });
      tube(lean, 0.022, [0.05, 0.055, 0.052, 0.038, 0.01], [HW, HW + 0.012, HW + 0.012, HW - 0.004, HW - 0.05], { col: [0.03, 0.035, 0.11], gloss: 0.22, kind: 3 });
      tube(lean.slice(0, 3), -0.02, [0.03, 0.032, 0.032], [HW - 0.022, HW - 0.014, HW - 0.014], { col: [0.115, 0.12, 0.125], gloss: 0.34, kind: 1 });
      tube([[-0.066, 1.585], [-0.085, 1.665], [-0.1, 1.735], [-0.114, 1.795], [-0.117, 1.803]], 0.0, [0.052, 0.054, 0.046, 0.024, 0.006], [HW + 0.008, HW + 0.01, HW + 0.002, HW - 0.03, HW - 0.06], { col: [0.42, 0.37, 0.26], gloss: 0.14, kind: 6 });
      g.tube([[sx + 0.02, 1.27, ZC], [sx + 0.44, 1.3, ZC]], [[HW, 0.05], [HW, 0.045]], 20, { col: [0.03, 0.035, 0.11], gloss: 0.22, kind: 3, ref: [0, 1, 0] });
      for (const z of [-0.13, 0.13]) g.tube([[sx + 0.12, 0.85, ZC + z], [sx + 0.12, 1.24, ZC + z]], 0.016, 10, { col: [0.02, 0.02, 0.022], gloss: 0.5, kind: 0 });
      // 통로 쪽 모서리 손잡이
      const ez = ZC + HW, h = [];
      for (let i = 0; i <= 14; i++) { const t = (i / 14) * Math.PI * 0.5; h.push([sx - 0.135 + 0.016 * (i / 14), 1.71 + Math.cos(t) * 0.145, ez - 0.085 + Math.sin(t) * 0.122]); }
      g.tube([[sx - 0.112, 1.785, ez - 0.13], ...h, [sx - 0.085, 1.6, ez + 0.022], [sx - 0.07, 1.56, ez - 0.004]], 0.0125, 12, { col: [0.014, 0.014, 0.015], gloss: 0.6, kind: 0, ref: [1, 0, 0] });
    };
    ROWS.forEach(seat);
    this.addCards(u, ROWS.map((x) => [x, ZC]));
    // 앞에 앉은 승객들
    const r = rng(303);
    const sit = (o, x, z, coat, hair, accent) => { // 뒷모습만 보이므로 가까운 만큼 촘촘하게
      const b = bust({ id: r() * 9, ...o }, 0.02, 0.0085), cl = (col, gloss = 0.2) => ({ col, gloss, kind: 6 });
      const pal = { [M.coat]: cl(coat), [M.skin]: { col: [0.42, 0.26, 0.185], gloss: 0.3, kind: 0 }, [M.hair]: { col: hair, gloss: 0.5, kind: 7 }, [M.accent]: cl(accent), [M.dark]: cl([0.01, 0.01, 0.01]), [M.lips]: cl([0.33, 0.13, 0.11]), [M.fur]: cl([0.16, 0.12, 0.08]) };
      stamp(g, b.body, pal, [x, 1.3, z]);
      stamp(g, b.head, pal, [x + 0.02, 2.085, z]);
    };
    sit({ pose: 'idle', hair: 'bob', lean: 0.3, nod: 0.14, scarf: 1 }, 0.99, -0.75, [0.04, 0.043, 0.055], [0.017, 0.011, 0.009], [0.16, 0.125, 0.09]);
    sit({ pose: 'phone', hair: 'short', nod: 0.42, hoodDown: 1 }, 1.77, -0.74, [0.028, 0.036, 0.03], [0.012, 0.01, 0.01], [0.1, 0.1, 0.1]);
    sit({ pose: 'idle', hair: 'beanie', nod: 0.1, hoodDown: 1 }, 2.55, -0.75, [0.09, 0.088, 0.085], [0.02, 0.018, 0.02], [0.03, 0.033, 0.045]);
    // 봉과 기둥은 주황색. 사진의 마을버스처럼 천장에 매단 고리 손잡이는 없다
    const orange = { col: [0.55, 0.13, 0.02], gloss: 0.8, kind: 0, caps: false }, black = { col: [0.014, 0.014, 0.015], gloss: 0.5, kind: 0 };
    g.tube([[X0, 2.62, -0.36], [X1, 2.62, -0.36]], 0.0165, 14, orange);
    for (const x of [1.98, -1.62]) { // 두 줄마다 하나, 통로 쪽으로 살짝 휘어 내려온다
      g.tube([[x, 2.62, -0.36], [x, 2.3, -0.4], [x - 0.02, 2.0, -0.47], [x - 0.02, 0.85, -0.47]], 0.0165, 14, orange);
      g.tube([[x, 2.6, -0.36], [x, 2.96, -0.36]], 0.0165, 14, orange);
      g.tube([[x - 0.035, 2.62, -0.36], [x + 0.035, 2.62, -0.36]], 0.026, 12, black);
      g.tube([[x, 2.94, -0.36], [x, 2.965, -0.36]], [0.03, 0.05], 14, black);
    }
    for (const m of makeBells(u, BELLS)) this.scene.add(m);
    const m = new THREE.Mesh(g.build(), mat);
    m.frustumCulled = false;
    this.scene.add(m);
    this.buildReflection(glass);
  }

  /** 등받이 뒤의 작은 광고. 마을버스에서 늘 앞사람 등 뒤로 보이던 그것 */
  addCards(u, seats) {
    const c = canvas(640, 260), g = c.getContext('2d');
    g.fillStyle = '#efe8da'; g.fillRect(0, 0, 640, 260);
    g.fillStyle = '#d9722c'; g.beginPath(); g.moveTo(420, 0); g.quadraticCurveTo(380, 130, 440, 260); g.lineTo(640, 260); g.lineTo(640, 0); g.fill();
    g.textBaseline = 'middle'; g.textAlign = 'center';
    g.fillStyle = '#7a4a2a'; g.font = `27px ${FONT.dohyeon}`; g.fillText('감기 · 몸살 · 독감 예방접종', 212, 62);
    g.fillStyle = '#2d5a3c'; g.font = `62px ${FONT.jua}`; g.fillText('언덕 내과의원', 212, 128);
    g.fillStyle = '#555'; g.font = `25px ${FONT.dohyeon}`; g.fillText('녹사평역에서 걸어서 3분', 212, 196);
    g.fillStyle = '#fff'; g.font = `38px ${FONT.jua}`; g.fillText('야간', 540, 104); g.fillText('진료', 540, 152);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const k = canvas(4, 4), h = k.getContext('2d'); h.fillStyle = 'rgb(0,0,60)'; h.fillRect(0, 0, 4, 4);
    const mat = litMaterial(u, t, new THREE.CanvasTexture(k));
    const geo = new THREE.PlaneGeometry(0.262, 0.106).rotateY(-Math.PI / 2).rotateZ(Math.atan(0.225));
    for (const [x, z] of seats) { const m = new THREE.Mesh(geo, mat); m.position.set(x - 0.153, 1.672, z - 0.012); m.frustumCulled = false; this.scene.add(m); }
  }

  /** 유리 너머에 뒤집어 놓은 실내. 어두운 창에 희미하게 겹친다 */
  buildReflection(glass) {
    const s = (this.inner = new THREE.Scene());
    const mz = (z) => 2 * Z - z;
    const M = (c, o = {}) => new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), side: THREE.DoubleSide, toneMapped: false, ...o });
    const put = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, mz(z)); s.add(m); return m; };
    this.led = M([0.62, 0.58, 0.5]);
    for (let i = -4; i <= 4; i++) put(new THREE.BoxGeometry(1.15, 0.015, 0.07), this.led, i * 1.38 + 0.3, 2.86, 0.2);
    this.ceil = M([0.02, 0.0195, 0.018]);
    put(new THREE.PlaneGeometry(14, 1.6).rotateX(Math.PI / 2), this.ceil, 0, 2.9, 0.3);
    // 맞은편 창과 벽
    this.opp = [];
    put(new THREE.PlaneGeometry(14, 0.75), M([0.012, 0.0118, 0.011]), 0, 1.15, 1.12);
    for (let i = -3; i <= 3; i++) {
      put(new THREE.PlaneGeometry(0.11, 1.1), M([0.02, 0.0195, 0.018]), i * 1.62 + 0.7, 2.05, 1.12);
      const b = put(new THREE.PlaneGeometry(1.5, 0.9), M([0, 0, 0]), i * 1.62 - 0.1, 2.02, 1.14);
      this.opp.push(b);
    }
    // 승객과 좌석
    const body = (x, z, h, c) => {
      const mm = M(c);
      put(new THREE.SphereGeometry(0.1, 16, 12).scale(0.9, 1.15, 0.95), mm, x, h, z);
      put(new THREE.CapsuleGeometry(0.17, 0.3, 4, 14), mm, x - 0.02, h - 0.42, z);
    };
    body(-1.05, 0.75, 2.0, [0.016, 0.014, 0.013]);
    body(0.95, 0.78, 2.03, [0.02, 0.017, 0.016]);
    body(1.75, 0.7, 1.96, [0.014, 0.014, 0.017]);
    body(0.03, -0.26, 2.03, [0.0035, 0.0032, 0.003]); // 나
    for (const x of [-1.3, 0.62, 1.45]) put(new THREE.BoxGeometry(0.09, 0.8, 0.42), M([0.007, 0.0085, 0.013]), x + 0.1, 1.45, 0.75);
    // 천장의 봉
    put(new THREE.CylinderGeometry(0.014, 0.014, 14, 8).rotateZ(Math.PI / 2), M([0.045, 0.016, 0.006]), 0, 2.66, 0.05);
    // 앞쪽 안내 전광판 (글자가 뒤집혀 비친다)
    // 글자는 바뀔 때 한 번만 그리고, 흐르는 움직임은 그림의 위치만 옮긴다
    this.sign = canvas(2048, 64);
    this.signT = new THREE.CanvasTexture(this.sign);
    this.signT.colorSpace = THREE.SRGBColorSpace;
    this.signT.wrapS = THREE.ClampToEdgeWrapping;
    this.signT.generateMipmaps = false;
    this.signT.minFilter = THREE.LinearFilter;
    this.signT.repeat.x = 512 / 2048;
    const sg = put(new THREE.PlaneGeometry(0.98, 0.12), M([0.95, 0.95, 0.95], { map: this.signT }), 1.0, 2.52, 0.1);
    sg.scale.x = -1;
    this.message('용산03');
    // 성지모텔: 네온은 꺼져 있고 가로등 빛만 받는 보통 간판. 유리에 아주 희미하게 비친다
    const c = canvas(700, 190), g2 = c.getContext('2d');
    g2.fillStyle = '#b9b2a3'; g2.fillRect(0, 0, 700, 190);
    g2.strokeStyle = '#6f6a5f'; g2.lineWidth = 10; g2.strokeRect(5, 5, 690, 180);
    g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.font = `122px ${FONT.black}`; g2.fillStyle = '#5b2430'; g2.fillText('성지모텔', 350, 100);
    const mt = new THREE.CanvasTexture(c);
    mt.colorSpace = THREE.SRGBColorSpace;
    this.motel = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 1.09), M([0.05, 0.046, 0.04], { map: mt }));
    this.motel.scale.x = -1;
    s.add(this.motel);
    this.inner.background = new THREE.Color(0, 0, 0);
  }

  message(t) {
    const g = this.sign.getContext('2d');
    g.fillStyle = '#050100';
    g.fillRect(0, 0, 2048, 64);
    g.font = `48px ${FONT.dohyeon}`;
    g.textBaseline = 'middle';
    g.fillStyle = '#ff8a2a';
    const w = Math.min(1000, g.measureText(t).width);
    g.fillText(t, 512, 34, 1000);
    g.fillStyle = 'rgba(0,0,0,.45)';
    for (let x = 0; x < 2048; x += 4) g.fillRect(x, 0, 1.4, 64);
    for (let y = 0; y < 64; y += 4) g.fillRect(0, y, 2048, 1.4);
    this.signT.needsUpdate = true;
    this.signX = 0;
    this.signEnd = 512 + w + 20;
  }

  update(dt, ride, world, t) {
    this.u.uT.value = t;
    const bell = !ride.halt && ride.target.kind === 'stop' && ride.target.at - ride.s < 75 ? 1 : 0;
    this.u.uBell.value = damp(this.u.uBell.value, bell, 14, dt);
    this.bell = bell;
    // 맞은편 창밖 불빛: 도로 반대쪽 가게가 스친다
    this.opp.forEach((m) => {
      const x = m.position.x;
      const u = ride.s * 0.21 + x * 0.4;
      const k = Math.max(0, Math.sin(u) * 0.55 + Math.sin(u * 2.3 + 1) * 0.35 + Math.sin(u * 0.37) * 0.3);
      const w = 0.5 + 0.5 * Math.sin(u * 0.71 + 2);
      m.material.color.setRGB(0.035 * k + 0.004, (0.02 + 0.012 * w) * k + 0.0035, (0.011 + 0.02 * w) * k + 0.005);
    });
    const gone = ride.s - HALTS[0].at;
    this.motel.position.set(1.2 - gone, 4.3, -10.4);
    this.motel.visible = Math.abs(gone) < 30;
    // 전광판 글자 흐르기
    this.signX = (this.signX + dt * 95) % this.signEnd;
    this.signT.offset.x = (Math.floor(this.signX / 4) * 4) / 2048;
  }
}

// 유리창. 창밖 그림을 받아 움직임 흐림 → 여러 단계 흐림 → 습기/물방울/반사를 거친 한 장을 만든다.
import * as THREE from 'three';
import { Pass, hdr, DOWN, BICUBIC } from '../gpu.js';
import { rng } from '../util.js';
import { Drops } from './drops.js';

/** 유리의 자리(버스 좌표) */
export const PANE = { x: -1.02, y: 1.56, w: 1.8, h: 0.98, z: -1.12 };
/** 차례로 이어진 창문들 [왼쪽 x, 너비, 물방울 지도에서 쓸 시작점]. 첫 번째가 내 자리 */
export const PANES = [[PANE.x, PANE.w, 0], [0.93, 1.5, 0.16], [2.58, 1.4, 0.34], [-2.72, 1.55, 0.2], [-4.32, 1.45, 0.05]];
const LV = 6;

const MOTION = `uniform sampler2D t; uniform vec2 px; uniform float uT;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
void main(){
  vec4 c=texture2D(t,vUv); float v0=c.a; float m=abs(v0);
  for(int i=-4;i<=4;i++){ float a=texture2D(t,vUv+vec2(float(i)*.014,0.)).a; if(abs(a)>abs(float(i))*.014*.5) m=max(m,abs(a)); }
  m=min(m,.11);
  if(m<px.x*.7){ gl_FragColor=vec4(c.rgb,1.); return; }
  float j=ign(gl_FragCoord.xy+uT*37.)-.5; vec3 s=c.rgb; float w=1.;
  for(int i=-7;i<=7;i++){ if(i==0) continue;
    float o=(float(i)+j)/7.5*.5*m; vec4 q=texture2D(t,vUv+vec2(o,0.));
    float d=abs(o); float k=max(step(d,abs(q.a)*.5+px.x),step(d,abs(v0)*.5));
    s+=q.rgb*k; w+=k; }
  gl_FragColor=vec4(min(s/w,vec3(60.)),1.);
}`;

const BOKEH = `uniform sampler2D t; uniform vec2 px; uniform float uR;
void main(){ vec3 s=vec3(0.); float w=0.; float a=0.;
  for(int i=0;i<44;i++){ float r=sqrt((float(i)+.5)/44.); a+=2.39996; vec2 o=vec2(cos(a),sin(a))*r*uR;
    vec3 c=texture2D(t,vUv+o*px).rgb; float l=dot(c,vec3(.3,.6,.1)); float k=(1.+min(l,8.)*.9)*mix(.85,1.15,r); s+=c*k; w+=k; }
  gl_FragColor=vec4(s/w,1.); }`;

const FOG = `uniform vec2 uSize; uniform float uT,uAmt;
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+vec2(3.1,1.7); a*=.5; } return s; }
// 손으로 닦은 자리: 결을 따라 물기가 남는다
float wipe(vec2 p,vec2 c,vec2 r,float ang,float bend,out float grain){
  vec2 q=p-c; float cs=cos(ang),sn=sin(ang); q=vec2(q.x*cs+q.y*sn,-q.x*sn+q.y*cs); q.y+=bend*q.x*q.x;
  float d=length(q/r)+(fbm(p*13.)-.5)*.5+(fbm(p*42.)-.5)*.16;
  grain=smoothstep(.46,.8,fbm(vec2(q.x*4.+c.x*9.,q.y*82.)));
  return 1.-smoothstep(.66,1.08,d); }
void main(){
  vec2 p=vUv*uSize; float a=p.x-uSize.x*.5;
  float slow=uT*.004;
  float f=1.0+.36*(fbm(p*3.4+slow)-.5)-.10*smoothstep(.55,1.,vUv.y);
  // 저절로 옅어진 자리
  float thin=smoothstep(.56,.74,fbm(p*vec2(2.6,3.4)+vec2(11.3-slow*.7,4.2)));
  f*=1.-.62*thin;
  float g; float w;
  w=wipe(p,vec2(1.06,.50),vec2(.37,.155),.16,.55,g); f=mix(f,.03+.30*g,w*.97);
  w=wipe(p,vec2(.42,.34),vec2(.15,.085),-.35,.4,g); f=mix(f,.10+.4*g,w*.88);
  w=wipe(p,vec2(1.50,.70),vec2(.10,.13),.5,.0,g); f=mix(f,.14+.35*g,w*.8);
  // 손가락으로 죽 그은 자국
  for(int i=0;i<3;i++){ float o=float(i)*.026; float y=.665+o+.05*sin((p.x-.62)*5.)+(vn(vec2(p.x*30.,float(i)))-.5)*.006; float k=smoothstep(.0095,.005,abs(p.y-y))*smoothstep(.60+o,.63+o,p.x)*smoothstep(.86-o*.8,.80-o*.8,p.x); f*=1.-.8*k; }
  float edge=min(min(p.x,uSize.x-p.x),min(p.y,uSize.y-p.y)); f=mix(f,1.,.55*smoothstep(.09,.0,edge));
  gl_FragColor=vec4(clamp(f*uAmt,0.,1.),0.,0.,1.);
}`;

const GLASS_VERT = `attribute vec3 aG; varying vec2 vG; varying float vFar; varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vG=aG.xy; vFar=aG.z; gl_Position=projectionMatrix*viewMatrix*w; }`;
const GLASS_FRAG = `
uniform sampler2D tSharp,tBokeh,tL1,tL2,tL3,tL4,tL5,tWater,tKeep,tFog,tMicro,tIn;
uniform vec4 uPane; uniform vec2 uRes; uniform vec3 uCeil; uniform float uFocus,uT,uEye; uniform vec3 uEyeP;
varying vec2 vG; varying vec3 vW; varying float vFar;
${BICUBIC}
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
vec3 lens(vec2 uv){ return texture2D(tL1,clamp(uv,.003,.997)).rgb*.45+texture2D(tL2,clamp(uv,.003,.997)).rgb*.55; }
void main(){
  vec2 g=vG/uPane.zw; vec2 scr=gl_FragCoord.xy/uRes; float asp=uRes.x/uRes.y;
  vec2 e=1./vec2(textureSize(tWater,0));
  vec4 w=texture2D(tWater,g);
  vec2 dx=texture2D(tWater,g+vec2(e.x,0.)).rg-texture2D(tWater,g-vec2(e.x,0.)).rg;
  vec2 dy=texture2D(tWater,g+vec2(0.,e.y)).rg-texture2D(tWater,g-vec2(0.,e.y)).rg;
  vec2 k=vec2(e.x*uPane.z,e.y*uPane.w)*2.; // m
  vec2 nO=-vec2(dx.x/k.x,dy.x/k.y)*.004; vec2 nI=-vec2(dx.y/k.x,dy.y/k.y)*.004;
  vec3 keep=texture2D(tKeep,g).rgb;
  float film=smoothstep(.05,.8,keep.g);
  float mO=smoothstep(.02,.10,w.r), mI=smoothstep(.02,.10,w.g);
  float fog=texture2D(tFog,g).r;
  fog=mix(fog,max(fog,.62+.36*vn(vG*vec2(3.1,2.3)+vFar*19.)),step(.5,vFar)); // 아무도 닦지 않은 창
  fog*=1.-.95*smoothstep(.04,.55,keep.r);
  fog*=1.-mI;
  fog*=1.-.34*film;

  // 바깥 물막의 일렁임
  vec2 fq=vG*vec2(150.,26.)+vec2(0.,uT*.35); 
  vec2 nf=vec2(vn(fq+.7)-vn(fq-.7),(vn(fq*1.3+4.)-vn(fq*1.3+4.6))*.6)*film;
  vec2 uvS=scr+nf*vec2(.034/asp,.045);
  vec3 clear=mix(texture2D(tBokeh,uvS).rgb,texture2D(tSharp,uvS).rgb,uFocus);
  // 유리 바깥에 붙은 아주 작은 물방울
  vec4 m2=texture2D(tMicro,vG/1.25+vec2(.37,.11)); vec2 n2=(m2.rg-.5)*2.; float a2=smoothstep(.18,.45,m2.b)*(1.-film)*(1.-mO);
  clear=mix(clear,lens(scr-n2*vec2(.12/asp,.16))*mix(1.05,.5,smoothstep(.55,1.,length(n2))),a2*.72);
  // 바깥 빗방울: 뒤집힌 풍경이 맺히는 볼록 렌즈
  float sO=length(nO);
  vec3 dO=lens(scr-nO*vec2(.30/asp,.36))*mix(1.18,.22,smoothstep(.55,1.25,sO));
  float hl=pow(max(dot(normalize(vec3(nO*1.1,1.)),normalize(vec3(-.32,.62,.72))),0.),70.);
  dO+=uCeil*hl*.55;
  clear=mix(clear,dO,mO);

  // 습기: 잘게 맺힌 물방울이 빛을 넓게 퍼뜨린다
  vec4 m1=texture2D(tMicro,vG/.42); vec2 n1=(m1.rg-.5)*2.;
  vec2 jit=n1*vec2(.030/asp,.038);
  vec3 b2=texture2D(tL2,scr+jit).rgb, b3=bic(tL3,scr+jit*1.6).rgb, b4=bic(tL4,scr).rgb, b5=bic(tL5,scr).rgb;
  vec3 light=mix(texture2D(tL1,scr+jit*.6).rgb,b2,.6);
  vec3 heavy=b2*.05+b3*.25+b4*.38+b5*.32;
  float th=smoothstep(.12,.80,fog);
  vec3 fg=mix(mix(light,b3,.35),heavy,th);
  fg*=mix(1.,.86+.42*m1.b,.55);
  fg*=1.+clamp(nf.x*.8,-.22,.30)*(1.-th*.4);
  fg=mix(fg,dO*.6+fg*.4,mO*.42*(1.-th*.5));
  fg=fg*mix(.94,.78,th)+uCeil*(.0065+.007*m1.b)*th+b5*.04;
  vec3 col=mix(clear,fg,smoothstep(.02,.42,fog));

  // 안쪽에서 흘러내리는 물
  float sI=length(nI);
  vec3 dI=lens(scr-nI*vec2(.26/asp,.32))*mix(1.12,.3,smoothstep(.5,1.2,sI));
  dI+=uCeil*pow(max(dot(normalize(vec3(nI*1.1,1.)),normalize(vec3(-.32,.62,.72))),0.),60.)*.8;
  col=mix(col,dI,mI);
  float rim=smoothstep(.1,.5,keep.b)*(1.-smoothstep(.5,.95,keep.b)); col*=1.-.16*rim*fog;

  // 유리에 비친 버스 안
  vec3 V=normalize(uEyeP-vW); float F=.045+.955*pow(1.-abs(V.z),5.);
  vec2 rj=nI*mI*.02+n1*fog*.004;
  vec3 re=texture2D(tIn,scr+rj).rgb;
  col+=re*(F/.045)*mix(1.,.45,fog);
  gl_FragColor=vec4(col,1.);
}`;

function microTexture() {
  const N = 1024;
  const r = rng(404);
  const h = new Float32Array(N * N);
  const add = (cx, cy, R) => {
    const e = Math.ceil(R);
    for (let y = -e; y <= e; y++) for (let x = -e; x <= e; x++) {
      const d = (x * x + y * y) / (R * R);
      if (d >= 1) continue;
      const i = (((cy + y) & (N - 1)) * N) + ((cx + x) & (N - 1));
      h[i] = Math.max(h[i], (1 - d) * R * 0.5);
    }
  };
  for (let i = 0; i < 30000; i++) add(Math.floor(r() * N), Math.floor(r() * N), 1.4 + 3.1 * Math.pow(r(), 3));
  for (let i = 0; i < 900; i++) add(Math.floor(r() * N), Math.floor(r() * N), 4 + 4.5 * r());
  const d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x;
    const gx = h[y * N + ((x + 1) & (N - 1))] - h[y * N + ((x - 1) & (N - 1))];
    const gy = h[((y + 1) & (N - 1)) * N + x] - h[((y - 1) & (N - 1)) * N + x];
    d[i * 4] = 128 - Math.max(-127, Math.min(127, gx * 62));
    d[i * 4 + 1] = 128 - Math.max(-127, Math.min(127, gy * 62));
    d[i * 4 + 2] = Math.min(255, h[i] * 120);
    d[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

const MAXB = { side: THREE.DoubleSide, forceSinglePass: true, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };

export class Glass {
  constructor() {
    this.drops = new Drops({ w: PANE.w, h: PANE.h });
    this.micro = microTexture();
    const quad = () => {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      return g;
    };
    const attr = (g, name, n, k) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    };
    this.cam = new THREE.OrthographicCamera(0, PANE.w, PANE.h, 0, -1, 1);
    // 물방울 높이
    const gd = quad();
    this.MAXD = 2400;
    this.aD = attr(gd, 'iD', this.MAXD, 4);
    this.aE = attr(gd, 'iE', this.MAXD, 4);
    this.dropMesh = new THREE.Mesh(gd, new THREE.ShaderMaterial({
      vertexShader: `attribute vec4 iD,iE; varying vec2 v; varying vec4 vE; varying float vR,vS;
        void main(){ v=position.xy*1.15; vE=iE; vR=iD.z; vS=iD.w; float L=length(iE.xy); vec2 d=L>1e-4?iE.xy/L:vec2(0.,-1.); vec2 s=vec2(-d.y,d.x);
          float st=1.+min(L*2.2,1.5); vec2 p=v*iD.z; vec2 o=s*p.x*iE.w-d*(p.y>0.?p.y*st:p.y); gl_Position=projectionMatrix*viewMatrix*vec4(iD.xy+o,0.,1.); }`,
      fragmentShader: `varying vec2 v; varying vec4 vE; varying float vR,vS;
        void main(){ float a=atan(v.y,v.x); float wob=1.+.085*sin(a*2.+vS*40.)+.05*sin(a*3.+vS*91.)+.03*sin(a*5.+vS*17.);
          vec2 q=v; if(length(vE.xy)>1e-4&&q.y>0.) q.x/=mix(1.,.55,q.y); float d=length(q)*wob; if(d>1.) discard;
          float h=pow(1.-d*d,.8)*vR*.62/.004; gl_FragColor=vE.z<.5?vec4(h,0.,0.,1.):vec4(0.,h,0.,1.); }`,
      ...MAXB,
    }));
    this.dropMesh.frustumCulled = false;
    this.dropScene = new THREE.Scene().add(this.dropMesh);
    // 지나간 자국
    const gs = quad();
    this.MAXS = 140;
    this.aS = attr(gs, 'iS', this.MAXS, 4);
    this.aT = attr(gs, 'iT', this.MAXS, 2);
    this.segMesh = new THREE.Mesh(gs, new THREE.ShaderMaterial({
      vertexShader: `attribute vec4 iS; attribute vec2 iT; varying vec2 v; varying float vL,vT;
        void main(){ vec2 a=iS.xy,b=iS.zw; vec2 d=b-a; float L=length(d); d=L>1e-6?d/L:vec2(0.,-1.); vec2 s=vec2(-d.y,d.x); float r=iT.x; vL=L/r; vT=iT.y;
          v=vec2(position.x,position.y*(L*.5+r)/r); gl_Position=projectionMatrix*viewMatrix*vec4((a+b)*.5+s*position.x*r+d*position.y*(L*.5+r),0.,1.); }`,
      fragmentShader: `varying vec2 v; varying float vL,vT; void main(){ float y=max(abs(v.y)-vL*.5,0.); float d=length(vec2(v.x,y)); float k=smoothstep(1.,.55,d); gl_FragColor=vT<.5?vec4(0.,k,0.,1.):vec4(k,0.,k,1.); }`,
      ...MAXB,
    }));
    this.segMesh.frustumCulled = false;
    this.segScene = new THREE.Scene().add(this.segMesh);
    this.keep = [hdr(1600, 871), hdr(1600, 871)];
    this.fade = new Pass(`uniform sampler2D t; uniform vec3 k; void main(){ gl_FragColor=vec4(texture2D(t,vUv).rgb*k,1.); }`, { t: { value: null }, k: { value: new THREE.Vector3(1, 1, 1) } });
    this.fogRT = hdr(900, 490);
    this.fog = new Pass(FOG, { uSize: { value: new THREE.Vector2(PANE.w, PANE.h) }, uT: { value: 0 }, uAmt: { value: 1 } });
    const px = () => ({ t: { value: null }, px: { value: new THREE.Vector2() } });
    this.motion = new Pass(MOTION, { ...px(), uT: { value: 0 } });
    this.down = new Pass(DOWN, px());
    this.bokeh = new Pass(BOKEH, { ...px(), uR: { value: 3 } });
    this.U = {
      tSharp: { value: null }, tBokeh: { value: null }, tL1: { value: null }, tL2: { value: null }, tL3: { value: null }, tL4: { value: null }, tL5: { value: null },
      tWater: { value: null }, tKeep: { value: null }, tFog: { value: this.fogRT.texture }, tMicro: { value: this.micro }, tIn: { value: null },
      uPane: { value: new THREE.Vector4(PANE.x, PANE.y, PANE.w, PANE.h) }, uRes: { value: new THREE.Vector2(1, 1) }, uCeil: { value: new THREE.Color(1, 0.95, 0.86) },
      uFocus: { value: 0.6 }, uT: { value: 0 }, uEye: { value: 0 }, uEyeP: { value: new THREE.Vector3(0, 2, -0.3) },
    };
    const P = [], G = [], I = [];
    PANES.forEach(([x, w, u], n) => {
      const b = P.length / 3;
      for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { P.push(x + i * w, PANE.y + j * PANE.h, PANE.z); G.push(u + i * w, j * PANE.h, n); }
      I.push(b, b + 1, b + 2, b, b + 2, b + 3);
    });
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    pg.setAttribute('aG', new THREE.Float32BufferAttribute(G, 3));
    pg.setIndex(I);
    this.mesh = new THREE.Mesh(pg, new THREE.ShaderMaterial({ uniforms: this.U, vertexShader: GLASS_VERT, fragmentShader: GLASS_FRAG }));
    this.mesh.frustumCulled = false;
    this.t = 0;
    this.focus = 0.6;
    this.fogAge = 0;
  }

  setSize(w, h, quality = 1) {
    for (const k of ['rtSharp', 'rtBokeh', 'rtWater']) this[k]?.dispose();
    this.levels?.forEach((l) => l.dispose());
    this.rtSharp = hdr(w, h);
    this.levels = [];
    let lw = w, lh = h;
    for (let i = 0; i < LV; i++) { lw = Math.max(4, lw / 2); lh = Math.max(4, lh / 2); this.levels.push(hdr(lw, lh)); }
    this.rtBokeh = hdr(w / 2, h / 2);
    const ww = Math.min(2048, Math.round(PANE.w * h * 1.12 * quality));
    this.rtWater = hdr(ww, (ww * PANE.h) / PANE.w);
    this.U.uRes.value.set(w, h);
    this.U.tSharp.value = this.rtSharp.texture;
    this.U.tBokeh.value = this.rtBokeh.texture;
    this.U.tWater.value = this.rtWater.texture;
    ['tL1', 'tL2', 'tL3', 'tL4', 'tL5'].forEach((k, i) => (this.U[k].value = this.levels[i].texture));
  }

  step(renderer, dt, busV, shake) {
    this.t += dt;
    const D = this.drops;
    D.update(dt, busV, shake);
    let n = 0;
    const S = this.aS.array, T = this.aT.array;
    for (const d of D.run) if (n < this.MAXS) { S.set([d.px, d.py, d.x, d.y], n * 4); T.set([Math.max(0.0017, d.r * 0.95), 0], n * 2); n++; }
    for (const d of D.inner) if (n < this.MAXS) { S.set([d.px, d.py, d.x, d.y], n * 4); T.set([d.r * (1.7 + 0.5 * d.seed), 1], n * 2); n++; }
    this.segMesh.geometry.instanceCount = n;
    this.aS.needsUpdate = this.aT.needsUpdate = true;
    const [a, b] = this.keep;
    this.fade.u.t.value = a.texture;
    this.fade.u.k.value.set(Math.exp(-dt / 70), Math.exp(-dt / 5), Math.exp(-dt / 6));
    this.fade.render(renderer, b);
    if (n) renderer.render(this.segScene, this.cam);
    this.keep = [b, a];
    this.U.tKeep.value = b.texture;
  }

  /** 앉기 전부터 비가 오고 있었던 것처럼 미리 흘려 둔다 */
  prewarm(renderer, seconds = 70) {
    const ac = renderer.autoClear;
    renderer.autoClear = false;
    for (const k of this.keep) { renderer.setRenderTarget(k); renderer.clear(); }
    const n = Math.round(seconds * 25);
    for (let i = 0; i < 16; i++) this.drops.startInner(this.drops.r() * PANE.w, this.drops.r.range(0.4, 1) * PANE.h);
    for (let i = 0; i < n; i++) this.step(renderer, 0.04, i < n * 0.6 ? 6 : 0, 0.3);
    renderer.autoClear = ac;
  }

  drawDrops(renderer) {
    const D = this.drops, A = this.aD.array, E = this.aE.array;
    let n = 0;
    const put = (d, vx, vy, type, sx) => { if (n >= this.MAXD) return; const i = n * 4; A[i] = d.x; A[i + 1] = d.y; A[i + 2] = d.r; A[i + 3] = d.seed; E[i] = vx; E[i + 1] = vy; E[i + 2] = type; E[i + 3] = sx; n++; };
    for (const d of D.still) put(d, 0, 0, 0, d.sx);
    for (const d of D.run) put(d, d.vx, d.vy || -0.001, 0, 1);
    for (const d of D.inner) put(d, 0, -0.02 - d.v * 2, 1, 1);
    this.dropMesh.geometry.instanceCount = n;
    for (const b of [this.aD, this.aE]) { b.clearUpdateRanges(); b.addUpdateRange(0, n * 4); b.needsUpdate = true; }
    renderer.setRenderTarget(this.rtWater);
    renderer.clear();
    renderer.render(this.dropScene, this.cam);
  }

  /** 창밖 그림(src)을 유리용 여러 장으로 만든다 */
  process(renderer, src, focus) {
    const { motion, down, bokeh, levels } = this;
    motion.u.t.value = src;
    motion.u.px.value.set(1 / this.rtSharp.width, 1 / this.rtSharp.height);
    motion.u.uT.value = (this.t * 60) % 64;
    motion.render(renderer, this.rtSharp);
    let s = this.rtSharp;
    for (const l of levels) {
      down.u.t.value = s.texture;
      down.u.px.value.set(1 / s.width, 1 / s.height);
      down.render(renderer, l);
      s = l;
    }
    bokeh.u.t.value = levels[0].texture;
    bokeh.u.px.value.set(1 / levels[0].width, 1 / levels[0].height);
    bokeh.u.uR.value = (0.9 + 13 * Math.pow(1 - focus, 1.35)) * (levels[0].height / 540);
    bokeh.render(renderer, this.rtBokeh);
    { const f = Math.min(1, Math.max(0, (focus - 0.22) / 0.55)); this.U.uFocus.value = f * f * (3 - 2 * f) * 0.86; }
    this.U.uT.value = this.t % 1000;
    if (this.fogAge-- <= 0) { // 습기는 아주 천천히 변한다
      this.fogAge = 12;
      this.fog.u.uT.value = this.t;
      this.fog.render(renderer, this.fogRT);
    }
  }
}

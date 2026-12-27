// 마지막 인화: 번지는 빛, 필름 느낌의 색, 입자, 가장자리 어두움
import * as THREE from 'three';
import { Pass, hdr, DOWN } from './gpu.js';

const UP = `uniform sampler2D t,b; uniform vec2 px; uniform float k;
void main(){ vec3 s=vec3(0.); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ float w=(x==0?2.:1.)*(y==0?2.:1.)/16.; s+=texture2D(t,vUv+vec2(x,y)*px).rgb*w; } gl_FragColor=vec4(texture2D(b,vUv).rgb+s*k,1.); }`;

const FINAL = `uniform sampler2D t,tB; uniform vec2 uRes; uniform float uT,uFade,uExp,uBlur,uFlash;
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 film(vec3 x){ // 부드러운 어깨와 살짝 들린 어두움
  x=max(vec3(0.),x); vec3 a=x*(x*2.51+.03), b=x*(x*2.43+.59)+.14; return clamp(a/b,0.,1.); }
void main(){
  vec2 c=vUv-.5; float r2=dot(c*vec2(uRes.x/uRes.y,1.),c*vec2(uRes.x/uRes.y,1.));
  vec2 ab=c*r2*.0032;
  vec3 s=vec3(texture2D(t,vUv+ab).r,texture2D(t,vUv).g,texture2D(t,vUv-ab).b);
  vec3 bl=texture2D(tB,vUv).rgb;
  s=mix(s,bl*.16,clamp(uBlur,0.,1.));
  s=mix(s,bl*.17,.10)+bl*.014;
  s*=uExp; s*=1.-.42*smoothstep(.12,1.05,r2);
  // 눈이 밝은 곳에서 색을 조금 잃는다
  float l=dot(s,vec3(.2126,.7152,.0722));
  s=mix(vec3(l),s,mix(.94,.80,smoothstep(1.2,8.,l)));
  s=film(s*.82);
  l=dot(s,vec3(.2126,.7152,.0722));
  s=mix(s*vec3(.90,.985,1.10)+vec3(.002,.005,.010),s*vec3(1.045,1.,.935),smoothstep(.04,.55,l));
  s=pow(s,vec3(1./2.2));
  float g=h(gl_FragCoord.xy+fract(uT*13.7)*517.)+h(gl_FragCoord.yx*1.3+fract(uT*7.1)*311.)-1.;
  s+=g*mix(.030,.012,l);
  gl_FragColor=vec4(s*uFade,1.);
}`;

export class Post {
  constructor() {
    this.down = new Pass(DOWN, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.up = new Pass(UP, { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } });
    this.final = new Pass(FINAL, { t: { value: null }, tB: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uT: { value: 0 }, uFade: { value: 1 }, uExp: { value: 0.86 }, uBlur: { value: 0 }, uFlash: { value: 0 } });
  }
  setSize(w, h) {
    this.d?.forEach((t) => t.dispose());
    this.uT?.forEach((t) => t.dispose());
    this.d = [];
    this.uT = [];
    let a = w, b = h;
    for (let i = 0; i < 6; i++) { a = Math.max(4, a / 2); b = Math.max(4, b / 2); this.d.push(hdr(a, b)); this.uT.push(hdr(a, b)); }
    this.final.u.uRes.value.set(w, h);
  }
  render(r, src, target = null) {
    let s = src;
    for (const d of this.d) {
      this.down.u.t.value = s.texture;
      this.down.u.px.value.set(1 / s.width, 1 / s.height);
      this.down.render(r, d);
      s = d;
    }
    let last = this.d[5];
    for (let i = 4; i >= 0; i--) {
      this.up.u.t.value = last.texture;
      this.up.u.b.value = this.d[i].texture;
      this.up.u.px.value.set(1 / last.width, 1 / last.height);
      this.up.render(r, this.uT[i]);
      last = this.uT[i];
    }
    this.final.u.t.value = src.texture;
    this.final.u.tB.value = last.texture;
    this.final.render(r, target);
  }
}

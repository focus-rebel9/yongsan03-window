import * as THREE from 'three';
/** 화면 전체를 한 번 칠하는 도구 */
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
export class Pass {
  constructor(frag, uniforms = {}, opts = {}) {
    this.u = uniforms;
    this.mat = new THREE.ShaderMaterial({
      uniforms, depthTest: false, depthWrite: false, ...opts,
      vertexShader: `varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader: `varying vec2 vUv;\n${frag}`,
    });
    this.scene = new THREE.Scene();
    const m = new THREE.Mesh(tri, this.mat);
    m.frustumCulled = false;
    this.scene.add(m);
  }
  render(r, target) {
    r.setRenderTarget(target);
    r.render(this.scene, cam);
  }
}
export const hdr = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, Math.round(w)), Math.max(2, Math.round(h)), { type: THREE.HalfFloatType, depthBuffer: false, ...o });

export const DOWN = `uniform sampler2D t; uniform vec2 px;
void main(){ vec3 a=texture2D(t,vUv).rgb*.25;
 for(int i=0;i<4;i++){ vec2 s=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.); a+=texture2D(t,vUv+s*px*1.0).rgb*.125; }
 a+=(texture2D(t,vUv+vec2(2.,0.)*px).rgb+texture2D(t,vUv-vec2(2.,0.)*px).rgb+texture2D(t,vUv+vec2(0.,2.)*px).rgb+texture2D(t,vUv-vec2(0.,2.)*px).rgb)*.0625;
 gl_FragColor=vec4(min(a,vec3(60.)),1.); }`;

export const BICUBIC = `
vec4 bic(sampler2D t,vec2 uv){
  vec2 sz=vec2(textureSize(t,0)); vec2 p=uv*sz-.5; vec2 f=fract(p); p-=f;
  vec2 i=1.-f, f2=f*f, f3=f2*f;
  vec2 w0=i*i*i/6., w1=(4.-6.*f2+3.*f3)/6., w2=(1.+3.*f+3.*f2-3.*f3)/6., w3=f3/6.;
  vec2 g0=w0+w1, g1=w2+w3; vec2 a=(p-.5+w1/g0)/sz, b=(p+1.5+w3/g1)/sz;
  return (texture2D(t,a)*g0.x+texture2D(t,vec2(b.x,a.y))*g1.x)*g0.y+(texture2D(t,vec2(a.x,b.y))*g0.x+texture2D(t,b)*g1.x)*g1.y;
}`;

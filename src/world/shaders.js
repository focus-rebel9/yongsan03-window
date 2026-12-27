// 창밖 세계의 빛. 모든 창밖 재질이 같은 조명 계산을 나눠 쓴다.
export const LIGHT_GLSL = /* glsl */ `
#define NL 6
#define NV 10
uniform sampler2D tStrip;
uniform vec2 uFac;      // 경계 왼쪽/오른쪽 구간의 건물 앞면 z
uniform float uBx;      // 구간 경계의 x
uniform vec4 uLamp[NL]; // 가로등 xyz, 세기
uniform vec3 uLampCol;
uniform vec4 uVP[NV];   // 차량 불빛 xyz, 방향(+1/-1)
uniform vec3 uVC[NV];
uniform vec3 uSky, uHaze, uRight, uCam;
uniform float uTime, uFog, uClip;

float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return vn(p)*.5+vn(p*2.03+7.1)*.27+vn(p*4.1+3.3)*.15+vn(p*8.3)*.08; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }

vec3 strip(float x,float row){ return texture2D(tStrip,vec2(x/128.+.5,row)).rgb; }
float facZ(float x){ return x<uBx?uFac.x:uFac.y; }

vec3 gSpec; // litBoth가 채우는 반짝임
vec3 litBoth(vec3 P,vec3 N,vec3 V,float gl){
  vec3 L=uSky*(.6+.4*N.y);
  float fz=facZ(P.x);
  float d=max(P.z-fz,0.);
  vec3 toF=normalize(vec3(0.,1.8-P.y,-d-.25));
  float ndl=clamp(dot(N,toF)*.7+.3,0.,1.);
  float row=mix(.375,.625,clamp(d/7.,0.,1.));
  L+=strip(P.x+N.x*1.2,row)*ndl*1.15/(1.+d*d*.035)*smoothstep(7.,1.2,P.y);
  // 간판이 자기 벽을 비춤
  L+=strip(P.x,.625)*.16*exp(-abs(P.y-3.0)*.75)*smoothstep(1.2,0.,d)*step(0.,N.z);
  // 도로 이쪽(버스 쪽) 가게와 버스 실내등
  L+=uRight*(.35+.65*clamp(N.z*.8+.2,0.,1.))*(.6+.4*sin(P.x*.31+uTime*.0));
  L+=vec3(.5,.48,.42)*clamp(N.z,0.,1.)*.12/(1.+pow(max(-1.2-P.z,0.),2.)*.5)*smoothstep(.2,1.6,P.y);
  float pw=mix(12.,900.,gl*gl), nm=(pw+2.)*.03; gSpec=vec3(0.);
  for(int i=0;i<NL;i++){
    vec3 l=uLamp[i].xyz-P; float r2=dot(l,l); float r=sqrt(r2); l/=r;
    float cone=pow(clamp(l.y,0.,1.),1.4);
    float nl=dot(N,l); L+=uLampCol*uLamp[i].w*clamp(nl*.85+.15,0.,1.)*cone/(1.+r2*.045);
    if(gl>.25&&nl>0.) gSpec+=uLampCol*uLamp[i].w*pow(max(dot(N,normalize(l+V)),0.),pw)*nm;
  }
  for(int i=0;i<NV;i++){
    vec3 l=uVP[i].xyz-P; float r2=dot(l,l); float r=sqrt(r2)+1e-3; l/=r;
    float fw=-l.x*uVP[i].w;
    float beam=pow(clamp(fw,0.,1.),9.)*smoothstep(.25,2.2,r);
    L+=uVC[i]*clamp(dot(N,l)*.75+.25,0.,1.)*(beam*1.4/(1.+r2*.02)+.05/(1.+r2*.8));
    if(gl>.25) gSpec+=uVC[i]*pow(max(dot(N,normalize(l+V)),0.),pw)*nm*.5/(1.+r2*.12);
  }
  gSpec*=.08;
  return L;
}
vec3 diffuseLight(vec3 P,vec3 N){ return litBoth(P,N,vec3(0.,0.,1.),0.); }

/** 반사 방향으로 보이는 거리 풍경의 근사 */
vec3 envColor(vec3 P,vec3 R){
  vec3 sky=mix(uHaze*.9,uSky*.8,clamp(R.y*1.4,0.,1.));
  vec3 c=sky;
  if(R.z<-.02){
    float fz=facZ(P.x+R.x*3.);
    float t=(fz-P.z)/R.z; vec3 H=P+R*t;
    if(t>0.){
      float far=1./(1.+t*.012);
      vec3 s=strip(H.x,.125)*.45+strip(H.x,.375)*.5;
      float shop=smoothstep(.1,.5,H.y)*smoothstep(3.7,3.1,H.y);
      float top=strip(H.x,.875).r*12.;
      float wall=step(H.y,top);
      vec2 w=vec2(H.x*.46,H.y*.36); vec2 wi=floor(w);
      float lit=step(.62,h21(wi+17.))*step(.22,fract(w.x))*step(.35,fract(w.y))*step(3.7,H.y);
      c=mix(sky,vec3(.02,.019,.02)+lit*vec3(.5,.36,.2),wall);
      c+=s*shop*far*1.1;
      if(H.y<.1) c=strip(H.x,.375)*.22;
    }
  } else if(R.z>.02){
    float t=(-1.2-P.z)/R.z; vec3 H=P+R*t;
    if(t>0.){
      float bus=step(abs(H.x+.5),4.6)*step(H.y,3.)*step(.35,H.y);
      float win=smoothstep(1.42,1.5,H.y)*smoothstep(2.42,2.34,H.y)*step(.09,fract(H.x*.66+.1));
      vec3 b=vec3(.015,.035,.016)+win*vec3(.42,.4,.35);
      vec3 rs=strip(-H.x*.8+21.,.375)*smoothstep(4.5,2.,H.y)*.8+sky*.6;
      c=mix(rs,b,bus);
    }
  }
  if(R.y<-.05){ float t=-P.y/R.y; c=mix(c,strip(P.x+R.x*t,.625)*.2+uHaze*.15,smoothstep(-.05,-.2,R.y)); }
  return c;
}

vec3 haze(vec3 c,vec3 P){
  float d=length(P-uCam);
  float f=1.-exp(-d*uFog);
  vec3 hz=uHaze+strip(P.x,.625)*.03;
  for(int i=0;i<NL;i++){ vec2 q=P.xy-uLamp[i].xy; hz+=uLampCol*uLamp[i].w*.012/(1.+dot(q,q)*.12); }
  return mix(c,hz,f);
}
`;

export const UBER_VERT = /* glsl */ `
attribute vec3 aCol; attribute vec3 aMat;
attribute vec4 iA;   // 화면에 대한 x속도, 회전/걸음 위상, 브레이크/보폭, 씨앗
attribute vec3 iTint;
uniform vec4 uWheel; // 바퀴 그림 칸의 가운데 uv, 반지름
varying vec2 vUv; varying vec3 vC; varying vec3 vN; varying vec3 vP; varying vec3 vO; varying vec4 vM; varying vec4 vA;
vec3 coat(float s){
  float k=floor(s*9.);
  if(k<1.) return vec3(.018,.018,.021); if(k<2.) return vec3(.02,.028,.06); if(k<3.) return vec3(.06,.06,.065);
  if(k<4.) return vec3(.3,.18,.085); if(k<5.) return vec3(.55,.5,.42); if(k<6.) return vec3(.03,.05,.035);
  if(k<7.) return vec3(.16,.02,.03); if(k<8.) return vec3(.17,.17,.18); return vec3(.02,.02,.024);
}
vec3 umbrella(float s){
  float k=fract(s*7.31);
  if(k<.42) return vec3(.014,.014,.017); if(k<.58) return vec3(.02,.03,.075); if(k<.68) return vec3(.05,.052,.058); if(k<.77) return vec3(.03,.07,.05);
  if(k<.85) return vec3(.30,.02,.026); if(k<.93) return vec3(.26,.20,.12); return vec3(.42,.36,.10);
}
void main(){
  vec3 p=position; vec3 n=normal; vUv=uv; float k=aMat.z;
  if(k>3.5&&k<5.5){
    float s=k<4.5?1.:-1.; float ph=iA.y;
    float a=sin(ph)*.46*s*iA.z; float hip=.9; float knee=.48;
    float bend=(.10+max(0.,cos(ph)*s)*.72)*iA.z;
    if(p.y<knee){ float w=smoothstep(knee,knee-.12,p.y); float b=-bend*w; vec2 q=vec2(p.x,p.y-knee); p.x=q.x*cos(b)-q.y*sin(b); p.y=knee+q.x*sin(b)+q.y*cos(b); p.x=mix(p.x,p.x,1.); }
    float w2=smoothstep(hip+.02,hip-.15,p.y);
    float c=cos(a*w2),sn=sin(a*w2); vec2 q=vec2(p.x,p.y-hip); p.x=q.x*c-q.y*sn; p.y=hip+q.x*sn+q.y*c;
  }
  if(k>12.5&&k<14.5){ // 흔드는 팔
    float a=-sin(iA.y)*.42*iA.z+.04; float c=cos(a),sn=sin(a); vec2 q=vec2(p.x,p.y-1.372); p.x=q.x*c-q.y*sn; p.y=1.372+q.x*sn+q.y*c;
    n=vec3(n.x*c-n.y*sn,n.x*sn+n.y*c,n.z); }
  if(k>8.5&&k<9.5){ // 걸음에 밀리는 코트 자락
    float w=smoothstep(.98,.42,p.y)*iA.z; float s=sin(iA.y);
    p.x+=w*(.12*s*clamp(p.z*7.,-1.,1.)+.03*cos(iA.y*2.)*step(p.x,0.)); }
  if(k>2.5&&k<3.5){ float c=cos(iA.y),s=sin(iA.y); vec2 q=uv-uWheel.xy; vUv=uWheel.xy+vec2(q.x*c-q.y*s,q.x*s+q.y*c); }
  vO=position;
  vC=aCol; vec3 tint=((k>8.5&&k<9.5)||(k>12.5&&k<13.5))?coat(iA.w):((k>10.5&&k<11.5)?umbrella(iA.w):((k>9.5&&k<10.5)||k>13.5?vec3(1.):iTint));
  vM=vec4(aMat,0.); vA=iA;
  vC=aCol; 
  mat3 im=mat3(instanceMatrix);
  vN=im*n;
  vec4 wp=instanceMatrix*vec4(p,1.);
  vP=wp.xyz;
  vTint=tint;
  gl_Position=projectionMatrix*viewMatrix*wp;
}`.replace('varying vec4 vA;', 'varying vec4 vA; varying vec3 vTint;');

export const UBER_FRAG = /* glsl */ `
uniform sampler2D tA,tM; uniform float uShut;
varying vec2 vUv; varying vec3 vC; varying vec3 vN; varying vec3 vP; varying vec3 vO; varying vec4 vM; varying vec4 vA; varying vec3 vTint;
${LIGHT_GLSL}
void main(){
  if(vP.y<uClip) discard;
  float k=floor(vM.z+.5);
  vec4 t=texture2D(tA,vUv); vec3 m=texture2D(tM,vUv).rgb;
  if(k==8.&&t.a<.4) discard;
  if(k==12.&&t.a<.5) discard;
  bool cloth=k==9.||k==13.||k==4.||k==5.;
  vec3 V=normalize(uCam-vP); vec3 N=normalize(vN); if(dot(N,V)<0.) N=-N;
  float gloss=clamp(vM.y*mix(.55,1.,m.g)*(m.g<.02?1.:1.),0.,1.); gloss*=smoothstep(0.,.9,m.g+.62);
  vec3 alb=t.rgb*vC*mix(vec3(1.),vTint,m.b);
  if(k==12.&&t.a<.999) alb*=.3; // 창 고무
  if(cloth){ // 옷 주름과 올
    vec3 T=normalize(cross(vec3(0.,1.,0.),N)+1e-4),B=cross(N,T); float st=k==4.||k==5.?3.:vM.x;
    vec2 u=vec2(vO.x*9.+vO.z*13.,vO.y*7.); float e=.12;
    vec2 g=vec2(vn(u+vec2(e,0.))-vn(u-vec2(e,0.)),vn(u+vec2(0.,e))-vn(u-vec2(0.,e)));
    u=u*3.1+5.; g+=.5*vec2(vn(u+vec2(e,0.))-vn(u-vec2(e,0.)),vn(u+vec2(0.,e))-vn(u-vec2(0.,e)));
    float amp=st<.5?1.5:(st<1.5?1.1:(st<2.5?2.4:1.7));
    N=normalize(N-(T*g.x+B*g.y)*amp);
    if(st>.5&&st<1.5){ float q=fract(vO.y/.088); N=normalize(N+B*cos(q*3.14159)*sign(q-.0)*.42*(1.-smoothstep(.0,.0,q))); alb*=.62+.38*smoothstep(0.,.16,min(q,1.-q)); }
    if(st<.5) alb*=.82+.36*vn(vO.xy*330.)*vn(vO.zy*290.+3.);
    if(st>2.5) alb*=.85+.25*vn(vO.xy*260.);
  }
  if(k==17.){ float sN=vn(vec2(atan(vO.z,vO.x)*46.,vO.y*9.)); alb*=.5+.9*sN; N=normalize(N+vec3(sN-.5,0.,vn(vec2(atan(vO.z,vO.x)*70.,vO.y*7.))-.5)*.55); }
  // 젖은 표면의 잔 물방울
  if(gloss>.6&&!cloth&&k!=17.&&k!=15.){ vec2 q=(abs(N.z)>.5?vO.xy:vO.xz)*70.; vec2 b=h22(floor(q))-.5; vec2 f=fract(q)-.5-b*.5; float w=smoothstep(.3,.1,length(f))*step(.45,h21(floor(q)+3.)); N=normalize(N+vec3(f.x,f.y,0.)*w*1.1); }
  vec3 L=litBoth(vP,N,V,gloss);
  float wet=mix(1.,.72,smoothstep(.3,.8,gloss));
  vec3 c=alb*L*wet;
  float F=.035+.965*pow(1.-max(dot(N,V),0.),5.);
  float refl=F*mix(.12,1.25,gloss*gloss);
  vec3 env=envColor(vP,reflect(-V,N));
  if(k==12.&&m.b>.5){ // 도장: 반사가 색을 띠는 층 + 맑은 겉칠
    float fl=.82+.36*h21(floor(vO.xy*420.)+floor(vO.z*420.)); c=alb*L*.50*fl+env*mix(vec3(.05),alb,.7)*.95; }
  if(k==16.||k==14.) c+=alb*vec3(.55,.16,.09)*L*.35*pow(1.-max(dot(N,V),0.),1.5); // 살갗의 붉은 투과광
  if(k==15.){ // 어두운 차 안: 바깥빛 조금, 계기판 불빛
    vec3 dp=vec3(.62,1.0,-.3)-vO; float d2=dot(dp,dp); c=alb*(L*.30+vec3(.10,.17,.24)*clamp(dot(N,normalize(dp))*.7+.3,0.,1.)/(.25+d2*2.2)); env*=.12; }
  c=c*(1.-F*gloss)+env*refl+gSpec*gloss*gloss*(k==15.?.15:1.);
  // 스스로 빛나는 것
  float e=vM.x*m.r;
  if(k==9.||k==13.) e=0.;
  if(k==12.) e*=(vUv.x>0.?1.:1.)*(1.+vA.z*step(.6,t.r)*step(t.g,.4)*1.6);
  if(k==1.) e*=.42+vA.z*1.5;
  if(k==7.){ float s=h21(floor(vO.xy*17.)+vA.w*31.); e*=.35+.9*smoothstep(-.2,.6,sin(uTime*(1.1+s*1.3)+s*40.)); }
  if(k==10.){ // 불 켜진 버스 안
    vec3 li=vec3(1.,.97,.88)*(.10+.62*clamp(N.y*.75+.35,0.,1.)+.20*clamp(N.z*.6+.4,0.,1.));
    c=t.rgb*vC*li*vM.x; }
  else c+=t.rgb*vC*e;
  c=haze(c,vP);
  if(k==19.) c*=max(0.,dot(normalize(vN),V)); // 화면은 앞에서만 보인다
  vec3 pv=(viewMatrix*vec4(vP,1.)).xyz; vec3 vv=mat3(viewMatrix)*vec3(vA.x,0.,0.); float depth=max(.3,-pv.z);
  gl_FragColor=vec4(c,(vv.x/depth+pv.x*vv.z/(depth*depth))*uShut*projectionMatrix[0][0]*.5);
}`.replace('uniform sampler2D tA,tM;', 'uniform sampler2D tA,tM; uniform mat4 projectionMatrix;');

export const GLASS_FRAG_OUT = /* glsl */ `
uniform sampler2D tA; 
varying vec2 vUv; varying vec3 vC; varying vec3 vN; varying vec3 vP; varying vec3 vO; varying vec4 vM; varying vec4 vA; varying vec3 vTint;
${LIGHT_GLSL}
void main(){
  if(vP.y<uClip) discard;
  float k=floor(vM.z+.5);
  if(k==12.&&texture2D(tA,vUv).a>=.5) discard;
  vec3 V=normalize(uCam-vP), N=normalize(vN); if(dot(N,V)<0.) N=-N;
  // 유리에 맺힌 빗방울과 흘러내린 줄기
  vec2 q=abs(N.y)>.75?vO.xz:vO.xy; vec3 Ns=N; float bead=0.;
  for(int j=0;j<2;j++){ vec2 u=q*(j==0?62.:118.)+float(j)*7.; vec2 id=floor(u); vec2 rn=h22(id+vA.w*17.); vec2 f=fract(u)-.5-(rn-.5)*.5; float rr=.16+.24*rn.y; float d=length(f)/rr; float w=step(d,1.)*step(.42,h21(id+9.)); Ns+=vec3(f.x,f.y,0.)/rr*w*(.75-float(j)*.2); bead=max(bead,w*(1.-d*d)); }
  float run=smoothstep(.72,.8,vn(vec2(q.x*34.,q.y*2.2+3.)))*smoothstep(.35,.6,vn(vec2(q.x*9.,q.y*5.)));
  Ns=normalize(Ns+vec3((vn(vec2(q.x*70.,q.y*4.))-.5)*run*1.4,0.,0.));
  float F=.045+.955*pow(1.-max(dot(N,V),0.),5.);
  vec3 env=envColor(vP,reflect(-V,Ns)); vec3 LG=litBoth(vP,Ns,V,.93);
  vec3 c=env*(F*1.15+bead*.16+run*.05)+gSpec*.8;
  float T;
  if(k==6.){ float e=1.-abs(dot(N,V)); T=.80-.55*e*e; vec3 L=LG; c+=L*(.035+.13*e*e)+L*bead*.12; }
  else if(k==18.){ // 버스 창: 아래쪽부터 김이 서린다
    float fg=smoothstep(.62,.12,fract(0.)+(vO.y-1.45)*.62+.35*(vn(vO.xy*2.1+vA.w*9.)-.5)); T=mix(.92,.66,fg); c+=vec3(.42,.40,.35)*fg*.11*step(1.2,vO.y); }
  else { float fg=smoothstep(.60,.80,vn(vO.xz*1.7+vA.w*13.)+.28*(1.-smoothstep(.9,1.25,vO.y))); T=mix(.60,.44,fg); c+=LG*fg*.035; }
  T*=1.-F; T*=1.-bead*.35;
  float d=length(vP-uCam); float f=1.-exp(-d*uFog); c=mix(c,haze(c,vP),1.)*(1.-f*.3);
  gl_FragColor=vec4(c,T);
}`;

export const ROAD_VERT = /* glsl */ `
varying vec3 vP; void main(){ vP=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;

export const ROAD_FRAG = /* glsl */ `
uniform sampler2D tRefl; uniform vec2 uRes; uniform float uS,uV,uShut; uniform vec2 uZt; uniform mat4 projectionMatrix;
varying vec3 vP;
${LIGHT_GLSL}
float line(float z,float c,float w){ return smoothstep(w*.5+.012,w*.5-.012,abs(z-c)); }
vec2 rings(vec2 p){ // 빗방울 파문
  vec2 n=vec2(0.);
  for(int j=0;j<2;j++){ vec2 q=p*(j==0?3.1:4.7)+float(j)*11.3; vec2 id=floor(q); vec2 rnd=h22(id+float(j)*5.); float t=fract(uTime*(.9+rnd.x*.5)+rnd.y);
    vec2 d=fract(q)-.5-(rnd-.5)*.5; float r=length(d); float ring=sin((r-t*.42)*60.)*smoothstep(.05,0.,abs(r-t*.42))*(1.-t); n+=d/(r+1e-3)*ring; }
  return n;
}
void main(){
  vec3 P=vP; float sx=P.x+uS; float zt=P.x<uBx?uZt.x:uZt.y; float jd=abs(P.x-uBx);
  vec2 q=vec2(sx,P.z);
  float n1=fbm(q*vec2(.22,.6)), n2=vn(q*38.), n3=vn(q*vec2(9.,11.));
  vec3 alb=vec3(.034,.035,.038)*(.75+.5*n3)*(.7+.6*n2);
  // 때운 자국과 균열
  float patchy=smoothstep(.62,.66,vn(q*vec2(.16,.45)+9.)); alb*=1.-.35*patchy;
  float yel=0.,wh=0.; float wear=.55+.45*smoothstep(.2,.55,fbm(q*2.3));
  if(jd>13.){
    if(zt<.5){ yel=line(P.z,-1.52,.1)+line(P.z,-1.78,.1)+line(P.z,-4.5,.1)*step(.35,fract(sx/6.)); }
    else {
      yel=line(P.z,-11.05,.13)+line(P.z,-13.85,.13);
      float dash=step(fract(sx/8.),.4);
      wh=(line(P.z,-1.55,.13)+line(P.z,-4.65,.13)+line(P.z,-7.75,.13)+line(P.z,-16.95,.13)+line(P.z,-20.05,.13)+line(P.z,-23.1,.13))*dash;
    }
  } else if(jd>8.5&&jd<12.) wh=step(.5,fract(P.z/.95));
  else if(jd>12.5&&jd<13.) wh=1.;
  alb=mix(alb,vec3(.55,.36,.03),clamp(yel,0.,1.)*wear); alb=mix(alb,vec3(.55),clamp(wh,0.,1.)*wear);
  float lane=zt<.5?abs(abs(P.z+3.15)-.78):abs(abs(mod(P.z+1.55,3.1)-1.55)-.78);
  float rut=smoothstep(.42,.0,lane)*(zt<.5&&P.z>-1.6?.4:1.);
  float gutter=smoothstep(.7,0.,zt<.5?P.z+4.75:P.z+25.6);
  float pud=clamp(smoothstep(.44,.66,n1+rut*.13+gutter*.25),0.,1.);
  vec3 V=normalize(uCam-P); float dist=length(uCam-P);
  vec2 rp=rings(q)*smoothstep(22.,4.,dist)*mix(.25,1.,pud);
  vec2 mn=(vec2(vn(q*31.),vn(q*31.+40.))-.5)*mix(.55,.05,pud)*smoothstep(30.,3.,dist)+(vec2(vn(q*2.6),vn(q*2.6+9.))-.5)*.10;
  vec3 N=normalize(vec3(mn.x+rp.x*.12,1.,mn.y+rp.y*.12));
  vec3 L=litBoth(P,N,V,mix(.35,.8,pud));
  vec3 c=alb*L;
  vec2 uv=gl_FragCoord.xy/uRes;
  float rough=mix(.115,.02,pud);
  float j=ign(gl_FragCoord.xy+fract(uTime*7.13)*61.);
  vec3 r=vec3(0.); float ws=0.;
  for(int i=0;i<11;i++){
    float t=((float(i)+j)/11.)*2.-1.; float w=exp(-t*t*2.2);
    vec2 o=vec2(mn.x*.055+rp.x*.012+t*rough*.055*sin(float(i)*2.4),t*rough+(mn.y+rp.y*.35)*.03);
    r+=min(texture2D(tRefl,uv+o).rgb,vec3(14.))*w; ws+=w;
  }
  r/=ws;
  float cs=max(dot(V,vec3(0.,1.,0.)),0.);
  float F=.03+.97*pow(1.-cs,4.2);
  c=c*(1.-F)+r*(F*1.15+.045)*mix(.62,1.25,pud);
  c+=gSpec*.5;
  c=haze(c,P);
  vec3 pv=(viewMatrix*vec4(P,1.)).xyz; vec3 vv=mat3(viewMatrix)*vec3(-uV,0.,0.); float depth=max(.3,-pv.z);
  gl_FragColor=vec4(c,(vv.x/depth+pv.x*vv.z/(depth*depth))*uShut*projectionMatrix[0][0]*.5);
}`;

export const SKY_FRAG = /* glsl */ `
varying vec3 vP; uniform sampler2D tHill; uniform float uS2,uHillY,uV,uShut; uniform vec3 uSky,uHaze; uniform float uHillK;
void main(){
  vec3 d=normalize(vP);
  float el=d.y/max(.2,-d.z);
  vec3 c=mix(uHaze*1.25,uSky*.85,smoothstep(0.,.75,el));
  float az=d.x/max(.2,-d.z);
  vec2 uv=vec2(az*.42+uS2,(el-uHillY)*2.3);
  if(uv.y>0.&&uv.y<1.){ vec4 h=texture2D(tHill,uv); vec3 hc=h.rgb*h.rgb*3.2; c=mix(c,mix(hc,uHaze,.32),h.a*uHillK); }
  else if(uv.y<=0.) c=uHaze*.6;
  gl_FragColor=vec4(c,0.);
}`;

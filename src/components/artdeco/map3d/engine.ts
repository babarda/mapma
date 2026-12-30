// 3D view of the art deco district. The light of the sky is baked in the files
// (review/art_deco_map_2026-12-27/3d), the sun and its shadows are drawn here.
// Units are metres, x east, y north, z up. Files: public/art-deco/map/.
import * as THREE from "three";
import { MapControls } from "three/examples/jsm/controls/MapControls.js";

export interface EngineItem {
  k: string;
  /** Footprint rings, decimetres: [x0, y0, x1, y1, ...]. */
  foot: number[][];
  c: [number, number];
  top: number;
  /** Height of the scaffolding, when a tower rises above the building. */
  body?: number;
  page: boolean;
}
export interface EngineLabel {
  id: string;
  el: HTMLElement;
  at: [number, number, number];
  prio: number;
  /** Street name: second point, the text follows the line. */
  to?: [number, number, number];
  /** Shown only when the camera is nearer than this. */
  near?: number;
  /** First place tried round the point (see SLOTS). */
  slot?: number;
  /** Shown only when the camera is further than this. */
  from?: number;
  stem?: boolean;
  /** Name of the quarter, or of a place round it: never written over the quarter. */
  clear?: "quarter" | "place";
  /** Told to onAway when the point is out of the screen. */
  far?: boolean;
}
export interface View {
  x: number;
  y: number;
  z?: number;
  az: number;
  el: number;
  dist: number;
}
export interface Stage {
  /** 0 = empty plot, 1 = built to the top. */
  built: number;
  /** Light in the windows and on the facade, 0 to 1. */
  lit: number;
}
export interface EngineOptions {
  canvas: HTMLCanvasElement;
  stems?: SVGPathElement | null;
  base: string;
  items: EngineItem[];
  night?: boolean;
  lite?: boolean;
  view: View;
  onProgress?: (p: number) => void;
  onReady?: () => void;
  onPick?: (k: string | null) => void;
  onHover?: (k: string | null) => void;
  /** Labels with `far` that left the screen: "id:arrow" joined by commas. */
  onAway?: (list: string) => void;
}

const CENTER = new THREE.Vector2(-50, -60);
/** Square covered by the map of the distance to the edge of the quarter. */
const ZONE = { x: -50, y: -60, size: 3600, n: 256 };
const PALETTE =
  "e6d6b6 ebe2cd f0e9d8 33454a 7f8f7c 3c4440 cfc6b2 2c6b50 3b8a88 a5352b cdb993 2f3a39 3b7a58 93a19b 7a5236 a9c3bd e9e2d0 a8654c".split(" ");
/** Colours read on the photographs of the documented buildings, by material. */
const TONES: Record<string, string> = {
  "rialto": "0:efece6 1:f2efe9 2:f2efe9 4:3f5f7d 5:33383a 9:8c2a22 10:c9a468 16:f2efe9 17:c9a24a",
  "imcama": "0:e6d3a3 1:ecdfbb 2:ecdfbb 5:2b2d2c 10:8f7350 16:ecdfbb 17:b98245",
  "glaoui": "0:d9cfbd 1:e2dacb 2:e2dacb 4:8f8c82 10:cbbfa8 13:ddd3c0 16:e2dacb 17:7b4b3a",
  "assayag": "0:e9dfca 1:efe8da 2:efe8da 4:8a6a52 5:3a3632 10:b9ad97 14:4a3a30 15:574436 16:efe8da 17:a98a45",
  "sacre-coeur": "0:efebe2 1:f3f0e8 2:f3f0e8 10:e4dfd3 13:e9e4d8 16:f3f0e8",
  "bendahan": "0:eae3d3 1:f0ebdf 2:f0ebdf 4:cfc8b8 5:2b2e33 10:d9d0bd 16:f0ebdf",
  "moretti-milone": "0:efe3c4 1:f3ead2 2:f3ead2 4:b9ab8a 5:3a3a38 10:d8c9a4 16:f3ead2",
  "maret": "0:cfc3ab 1:d6ccb6 2:d6ccb6 4:d9d5c8 5:2f2b28 7:2f7a66 8:5aa898 10:8f8371 14:4a3226 16:d6ccb6",
  "vox": "0:f1eee6 1:f4f1ea 2:f4f1ea 5:33302d 9:a02a20 10:b7ac98 14:46352a 16:f4f1ea 17:c9b78c",
  "levy-bendayan": "0:e8d9ab 1:efe4c2 2:efe4c2 4:7d5a3a 5:33322f 10:8a6a48 14:4b3524 15:5b6a66 16:efe4c2",
};
const lin = (h: string) =>
  new THREE.Vector3(...[0, 2, 4].map((i) => Math.pow((parseInt(h.slice(i, i + 2), 16) / 255 + 0.055) / 1.055, 2.4)));

const COMMON = /* glsl */ `
uniform vec3 uSunDir,uSunCol,uSky,uHor,uBg,uCam;uniform float uNight,uTexel;uniform mat4 uShadowM;uniform highp sampler2DShadow uShadow;
uniform mat4 uShadowM2;uniform highp sampler2DShadow uShadow2;uniform float uTexel2,uWide,uFar;uniform sampler2D uZone;uniform vec4 uBox;uniform vec3 uPale,uWarm;
varying vec3 vW;varying vec3 vN;
float shadowCity(vec3 n){
  if(uWide<.01)return 1.;
  vec4 p=uShadowM2*vec4(vW+n*uTexel2*1.4+uSunDir*uTexel2*.8,1.);vec3 q=p.xyz*.5+.5;
  if(q.x<0.||q.y<0.||q.x>1.||q.y>1.||q.z>1.)return 1.;
  float s=0.,r=.75/float(textureSize(uShadow2,0).x);
  for(int i=0;i<4;i++)s+=textureLod(uShadow2,vec3(q.xy+vec2(i<2?-r:r,(i&1)==0?-r:r),q.z),0.);
  return mix(1.,s*.25,uWide);}
float shadowAt(vec3 n){
  vec4 p=uShadowM*vec4(vW+n*uTexel*1.6+uSunDir*uTexel*.8,1.);vec3 q=p.xyz*.5+.5;
  if(q.x<0.||q.y<0.||q.x>1.||q.y>1.||q.z>1.)return shadowCity(n);
  float s=0.,r=1.15/float(textureSize(uShadow,0).x);
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)s+=textureLod(uShadow,vec3(q.xy+vec2(float(i),float(j))*r,q.z),0.);
  return s/9.;}
vec3 light(vec3 c,vec3 n,float ao,float sh){
  float g=max(dot(n,uSunDir),0.);vec3 a=mix(uHor*vec3(1.,.9,.76),mix(uHor,uSky,.35+.4*n.z),smoothstep(.1,.9,ao));
  return c*(a*ao+uSunCol*g*sh);}
vec3 tone(vec3 c){c*=.62;c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);return pow(c,vec3(1./2.2));}
vec3 edge(vec3 o){float d=distance(vW.xy,vec2(${CENTER.x.toFixed(1)},${CENTER.y.toFixed(1)}));vec2 e=min(vW.xy-uBox.xy,uBox.zw-vW.xy);
  return mix(o,uBg,mix(smoothstep(850.,1070.,d),1.-smoothstep(0.,1500.,min(e.x,e.y)),uWide));}
// the quarter keeps its colours, everything round it turns grey; the more so from afar
float soft=.42;
vec4 done(vec3 c){vec3 o=tone(c);float z=texture2D(uZone,(vW.xy-vec2(${ZONE.x},${ZONE.y}))/${ZONE.size.toFixed(1)}+.5).r;
  float away=smoothstep(-8.,70.,z)*uWide;vec3 g=mix(vec3(dot(o,vec3(.3,.59,.11))),uPale,soft);
  o=mix(o,g,away*mix(.6,.95,uFar));o=mix(o,o*uWarm,(1.-away)*uFar*uWide);return vec4(edge(o),1.);}
float hash(float n){return fract(sin(n*12.9898)*43758.5453);}
float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1.,0.,0.)),f.x),mix(h3(i+vec3(0.,1.,0.)),h3(i+vec3(1.,1.,0.)),f.x),f.y),mix(mix(h3(i+vec3(0.,0.,1.)),h3(i+vec3(1.,0.,1.)),f.x),mix(h3(i+vec3(0.,1.,1.)),h3(i+vec3(1.,1.,1.)),f.x),f.y),f.z);}
/** Thin lines every d metres, w wide; they fade out before they shimmer. */
float lines(float x,float d,float w){float f=fwidth(x)/d,q=abs(fract(x/d)-.5)*2.;return (1.-smoothstep(w/d-f*2.,w/d+f*2.,1.-q))*clamp(1.5-f*3.5,0.,1.);}
`;

const LM_VERT = /* glsl */ `
attribute vec4 aux;uniform vec3 uPal[18];varying vec3 vW;varying vec3 vN;varying float vAo;flat varying int vMat;flat varying float vSeed;flat varying vec3 vCol;
void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);vMat=int(aux.x+.5);vSeed=aux.y;vAo=aux.z/255.*1.12;vCol=uPal[vMat]*(1.+(aux.y/255.-.5)*.07);gl_Position=projectionMatrix*viewMatrix*w;}`;

const LM_FRAG = /* glsl */ `
${COMMON}
varying float vAo;flat varying int vMat;flat varying float vSeed;flat varying vec3 vCol;
uniform float uClip,uLit,uHi,uFade,uTop,uMark;uniform vec3 uGold,uCity,uMarkC;
void main(){
  if(vW.z>uClip)discard;
  vec3 n=normalize(vN),v=normalize(uCam-vW);if(!gl_FrontFacing)n=-n;
  vec3 c=mix(vCol,uCity,uFade);float sh=shadowAt(n);bool glass=vMat==3||vMat==15;vec3 o;
  if(glass){
    float f=.1+.9*pow(1.-max(dot(n,v),0.),4.);vec3 r=reflect(-v,n);vec3 sky=mix(uHor,uSky,clamp(r.z*1.3,0.,1.));
    float curtain=hash(vSeed+3.)>.72?1.:0.;vec3 b=mix(c,vec3(.42,.39,.33),curtain*.55);
    o=light(b,n,vAo,sh)+sky*f*.55*vAo+uSunCol*pow(max(dot(r,uSunDir),0.),180.)*sh*2.;
    if(uFade>.01)o=mix(o,light(uCity*.62,n,vAo,sh),uFade);
    float on=step(hash(vSeed+11.),.68);o+=uLit*on*mix(vec3(1.9,1.02,.36),vec3(1.7,1.25,.7),hash(vSeed+5.))*(.55+.6*hash(vSeed+7.));
  }else{
    vec3 T=normalize(vec3(-n.y,n.x,1e-4));float hx=dot(vW,T);
    if(vMat==4)c*=1.-.34*lines(vW.z,.11,.05);
    else if(vMat==10&&abs(n.z)<.5){float row=floor(vW.z/.46);c*=(1.-.26*max(lines(vW.z,.46,.03),lines(hx+row*.43,.86,.03)))*(.94+.12*hash(row*17.+floor((hx+row*.43)/.86)));}
    else if(vMat==12)c*=1.-.3*lines(hx,.24,.07);
    if(vMat<3||vMat==16)c*=.955+.075*noise(vec3(hx*.8,n.z>.6?vW.x*.8:vW.z*.18,vSeed*40.));
    o=light(c,n,vAo,sh);
    float up=exp(-max(vW.z-5.,0.)/(uTop*.75))*(.35+.65*abs(n.x*.55+n.y*.83));
    o+=uLit*c*vec3(1.5,.88,.38)*(n.z>.6?.2:.24+.9*up)*(.3+.7*vAo);
    if(vMat==11)o+=uLit*vec3(1.5,.86,.32)*.55*step(.35,hash(vSeed+2.));
  }
  o=mix(o,light(uMarkC,n,vAo,sh),uMark*(1.-uFade));
  o*=1.+uHi*.22;
  float e=smoothstep(uClip-.9,uClip,vW.z)*step(uClip,uTop-.05);o+=uGold*e*1.6;
  gl_FragColor=done(o);}`;

const CITY_VERT = /* glsl */ `
attribute vec4 wall;varying vec3 vW;varying vec3 vN;varying float vAo;varying vec2 vUv2;flat varying vec2 vWall;
void main(){vW=position;vN=normal;vAo=wall.x*1.12;vUv2=vec2(wall.y,position.z);vWall=vec2(wall.z,wall.w);gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`;

// Façades of the ordinary houses, drawn on flat walls: openings set back in the wall, balconies and cornices that
// stand out and cast their shadow, shops on the street. Sizes in metres. One of four façade types per house.
const CITY_FRAG = /* glsl */ `
${COMMON}
varying float vAo;varying vec2 vUv2;flat varying vec2 vWall;uniform vec3 uCity,uRoof;
float K,Wb,Nf,Fh,Td,Ty;vec2 fw;
float band(float x,float a,float b,float w){return smoothstep(a-w,a+w,x)-smoothstep(b-w,b+w,x);}
float bx(vec2 p,vec4 b){return band(p.x,b.x,b.z,fw.x)*band(p.y,b.y,b.w,fw.y);}
vec2 cell(vec2 g){return vec2(clamp(floor((g.x-.5)/Wb),0.,K-1.),clamp(floor((g.y-4.4)/Fh),0.,Nf-1.));}
vec2 at(vec2 g,vec2 id){return vec2(g.x-.5-(id.x+.5)*Wb,g.y-4.4-id.y*Fh);}
float inside(vec2 g){return step(.5,g.x)*step(g.x,.5+K*Wb)*step(4.4,g.y);}
float balc(vec2 g){
  if(g.x<.5||g.x>.5+K*Wb||g.y<4.1)return 0.;
  vec2 id=cell(g+vec2(0.,.2)),p=at(g,id);float has,b;
  if(Ty<1.){has=step(.5,fract(id.x*.5+Td*3.))*step(id.y,Nf-1.5);b=Wb*.5-.42;}
  else if(Ty<2.){has=step(1.,id.x)*step(id.x,K-2.)*step(.5,hash(Td*31.+floor(id.y*.5)));b=Wb;}
  else if(Ty<3.){has=step(hash(id.x*5.+Td*71.),.22);b=Wb*.5-.55;}
  else {has=0.;b=1.;}
  return has*bx(p,vec4(-b,-.14,b,.9));}
void main(){
  vec3 n=normalize(vN);bool top=n.z>.5;float sh=shadowAt(n),hgt=floor(vWall.y)*.1;Td=fract(vWall.y);
  float hue=hash(Td*53.+hgt),val=hash(Td*17.+hgt*3.);
  vec3 base=(top?uRoof:uCity);base*=mix(vec3(.985,1.,1.02),vec3(1.075,1.01,.89),hue*hue)*(.9+.17*val);
  float ao=vAo;vec3 add=vec3(0.);
  float grime=noise(vec3(vUv2.x*.9+Td*90.,vUv2.y*.16,Td*40.));
  if(top){
    float s1=noise(vec3(vW.xy*.35,1.))*.6+noise(vec3(vW.xy*1.7,4.))*.4;base*=.93+.13*s1;
    // small things on the terraces: tanks, vents, skylights, each with its shade
    float px=fwidth(vW.x)+fwidth(vW.y),nr=1.-smoothstep(.35,1.1,px);
    if(nr>.01){float an=Td*6.28;mat2 m=mat2(cos(an),sin(an),-sin(an),cos(an));vec2 r=m*vW.xy,sd=m*uSunDir.xy/max(uSunDir.z,.3);
      vec2 ce=floor(r/6.5);float h1=hash(ce.x*7.3+ce.y*3.1+Td*61.),h2=hash(ce.x*3.7+ce.y*9.1+Td*23.);
      if(h1>.58){vec2 o=(vec2(h2,hash(h1*91.))-.5)*2.4,hs=mix(vec2(.42,.42),vec2(1.1,.7),step(.6,h2)),l=r-(ce+.5)*6.5-o;float t=.6+.7*h2,e=px*.5+.02;
        float b=band(l.x,-hs.x,hs.x,e)*band(l.y,-hs.y,hs.y,e),d=0.;for(int i=1;i<5;i++){vec2 k=l+sd*t*float(i)*.25;d=max(d,band(k.x,-hs.x,hs.x,e)*band(k.y,-hs.y,hs.y,e));}
        base*=1.-.5*d*(1.-b)*nr*sh;base=mix(base,h2>.6?vec3(.20,.25,.27):base*1.22,b*nr);}}
  }else base*=.955+.08*grime;
  vec3 c=base;
  if(!top&&vWall.x>4.&&hgt>5.){
    float L=vWall.x;K=floor((L-1.)/3.3);Wb=(L-1.)/K;Nf=max(1.,floor((hgt-5.)/3.2));Fh=(hgt-5.05)/Nf;Ty=floor(hash(Td*7.+.3)*4.);
    vec2 g=vUv2;vec2 px=max(fwidth(g),vec2(1e-4));fw=px*.7+.012;
    float far=1.-smoothstep(.5,1.7,max(px.x,px.y));
    vec3 dark=vec3(.055,.07,.075),avg=base*mix(.80,.74,step(3.,Ty));
    if(g.y<4.1)avg=base*.52;
    if(far>.01){
      vec3 T=vec3(-n.y,n.x,0.),V=normalize(uCam-vW);float vn=max(dot(V,n),.12),sn=max(dot(uSunDir,n),.1);
      vec2 sv=clamp(vec2(dot(V,T),V.z)/vn,-2.2,2.2),ss=clamp(vec2(dot(uSunDir,T),uSunDir.z)/sn,-3.,3.);
      float lit=1.,gl=0.;vec3 R=reflect(-V,n);
      // cornices: over the shops and under the roof
      vec2 cf=vec2(g.y+sv.y*.38,g.y+sv.y*.3);float corn=max(band(cf.x,4.06,4.36,fw.y),band(cf.y,hgt-.95,hgt-.72,fw.y));
      lit*=1.-max(band(g.y+ss.y*.2,4.06,4.36,fw.y),band(g.y+ss.y*.36,4.06,4.36,fw.y))*.95;
      lit*=1.-max(band(g.y+ss.y*.15,hgt-.95,hgt-.72,fw.y),band(g.y+ss.y*.3,hgt-.95,hgt-.72,fw.y))*.95;
      if(g.y<4.1){
        // shops
        float id=clamp(floor((g.x-.5)/Wb),0.,K-1.),x=g.x-.5-(id+.5)*Wb,h=hash(id*3.7+Td*113.);vec4 o=vec4(-Wb*.5+.32,.12,Wb*.5-.32,3.2);
        float m=bx(vec2(x,g.y),o);vec2 q=vec2(x,g.y)-sv*.4;float in_=bx(q,o);
        float shut=step(.62,h);vec3 sc=mix(vec3(.40,.42,.40),vec3(.30,.35,.32),hash(h*9.))*(.86+.14*sin(q.y*42.)*clamp(1.4-px.y*14.,0.,1.));
        float fr=max(1.-band(q.y,.75,2.55,fw.y),1.-band(abs(q.x),.03,9.,fw.x));
        vec3 w=mix(mix(dark,vec3(.17,.17,.155),fr*.75),sc,shut);
        c=mix(c,mix(base*.55,w,in_),m);gl=m*in_*(1.-shut)*(1.-fr);
        lit*=mix(1.,bx(q+ss*.4,o),m);
        float aw=step(hash(id*1.7+Td*57.),.34);
        if(aw>.5){vec4 b=vec4(o.x-.1,2.35,o.z+.1,3.15);vec2 a=vec2(x,g.y)+sv*1.1,a2=vec2(x,g.y)+sv*.5;float f=max(bx(a,vec4(b.x,2.35,b.z,2.62)),bx(a2,vec4(b.x,2.6,b.z,3.)));
          vec3 ac=mix(vec3(.42,.50,.42),vec3(.62,.44,.30),step(.5,hash(Td*201.)));ac=mix(ac,vec3(.72,.70,.62),step(.5,fract(x*1.6))*clamp(1.4-px.x*2.4,0.,1.));
          c=mix(c,ac,f);gl*=1.-f;lit=mix(lit*(1.-max(bx(vec2(x,g.y)+ss*.55,b),bx(vec2(x,g.y)+ss*1.05,b))),1.,f);}
      }else{
        vec2 id=cell(g),p=at(g,id);float s=hash(id.x*7.+id.y*31.+Td*97.),dep=.24;vec4 o;
        if(Ty<1.)o=vec4(-.56,.12,.56,2.45);else if(Ty<2.)o=vec4(-1.12,.95,1.12,2.42);else if(Ty<3.)o=vec4(-.62,.92,.62,2.38);else{o=vec4(-Wb*.5+.3,.02,Wb*.5-.3,2.62);dep=1.05;}
        o.w=min(o.w,Fh-.5);if(Ty>=3.&&mod(id.x+floor(Td*9.),3.)<1.){o=vec4(-.6,.95,.6,min(2.4,Fh-.5));dep=.24;}
        float in0=inside(g),m=bx(p,o)*in0;vec2 q=p-sv*dep;float in_=bx(q,o);
        if(dep>1.){
          // loggia: a parapet in front, the window at the back
          float par=band(p.y,-.05,.92,fw.y);vec4 w=vec4(-.95,.1,.95,2.25);float win=bx(q,w);
          vec3 back=mix(base*.86,mix(dark,vec3(.36,.33,.27),step(.6,s)*.8),win);c=mix(c,mix(base*.62,back,in_),m*(1.-par));gl=m*(1.-par)*in_*win*step(s,.6);
          lit*=mix(1.,bx(q+ss*dep,o),m*(1.-par));ao*=mix(1.,.62,m*(1.-par));
        }else{
          float fr=max(1.-bx(q,vec4(o.x+.07,o.y+.07,o.z-.07,o.w-.07)),max(1.-smoothstep(.02,.035+fw.x,abs(q.x)),band(q.y,o.w-.62,o.w-.56,fw.y)));
          float blind=o.w-(o.w-o.y)*(s>.8?1.:s>.45?.42*fract(s*13.):0.);float bl=smoothstep(blind-fw.y,blind+fw.y,q.y);
          vec3 bc=mix(vec3(.50,.45,.35),vec3(.36,.43,.37),step(.5,hash(Td*77.)))*(.88+.12*sin(q.y*78.)*clamp(1.3-px.y*22.,0.,1.));
          vec3 w=mix(mix(dark*(.7+.9*fract(s*7.)),vec3(.62,.61,.56),fr*clamp(1.5-px.x*4.,.35,1.)),bc,bl);
          c=mix(c,mix(base*.72,w,in_),m);gl=m*in_*(1.-fr)*(1.-bl);lit*=mix(1.,bx(q+ss*dep,o),m);
          // sill, and open shutters on the older houses
          float sill=bx(p+vec2(0.,sv.y*.1),vec4(o.x-.12,o.y-.1,o.z+.12,o.y))*in0;c=mix(c,base*1.12,sill*(1.-m));
          if(Ty<1.&&fract(s*29.)>.35){float a=(bx(p,vec4(o.x-.56,o.y,o.x-.03,o.w))+bx(p,vec4(o.z+.03,o.y,o.z+.56,o.w)))*in0;c=mix(c,bc*.92,a);}
        }
        float fb=balc(g+sv*.95),mb=max(balc(g+sv*.5),balc(g));
        lit*=1.-max(balc(g+ss*.9),balc(g+ss*.45));
        c=mix(c,base*.5,mb);gl*=1.-mb;lit*=1.-.55*mb;c=mix(c,base*1.05,fb);lit=mix(lit,1.,fb);gl*=1.-fb;ao=mix(ao*(1.-.25*mb),vAo,fb);
      }
      c=mix(c,base*1.08,corn);lit=mix(lit,1.,corn);gl*=1.-corn;
      float f=.06+.94*pow(1.-max(dot(n,V),0.),4.);
      add=gl*far*vAo*(mix(uHor,uSky,clamp(R.z*1.4,0.,1.))*(f*.8+.05)+uSunCol*pow(max(dot(R,uSunDir),0.),90.)*sh*1.2);
      c=mix(avg,c,far);sh*=mix(1.,lit,far);ao=mix(vAo,ao,far);
    }else c=avg;
  }
  gl_FragColor=done(light(c,n,ao,sh)+add);}`;

const GROUND_VERT = /* glsl */ `varying vec3 vW;varying vec3 vN;varying vec2 vT;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=vec3(0.,0.,1.);vT=uv;gl_Position=projectionMatrix*viewMatrix*w;}`;
const GROUND_FRAG = /* glsl */ `${COMMON}
varying vec2 vT;uniform sampler2D uMap;uniform vec3 uGain;
void main(){vec3 c=pow(texture2D(uMap,vT).rgb,vec3(2.2));float px=fwidth(vW.x)+fwidth(vW.y);float gr=noise(vec3(vW.xy*3.1,0.))*.5+noise(vec3(vW.xy*9.,2.))*.5;c*=1.+(gr-.5)*.16*clamp(1.4-px*3.,0.,1.);float sh=shadowAt(vec3(0.,0.,1.));gl_FragColor=done(c*uGain*(mix(uHor,uSky,.5)*1.02+uSunCol*uSunDir.z*sh));
  vec2 e=min(vT,1.-vT)*vec2(2050.,1620.);gl_FragColor.a=mix(1.,smoothstep(0.,130.,min(e.x,e.y)),uWide);}`;

// ---------- the rest of the city, up to 7 km away ----------
const FARG_FRAG = /* glsl */ `${COMMON}
varying vec2 vT;uniform sampler2D uMap;
void main(){vec3 c=texture2D(uMap,vT).rgb;float sh=shadowAt(vec3(0.,0.,1.));c*=mix(.74,1.,sh);c=mix(c,(c-.4)*vec3(.46,.47,.49),uNight);gl_FragColor=vec4(edge(c),uWide);}`;
const FAR_VERT = /* glsl */ `attribute vec2 aux;varying vec3 vW;varying vec3 vN;varying vec2 vA;
void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normal;vA=aux;gl_Position=projectionMatrix*viewMatrix*w;}`;
const FAR_FRAG = /* glsl */ `${COMMON}
varying vec2 vA;uniform vec3 uCity;
void main(){vec3 n=normalize(vN);gl_FragColor=done(light(uCity*(1.+(vA.y-.5)*.1),n,vA.x*1.05,shadowAt(n)));}`;

const TREE_VERT = /* glsl */ `attribute float tint;varying vec3 vW;varying vec3 vN;varying float vH;flat varying float vT;
void main(){vec4 w=instanceMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(instanceMatrix)*normal*vec3(1.,1.,.8));vH=position.z;vT=tint;gl_Position=projectionMatrix*viewMatrix*w;}`;
const TREE_FRAG = /* glsl */ `${COMMON}
varying float vH;flat varying float vT;
void main(){soft=mix(.42,.8,uFar);vec3 n=normalize(vN),v=normalize(uCam-vW);float px=fwidth(vW.x)+fwidth(vW.y)+fwidth(vW.z),near=clamp(1.5-px*1.6,0.,1.);
  float a=noise(vW*1.5),b=noise(vW*4.6+7.);
  if(near>.01&&dot(n,v)<.5*near*(a*.4+b*.6))discard;
  n=normalize(n+near*.9*(vec3(a,noise(vW*1.5+19.),b)-.5)+near*.7*(vec3(b,noise(vW*4.6+31.),a)-.5));
  float g=mix(.5,a*.45+b*.55,near);vec3 c=mix(vec3(.085,.135,.05),vec3(.19,.235,.095),vT)*(.62+.76*g);float ao=(.34+.54*clamp(vH*.5+.5,0.,1.))*(.7+.5*g);
  gl_FragColor=done(light(c,n,ao,.3+.7*shadowAt(n))+c*uSunCol*.12);}`;

async function load(url: string, onBytes: (n: number) => void): Promise<ArrayBuffer> {
  const r = await fetch(url);
  if (!r.ok || !r.body) throw new Error(`${r.status} ${url}`);
  const rd = r.body.getReader();
  const parts: Uint8Array[] = [];
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    parts.push(value);
    onBytes(value.length);
  }
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    all.set(p, o);
    o += p.length;
  }
  // The files are gzipped; a server that already unpacked them sends plain bytes.
  if (all[0] !== 0x1f || all[1] !== 0x8b) return all.buffer as ArrayBuffer;
  return new Response(new Blob([all]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

class Reader {
  b: Uint8Array;
  o: number;
  head: any;
  constructor(buf: ArrayBuffer) {
    this.b = new Uint8Array(buf);
    const n = new DataView(buf).getUint32(0, true);
    this.head = JSON.parse(new TextDecoder().decode(this.b.subarray(4, 4 + n)));
    this.o = 4 + n;
  }
  i16(n: number) {
    const a = new Int16Array(n);
    const { b, o } = this;
    for (let i = 0; i < n; i++) a[i] = b[o + i] | (b[o + n + i] << 8);
    this.o += 2 * n;
    return a;
  }
  u8(n: number) {
    const a = this.b.subarray(this.o, this.o + n);
    this.o += n;
    return a;
  }
}

interface Part {
  k: string;
  o: [number, number];
  h: number;
  geo: THREE.BufferGeometry;
}

/** One geometry per landmark, positions in centimetres from its own origin. */
function readLandmarks(buf: ArrayBuffer): Part[] {
  const r = new Reader(buf);
  const head: { k: string; o: [number, number]; n: number; s: number; h: number }[] = r.head;
  const N = head.reduce((n, h) => n + h.n, 0);
  const S = head.reduce((n, h) => n + h.s, 0);
  const V = [0, 1, 2].map(() => {
    const q = [r.i16(N), r.i16(N), r.i16(N), r.i16(N)];
    for (let i = 1; i < N; i++) q[0][i] += q[0][i - 1];
    for (let j = 1; j < 4; j++) for (let i = 0; i < N; i++) q[j][i] += q[j - 1][i];
    return q;
  });
  const flat = r.u8(N);
  const mat = r.u8(N);
  const seed = r.u8(N);
  const ao = [r.u8(N), r.u8(N), r.u8(N), r.u8(N)];
  const nb = [0, 1, 2].map(() => {
    const u = r.u8(S * 4);
    return new Int8Array(u.buffer, u.byteOffset, u.length);
  });
  const out: Part[] = [];
  let q = 0;
  let s = 0;
  for (const h of head) {
    const P = new Int16Array(h.n * 16);
    const M = new Int8Array(h.n * 16);
    const X = new Uint8Array(h.n * 16);
    const I = h.n * 4 > 65535 ? new Uint32Array(h.n * 6) : new Uint16Array(h.n * 6);
    let lo = [1e9, 1e9, 1e9];
    let hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < h.n; i++, q++) {
      let nx = 0;
      let ny = 0;
      let nz = 0;
      if (flat[q]) {
        const e = [0, 1, 2].map((a) => V[a][2][q] - V[a][0][q]);
        const f = [0, 1, 2].map((a) => V[a][3][q] - V[a][1][q]);
        nx = e[1] * f[2] - e[2] * f[1];
        ny = e[2] * f[0] - e[0] * f[2];
        nz = e[0] * f[1] - e[1] * f[0];
        const l = 127 / (Math.hypot(nx, ny, nz) || 1);
        nx *= l;
        ny *= l;
        nz *= l;
      }
      for (let j = 0; j < 4; j++) {
        const p = i * 16 + j * 4;
        for (let a = 0; a < 3; a++) {
          const v = V[a][j][q];
          P[p + a] = v;
          if (v < lo[a]) lo[a] = v;
          if (v > hi[a]) hi[a] = v;
        }
        if (flat[q]) {
          M[p] = nx;
          M[p + 1] = ny;
          M[p + 2] = nz;
        } else for (let a = 0; a < 3; a++) M[p + a] = nb[a][s * 4 + j];
        X[p] = mat[q];
        X[p + 1] = seed[q];
        X[p + 2] = ao[j][q];
      }
      if (!flat[q]) s++;
      const v = i * 4;
      I.set([v, v + 1, v + 2, v, v + 2, v + 3], i * 6);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(P, 4));
    geo.setAttribute("normal", new THREE.BufferAttribute(M, 4, true));
    geo.setAttribute("aux", new THREE.BufferAttribute(X, 4));
    geo.setIndex(new THREE.BufferAttribute(I, 1));
    const c = new THREE.Vector3((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
    geo.boundingSphere = new THREE.Sphere(c, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2);
    out.push({ k: h.k, o: h.o, h: h.h, geo });
  }
  return out;
}

/** Ring moved by d metres to its inner side (rings turn left, holes right). */
function inset(p: number[][], d: number) {
  const n = p.length;
  return p.map((b, i) => {
    const a = p[(i + n - 1) % n];
    const c = p[(i + 1) % n];
    const u = [b[0] - a[0], b[1] - a[1]];
    const v = [c[0] - b[0], c[1] - b[1]];
    const lu = Math.hypot(u[0], u[1]) || 1;
    const lv = Math.hypot(v[0], v[1]) || 1;
    const m = [-u[1] / lu, u[0] / lu];
    const k = [-v[1] / lv, v[0] / lv];
    const s = d / Math.max(0.35, 1 + m[0] * k[0] + m[1] * k[1]);
    return [b[0] + (m[0] + k[0]) * s, b[1] + (m[1] + k[1]) * s];
  });
}

class Build {
  P: number[] = [];
  N: number[] = [];
  W: number[] = [];
  I: number[] = [];
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, ao: number, u: number, L: number, t: number) {
    this.P.push(x, y, z);
    this.N.push(nx, ny, nz);
    this.W.push(ao, u, L, t);
    return this.P.length / 3 - 1;
  }
  quad(a: number, b: number, c: number, d: number) {
    this.I.push(a, b, c, a, c, d);
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.P), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(this.N.map((v) => Math.round(v * 127))), 3, true));
    g.setAttribute("wall", new THREE.BufferAttribute(new Float32Array(this.W), 4));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.I), 1));
    g.computeBoundingSphere();
    return g;
  }
}

/** The ordinary city: walls with their baked light, parapets, roofs, stair heads. Split in tiles for culling. */
function readCity(buf: ArrayBuffer, lite: boolean) {
  const r = new Reader(buf);
  const { hd, pts, ao, tr } = r.head;
  const H = r.i16(hd);
  const X = r.i16(pts);
  const Y = r.i16(pts);
  const A = r.u8(ao);
  const T = [r.i16(tr), r.i16(tr), r.i16(tr), r.i16(tr)];
  for (let i = 1; i < pts; i++) {
    X[i] += X[i - 1];
    Y[i] += Y[i - 1];
  }
  const tiles = new Map<string, Build>();
  let p = 0;
  let q = 0;
  let a = 0;
  while (p < hd) {
    const nr = H[p++];
    const h = H[p++] / 10;
    // the shader reads the height in the whole part and the seed in the fraction
    const seed = Math.floor(h * 10) + ((H[p++] & 255) / 255) * 0.99;
    const rings: number[][][] = [];
    const aos: number[] = [];
    for (let i = 0; i < nr; i++) {
      const n = H[p++];
      const c: number[][] = [];
      for (let j = 0; j < n; j++, q++) c.push([X[q] / 10, Y[q] / 10]);
      rings.push(c);
      aos.push(a);
      a += n * 7;
    }
    const key = `${Math.floor(rings[0][0][0] / 350)},${Math.floor(rings[0][0][1] / 350)}`;
    let m = tiles.get(key);
    if (!m) tiles.set(key, (m = new Build()));
    const zs = [0, h * 0.4, h];
    const roof = h - 0.75;
    const tops: number[][][] = [];
    const roofAo: number[] = [];
    rings.forEach((c, i) => {
      const n = c.length;
      const o = aos[i];
      const t = inset(c, 0.32);
      tops.push(t);
      for (let j = 0; j < n; j++) {
        const b = c[j];
        const e = c[(j + 1) % n];
        const L = Math.hypot(e[0] - b[0], e[1] - b[1]) || 1;
        const nx = (e[1] - b[1]) / L;
        const ny = -(e[0] - b[0]) / L;
        let l0 = -1;
        let r0 = -1;
        for (let z = 0; z < 3; z++) {
          const l1 = m!.v(b[0], b[1], zs[z], nx, ny, 0, A[o + j * 6 + z * 2] / 255, 0, L, seed);
          const r1 = m!.v(e[0], e[1], zs[z], nx, ny, 0, A[o + j * 6 + z * 2 + 1] / 255, L, L, seed);
          if (z) m!.quad(l0, r0, r1, l1);
          l0 = l1;
          r0 = r1;
        }
        const v = A[o + n * 6 + j] / 255;
        const w = A[o + n * 6 + ((j + 1) % n)] / 255;
        roofAo.push(v);
        if (h > 5) {
          const g = t[j];
          const k = t[(j + 1) % n];
          const s = Math.max(v, 0.75);
          m!.quad(m!.v(b[0], b[1], h, 0, 0, 1, s, 0, 0, seed), m!.v(e[0], e[1], h, 0, 0, 1, s, 0, 0, seed), m!.v(k[0], k[1], h, 0, 0, 1, s, 0, 0, seed), m!.v(g[0], g[1], h, 0, 0, 1, s, 0, 0, seed));
          if (!lite) m!.quad(m!.v(k[0], k[1], roof, -nx, -ny, 0, w * 0.6, 0, 0, seed), m!.v(g[0], g[1], roof, -nx, -ny, 0, v * 0.6, 0, 0, seed), m!.v(g[0], g[1], h, -nx, -ny, 0, v * 0.9, 0, 0, seed), m!.v(k[0], k[1], h, -nx, -ny, 0, w * 0.9, 0, 0, seed));
        }
      }
    });
    const src = h > 5 ? tops : rings;
    const z = h > 5 && !lite ? roof : h;
    const vec = src.map((c) => c.map((b) => new THREE.Vector2(b[0], b[1])));
    const base = m.P.length / 3;
    let i = 0;
    for (const c of src) for (const b of c) m.v(b[0], b[1], z, 0, 0, 1, roofAo[i++], 0, 0, seed);
    for (const f of THREE.ShapeUtils.triangulateShape(vec[0], vec.slice(1))) m.I.push(base + f[0], base + f[1], base + f[2]);
    // stair head on the larger roofs
    const area = THREE.ShapeUtils.area(vec[0]);
    if (h > 9 && area > 90 && nr === 1) {
      const g = src[0].reduce((s, b) => [s[0] + b[0] / src[0].length, s[1] + b[1] / src[0].length], [0, 0]);
      let ins = false;
      let dmin = 1e9;
      const c = src[0];
      for (let j = 0, k = c.length - 1; j < c.length; k = j++) {
        if (c[j][1] > g[1] !== c[k][1] > g[1] && g[0] < ((c[k][0] - c[j][0]) * (g[1] - c[j][1])) / (c[k][1] - c[j][1]) + c[j][0]) ins = !ins;
        const L = Math.hypot(c[j][0] - c[k][0], c[j][1] - c[k][1]) || 1;
        dmin = Math.min(dmin, Math.abs((c[j][0] - c[k][0]) * (g[1] - c[k][1]) - (c[j][1] - c[k][1]) * (g[0] - c[k][0])) / L);
      }
      if (ins && dmin > 3.2) {
        const e = c[1];
        const L = Math.hypot(e[0] - c[0][0], e[1] - c[0][1]) || 1;
        const ux = (e[0] - c[0][0]) / L;
        const uy = (e[1] - c[0][1]) / L;
        const a0 = 1.5 + (seed % 1) * 0.8;
        const b0 = 1.9;
        const zt = z + 2.5;
        const k = [[-a0, -b0], [a0, -b0], [a0, b0], [-a0, b0]].map(([s, t]) => [g[0] + ux * s - uy * t, g[1] + uy * s + ux * t]);
        for (let j = 0; j < 4; j++) {
          const s = k[j];
          const t = k[(j + 1) % 4];
          const l = Math.hypot(t[0] - s[0], t[1] - s[1]);
          const nx = (t[1] - s[1]) / l;
          const ny = -(t[0] - s[0]) / l;
          m.quad(m.v(s[0], s[1], z, nx, ny, 0, 0.5, 0, 0, seed), m.v(t[0], t[1], z, nx, ny, 0, 0.5, 0, 0, seed), m.v(t[0], t[1], zt, nx, ny, 0, 0.75, 0, 0, seed), m.v(s[0], s[1], zt, nx, ny, 0, 0.75, 0, 0, seed));
        }
        m.quad(...(k.map((s) => m!.v(s[0], s[1], zt, 0, 0, 1, 0.9, 0, 0, seed)) as [number, number, number, number]));
      }
    }
  }
  return { tiles: Array.from(tiles.values(), (t) => t.geo()), trees: T };
}

/** The city round the quarter: plain volumes, a quarter of a metre per unit, in tiles of 1500 m. */
async function readFar(buf: ArrayBuffer, lite: boolean, dead: () => boolean) {
  const r = new Reader(buf);
  const { hd, pts, zone, box } = r.head as { hd: number; pts: number; zone: number[]; box: number[] };
  const H = r.i16(hd);
  const X = r.i16(pts);
  const Y = r.i16(pts);
  for (let i = 1; i < pts; i++) {
    X[i] += X[i - 1];
    Y[i] += Y[i - 1];
  }
  type Tile = { P: number[]; N: number[]; A: number[]; I: number[] };
  const tiles = new Map<string, Tile>();
  let p = 0;
  let q = 0;
  let n = 0;
  while (p < hd) {
    // the page stays alive while the file is read
    if (++n % 1500 === 0) {
      await new Promise((f) => setTimeout(f, 0));
      if (dead()) return null;
    }
    const nr = H[p++];
    const h = Math.round(H[p++] * 0.4);
    const seed = H[p++] & 255;
    const rings: THREE.Vector2[][] = [];
    for (let i = 0; i < nr; i++) {
      const c: THREE.Vector2[] = [];
      for (let j = H[p++]; j > 0; j--, q++) c.push(new THREE.Vector2(X[q], Y[q]));
      rings.push(c);
    }
    const o = rings[0][0];
    if (lite) {
      const d = Math.hypot(o.x, o.y) / 4;
      if (d > 2200 && h < 80 && THREE.ShapeUtils.area(rings[0]) / 16 < (d > 4200 ? 500 : 240)) continue;
      if (d > 2200) rings.length = 1;
    }
    const key = `${Math.floor(o.x / 6000)},${Math.floor(o.y / 6000)}`;
    let m = tiles.get(key);
    if (!m) tiles.set(key, (m = { P: [], N: [], A: [], I: [] }));
    for (const c of rings) {
      for (let j = 0; j < c.length; j++) {
        const a = c[j];
        const b = c[(j + 1) % c.length];
        const l = 127 / (Math.hypot(b.x - a.x, b.y - a.y) || 1);
        const nx = Math.round((b.y - a.y) * l);
        const ny = Math.round((a.x - b.x) * l);
        const v = m.P.length / 4;
        m.P.push(a.x, a.y, 0, 0, b.x, b.y, 0, 0, b.x, b.y, h, 0, a.x, a.y, h, 0);
        m.N.push(nx, ny, 0, 0, nx, ny, 0, 0, nx, ny, 0, 0, nx, ny, 0, 0);
        m.A.push(105, seed, 105, seed, 225, seed, 225, seed);
        m.I.push(v, v + 1, v + 2, v, v + 2, v + 3);
      }
    }
    const v = m.P.length / 4;
    for (const c of rings)
      for (const b of c) {
        m.P.push(b.x, b.y, h, 0);
        m.N.push(0, 0, 127, 0);
        m.A.push(243, seed);
      }
    for (const f of THREE.ShapeUtils.triangulateShape(rings[0], rings.slice(1))) m.I.push(v + f[0], v + f[1], v + f[2]);
  }
  const geos = Array.from(tiles.values(), (t) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Int16Array(t.P), 4));
    g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(t.N), 4, true));
    g.setAttribute("aux", new THREE.BufferAttribute(new Uint8Array(t.A), 2, true));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(t.I), 1));
    g.computeBoundingSphere();
    return g;
  });
  const ring = Array.from({ length: zone.length / 2 }, (_, i) => [zone[2 * i], zone[2 * i + 1]]);
  return { geos, ring, box };
}

/** Distance in metres to the outline, negative inside. */
function zoneMap(ring: number[][]) {
  const { n, size, x: cx, y: cy } = ZONE;
  const a = new Uint16Array(n * n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = cx + ((i + 0.5) / n - 0.5) * size;
      const y = cy + ((j + 0.5) / n - 0.5) * size;
      let d = 1e9;
      let ins = false;
      for (let k = 0, l = ring.length - 1; k < ring.length; l = k++) {
        const [x0, y0] = ring[l];
        const [x1, y1] = ring[k];
        const ux = x1 - x0;
        const uy = y1 - y0;
        const t = Math.max(0, Math.min(1, ((x - x0) * ux + (y - y0) * uy) / (ux * ux + uy * uy || 1)));
        d = Math.min(d, (x - x0 - t * ux) ** 2 + (y - y0 - t * uy) ** 2);
        if (y1 > y !== y0 > y && x < ((x0 - x1) * (y - y1)) / (y0 - y1) + x1) ins = !ins;
      }
      a[j * n + i] = THREE.DataUtils.toHalfFloat((ins ? -1 : 1) * Math.sqrt(d));
    }
  return a;
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const DEG = Math.PI / 180;

export type Engine = ReturnType<typeof createEngine>;

export function createEngine(o: EngineOptions) {
  const night = !!o.night;
  const lite = !!o.lite;
  const renderer = new THREE.WebGLRenderer({ canvas: o.canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lite ? 1.75 : 2));
  renderer.shadowMap.enabled = false;
  renderer.debug.checkShaderErrors = false;
  const bg = new THREE.Color().setStyle(night ? "#1a1816" : "#e3e7e0", THREE.LinearSRGBColorSpace);
  const bgv = new THREE.Vector3(...(night ? [26, 24, 22] : [227, 231, 224]).map((v) => v / 255));
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(bg, 1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 5, 5000);
  camera.up.set(0, 0, 1);
  const controls = new MapControls(camera, o.canvas);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.12, minDistance: 70, maxDistance: 2100, maxPolarAngle: 80 * DEG, zoomToCursor: true, rotateSpeed: 0.7, zoomSpeed: 1.1, screenSpacePanning: false });

  const sun = new THREE.Vector3(Math.sin(236 * DEG) * Math.cos(40 * DEG), Math.cos(236 * DEG) * Math.cos(40 * DEG), Math.sin(40 * DEG));
  const size = lite ? 2048 : 4096;
  const depth = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
  depth.compareFunction = THREE.LessEqualCompare;
  depth.minFilter = depth.magFilter = THREE.LinearFilter;
  const target = new THREE.WebGLRenderTarget(size, size, { depthTexture: depth, format: THREE.RedFormat, generateMipmaps: false });
  const sunCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 10, 3200);
  sunCam.up.set(0, 0, 1);
  // second shadow map, drawn once, for the whole city
  const size2 = lite ? 2048 : 4096;
  const depth2 = new THREE.DepthTexture(size2, size2, THREE.UnsignedIntType);
  depth2.compareFunction = THREE.LessEqualCompare;
  depth2.minFilter = depth2.magFilter = THREE.LinearFilter;
  const target2 = new THREE.WebGLRenderTarget(size2, size2, { depthTexture: depth2, format: THREE.RedFormat, generateMipmaps: false });
  // both must exist before the first picture: a missing shadow map stops all drawing
  renderer.initRenderTarget(target);
  renderer.initRenderTarget(target2);
  const zoneTex = new THREE.DataTexture(new Uint16Array(ZONE.n * ZONE.n), ZONE.n, ZONE.n, THREE.RedFormat, THREE.HalfFloatType);
  zoneTex.minFilter = zoneTex.magFilter = THREE.LinearFilter;
  zoneTex.needsUpdate = true;
  const depthMat = new THREE.ShaderMaterial({
    vertexShader: `void main(){vec4 p=vec4(position,1.);
#ifdef USE_INSTANCING
p=instanceMatrix*p;
#endif
gl_Position=projectionMatrix*modelViewMatrix*p;}`,
    fragmentShader: "void main(){gl_FragColor=vec4(1.);}",
    colorWrite: false,
    side: THREE.DoubleSide,
  });

  const sh = {
    uSunDir: { value: sun },
    uSunCol: { value: night ? new THREE.Vector3(0.085, 0.08, 0.086) : new THREE.Vector3(1, 0.92, 0.79).multiplyScalar(2.2) },
    uSky: { value: night ? new THREE.Vector3(0.064, 0.062, 0.068) : new THREE.Vector3(0.52, 0.59, 0.69).multiplyScalar(0.66) },
    uHor: { value: night ? new THREE.Vector3(0.078, 0.069, 0.062) : new THREE.Vector3(0.86, 0.85, 0.84).multiplyScalar(0.66) },
    uBg: { value: bgv },
    uCam: { value: camera.position },
    uNight: { value: night ? 1 : 0 },
    uTexel: { value: 0.5 },
    uShadowM: { value: new THREE.Matrix4() },
    uShadow: { value: depth },
    uShadowM2: { value: new THREE.Matrix4() },
    uShadow2: { value: depth2 },
    uTexel2: { value: 2 },
    uWide: { value: 0 },
    uFar: { value: 0 },
    uZone: { value: zoneTex },
    uBox: { value: new THREE.Vector4(-7450, -5950, 7450, 5500) },
    uPale: { value: night ? new THREE.Vector3(0.2, 0.195, 0.188) : new THREE.Vector3(0.84, 0.855, 0.845) },
    uWarm: { value: night ? new THREE.Vector3(1.9, 1.6, 1.15) : new THREE.Vector3(1.06, 0.985, 0.84) },
  };
  const city = { value: lin(night ? "a59b89" : "c3c4bb") };
  const roof = { value: lin(night ? "ada38f" : "b9b8ae") };
  const brick = { value: lin("c01f2e") };
  const pal = (k: string) => {
    const p = PALETTE.map(lin);
    TONES[k]?.split(" ").forEach((t) => {
      const [i, h] = t.split(":");
      p[+i] = lin(h);
    });
    return { value: p };
  };
  const ringW = { value: 2.7 };
  const gold = { value: new THREE.Vector3(1.5, 0.72, 0.16) };
  const owned: { dispose(): void }[] = [renderer, target, depth, target2, depth2, zoneTex, depthMat];
  const mat = (v: string, f: string, u: object, x: object = {}) => {
    const m = new THREE.ShaderMaterial({ vertexShader: v, fragmentShader: f, uniforms: { ...sh, ...u }, ...x });
    owned.push(m);
    return m;
  };

  interface Lm {
    it: EngineItem;
    u: Record<"uClip" | "uLit" | "uHi" | "uFade" | "uTop" | "uMark", { value: number }>;
    coarse?: THREE.Mesh;
    fine?: THREE.Mesh;
    ring: THREE.Mesh;
    ringMat: THREE.ShaderMaterial;
    scaff?: THREE.LineSegments;
    glow?: THREE.Mesh;
    stage: Stage;
    m: THREE.ShaderMaterial;
    fade: number;
  }
  const lms = new Map<string, Lm>();
  const glowGeo = new THREE.PlaneGeometry(1, 1);
  owned.push(glowGeo);
  let selected: string | null = null;
  let hover: string | null = null;

  const rings = (it: EngineItem) => it.foot.map((f) => Array.from({ length: f.length / 2 }, (_, i) => [f[2 * i] / 10, f[2 * i + 1] / 10]));
  for (const it of o.items) {
    // by day the 40 buildings are painted brick red, so they stand out from the city and can be clicked from afar
    const u = { uClip: { value: 999 }, uLit: { value: 0 }, uHi: { value: 0 }, uFade: { value: 0 }, uTop: { value: it.top }, uMark: { value: night ? 0 : 0.92 } };
    const P: number[] = [];
    const E: number[] = [];
    const I: number[] = [];
    const lines: number[] = [];
    for (const r of rings(it)) {
      const a = inset(r, -0.7);
      const b = inset(r, -1.7);
      const s = P.length / 3;
      const n = r.length;
      r.forEach((_, i) => {
        P.push(a[i][0], a[i][1], 0.16, a[i][0], a[i][1], 0.16);
        const ox = b[i][0] - a[i][0];
        const oy = b[i][1] - a[i][1];
        E.push(ox, oy, 0, ox, oy, 1);
        const j = (i + 1) % n;
        I.push(s + 2 * i, s + 2 * i + 1, s + 2 * j + 1, s + 2 * i, s + 2 * j + 1, s + 2 * j);
        if (night) {
          const p = inset(r, -1.1);
          const L = Math.hypot(p[j][0] - p[i][0], p[j][1] - p[i][1]);
          const k = Math.max(1, Math.round(L / 4));
          for (let q = 0; q < k; q++) {
            const x = p[i][0] + ((p[j][0] - p[i][0]) * q) / k;
            const y = p[i][1] + ((p[j][1] - p[i][1]) * q) / k;
            lines.push(x, y, 0, x, y, (it.body ?? it.top) * 0.94);
          }
          for (let z = 2; z < (it.body ?? it.top) * 0.94; z += 2.6) lines.push(p[i][0], p[i][1], z, p[j][0], p[j][1], z);
        }
      });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(P), 3));
    g.setAttribute("edge", new THREE.BufferAttribute(new Float32Array(E), 3));
    g.setIndex(I);
    const ringMat = new THREE.ShaderMaterial({
      vertexShader: "attribute vec3 edge;uniform float uW;varying float e;void main(){e=edge.z;gl_Position=projectionMatrix*modelViewMatrix*vec4(position+vec3(edge.xy*e*uW,0.),1.);}",
      fragmentShader: "varying float e;uniform vec3 uC;uniform float uA;void main(){gl_FragColor=vec4(uC,uA*smoothstep(0.,.12,e)*(1.-smoothstep(.88,1.,e)));}",
      uniforms: { uW: ringW, uC: { value: night ? new THREE.Vector3(1, 0.72, 0.29) : new THREE.Vector3(0.09, 0.27, 0.227) }, uA: { value: 0 } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const ring = new THREE.Mesh(g, ringMat);
    ring.renderOrder = 2;
    owned.push(g, ringMat);
    scene.add(ring);
    const l: Lm = { it, u, ring, ringMat, stage: { built: 1, lit: night ? 1 : 0 }, fade: 0, m: mat(LM_VERT, LM_FRAG, { ...u, uPal: pal(it.k), uGold: gold, uCity: city, uMarkC: brick }, { side: THREE.DoubleSide }) };
    if (night) {
      const lg = new THREE.BufferGeometry();
      lg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(lines), 3));
      const lm = new THREE.LineBasicMaterial({ color: "#ffb84a", transparent: true, opacity: 0.62, depthWrite: false });
      l.scaff = new THREE.LineSegments(lg, lm);
      l.scaff.visible = false;
      scene.add(l.scaff);
      const s = Math.max(...rings(it)[0].map((p) => Math.hypot(p[0] - it.c[0], p[1] - it.c[1]))) + 26;
      const gm = new THREE.ShaderMaterial({
        vertexShader: "varying vec2 t;void main(){t=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
        fragmentShader: "varying vec2 t;uniform float uA;void main(){float d=length(t);float a=pow(max(1.-d,0.),1.7);gl_FragColor=vec4(vec3(1.,.62,.2)*a*uA,1.);}",
        uniforms: { uA: { value: 0 } },
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      l.glow = new THREE.Mesh(glowGeo, gm);
      l.glow.position.set(it.c[0], it.c[1], 0.3);
      l.glow.scale.set(s * 2.3, s * 2.3, 1);
      l.glow.renderOrder = 1;
      scene.add(l.glow);
      owned.push(lg, lm, gm);
    }
    lms.set(it.k, l);
  }

  // ---------- drawing: a frame only when something moved ----------
  let W = 1;
  let H = 1;
  let raf = 0;
  let dead = false;
  let ready = false;
  let shadowDirty = true;
  let shadowAt = { x: 0, y: 0, r: 0 };
  let idle = 0;
  let last = 0;
  let fly: { t: number; ms: number; a: View; b: View } | null = null;
  let labels: (EngineLabel & { w: number; h: number; slot: number; dir: number; on: boolean })[] = [];
  let away = "";
  let kept: number[][] = [];
  const tmp = new THREE.Vector3();

  const kick = () => {
    if (!raf && !dead) raf = requestAnimationFrame(frame);
  };
  const view = (): View => {
    const d = camera.position.clone().sub(controls.target);
    const dist = d.length();
    return { x: controls.target.x, y: controls.target.y, z: controls.target.z, az: Math.atan2(d.x, d.y) / DEG, el: Math.asin(d.z / dist) / DEG, dist };
  };
  const setView = (v: View) => {
    const e = v.el * DEG;
    const a = v.az * DEG;
    controls.target.set(v.x, v.y, v.z ?? 0);
    camera.position.set(v.x + Math.sin(a) * Math.cos(e) * v.dist, v.y + Math.cos(a) * Math.cos(e) * v.dist, (v.z ?? 0) + Math.sin(e) * v.dist);
    camera.lookAt(controls.target);
  };

  function castShadows(x: number, y: number, r: number, city = false) {
    const far = city ? 7000 : 1600;
    sunCam.left = sunCam.bottom = -r;
    sunCam.right = sunCam.top = r;
    sunCam.far = far * 2;
    sunCam.position.set(x, y, 0).addScaledVector(sun, far);
    sunCam.lookAt(x, y, 0);
    sunCam.updateMatrixWorld();
    sunCam.updateProjectionMatrix();
    (city ? sh.uShadowM2 : sh.uShadowM).value.multiplyMatrices(sunCam.projectionMatrix, sunCam.matrixWorldInverse);
    (city ? sh.uTexel2 : sh.uTexel).value = (2 * r) / (city ? size2 : size);
    const hidden: THREE.Object3D[] = [];
    const hide = (m?: THREE.Object3D | null) => {
      if (m?.visible) {
        hidden.push(m);
        m.visible = false;
      }
    };
    lms.forEach((l) => [l.ring, l.scaff, l.glow].forEach(hide));
    [ground, farGround, outline].forEach(hide);
    scene.overrideMaterial = depthMat;
    renderer.setRenderTarget(city ? target2 : target);
    renderer.clear();
    renderer.render(scene, sunCam);
    renderer.setRenderTarget(null);
    scene.overrideMaterial = null;
    hidden.forEach((m) => (m.visible = true));
    if (!city) shadowAt = { x, y, r };
  }

  let farGround: THREE.Mesh | null = null;
  let outline: THREE.Mesh | null = null;
  const lineW = { value: 10 };
  const lineA = { value: 0 };
  let ground: THREE.Mesh | null = null;

  function dress(dt: number) {
    let moving = false;
    lms.forEach((l, k) => {
      const hi = k === hover || k === selected ? 1 : 0;
      const step = (v: number, to: number, s: number) => {
        if (Math.abs(v - to) < 0.004) return to;
        moving = true;
        return v + (to - v) * Math.min(1, dt * s);
      };
      // by day, once the camera has landed close to the picked building, it takes back its own colours
      const landed = !night && k === selected && !fly && camera.position.distanceTo(tmp.set(l.it.c[0], l.it.c[1], l.it.top / 2)) < 900 + l.it.top;
      l.u.uHi.value = step(l.u.uHi.value, night ? hi * 1.6 : landed ? 0 : hi * 0.5, 9);
      l.u.uMark.value = step(l.u.uMark.value, night || landed ? 0 : 0.92, 4);
      l.u.uFade.value = step(l.u.uFade.value, l.fade, 6);
      l.u.uLit.value = step(l.u.uLit.value, l.stage.lit, 5);
      const b = l.stage.built;
      l.u.uClip.value = b >= 1 ? 999 : l.it.top * b;
      const shown = b > 0;
      const near = camera.position.distanceTo(tmp.set(l.it.c[0], l.it.c[1], l.it.top / 2)) < (lite ? 330 : 520) + l.it.top;
      if (l.coarse) l.coarse.visible = shown;
      if (l.fine) l.fine.visible = shown && near;
      const work = b > 0 && b < 1;
      if (l.scaff) l.scaff.visible = work;
      if (l.glow) {
        (l.glow.material as THREE.ShaderMaterial).uniforms.uA.value = l.u.uLit.value * 0.5 + (work ? 0.16 : 0);
        l.glow.visible = shown;
      }
      const a = night ? (k === selected ? 1 : b >= 1 ? 0 : work ? 0.9 : 0.42) : k === selected ? 1 : l.fade < 0.5 ? 0.85 : hi * 0.7;
      l.ringMat.uniforms.uA.value = step(l.ringMat.uniforms.uA.value, a, 9);
      l.ring.visible = l.ringMat.uniforms.uA.value > 0.01;
    });
    return moving;
  }

  const SLOTS = [[0, 26], [-0.42, 26], [0.42, 26], [0, 64], [-0.42, 78], [0.42, 78], [0, 118], [-0.45, 140], [0.45, 140], [0, 176], [0.64, -14], [-0.64, -14]];
  // from afar a name stays outside the quarter, tied to it by a short line: directions tried, best first (0 = right, 90 = down)
  const DIRS = [-62, -90, -118, -35, -145, -12, 192, 0, 180, 25, 155, 60, 120, 90].map((a) => [Math.cos(a * DEG), Math.sin(a * DEG)]);
  const SIDES = [[0, -2], [-0.56, -2], [0.56, -2], [0, 1], [-0.56, 1], [0.56, 1]];
  let ring: number[][] = [];
  const meets = (u: number[], b: number[]) => u[0] < b[2] && u[2] > b[0] && u[1] < b[3] && u[3] > b[1];
  /** Does the box touch the outline, or lie inside it? */
  const over = (b: number[], r: number[][]) => {
    let inside = false;
    const mx = (b[0] + b[2]) / 2;
    const my = (b[1] + b[3]) / 2;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [px, py] = r[j];
      const [qx, qy] = r[i];
      if (py > my !== qy > my && mx < ((qx - px) * (my - py)) / (qy - py) + px) inside = !inside;
      // part of the side of the outline that lies in the box
      let t0 = 0;
      let t1 = 1;
      for (const [p, d, lo, hi] of [[px, qx - px, b[0], b[2]], [py, qy - py, b[1], b[3]]]) {
        if (Math.abs(d) < 1e-6) {
          if (p < lo || p > hi) t1 = -1;
        } else {
          const u = (lo - p) / d;
          const v = (hi - p) / d;
          t0 = Math.max(t0, Math.min(u, v));
          t1 = Math.min(t1, Math.max(u, v));
        }
      }
      if (t0 <= t1) return true;
    }
    return inside;
  };
  function layout() {
    if (!labels.length) return;
    const used: number[][] = [...kept];
    let path = "";
    let gone = "";
    const dist = camera.position.distanceTo(controls.target);
    const proj = (p: number[]) => {
      tmp.set(p[0], p[1], p[2]).project(camera);
      return [((tmp.x + 1) / 2) * W, ((1 - tmp.y) / 2) * H, tmp.z];
    };
    // the quarter on the screen: its outline on the ground, and the roofs above it
    const low = dist > 1500 ? ring.map((p) => proj([p[0], p[1], 0])) : [];
    const all = low.length ? [...low, ...ring.map((p) => proj([p[0], p[1], 45]))] : [];
    const seen = all.length > 0 && all.every((p) => p[2] < 1);
    const names: number[][] = [];
    if (seen)
      for (const l of labels)
        if (l.clear === "place" && l.from && dist > l.from) {
          const [x, y] = proj(l.at);
          names.push([x - l.w / 2 - 4, y - l.h - 6, x + l.w / 2 + 4, y + 2]);
        }
    for (const l of labels) {
      const [x, y, z] = proj(l.at);
      if (l.far && (z >= 1 || x < 0 || x > W || y < 0 || y > H)) {
        const sx = z >= 1 ? W - x : x;
        gone += `${gone ? "," : ""}${l.id}:${sx < 0 ? "←" : sx > W ? "→" : z < 1 && y < 0 ? "↑" : "↓"}`;
      }
      let on = z < 1 && x > -40 && x < W + 40 && y > -20 && y < H + 60 && (!l.near || dist < l.near || l.id === selected || l.id === hover) && (!l.from || dist > l.from);
      if (on && l.to) {
        const [x1, y1, z1] = proj(l.to);
        const len = Math.hypot(x1 - x, y1 - y);
        on = z1 < 1 && len > l.w * 0.75 && len < 4000;
        const mx = (x + x1) / 2;
        const my = (y + y1) / 2;
        let a = Math.atan2(y1 - y, x1 - x);
        if (a > Math.PI / 2) a -= Math.PI;
        if (a < -Math.PI / 2) a += Math.PI;
        const hw = (Math.abs(Math.cos(a)) * l.w) / 2;
        const hh = (Math.abs(Math.sin(a)) * l.w) / 2 + 7;
        const b = [mx - hw, my - hh, mx + hw, my + hh];
        on = on && b[0] > 0 && b[2] < W && b[1] > 0 && b[3] < H && !used.some((u) => u[0] < b[2] && u[2] > b[0] && u[1] < b[3] && u[3] > b[1]);
        if (on) {
          used.push(b);
          l.el.style.transform = `translate(${mx.toFixed(1)}px,${my.toFixed(1)}px) translate(-50%,-50%) rotate(${a.toFixed(3)}rad)`;
        }
      } else if (on && seen && (l.clear === "quarter" || (l.stem && l.id === selected && dist > 2900))) {
        on = false;
        const gap = l.clear ? Math.min(30, W * 0.045) : 16;
        // first free of the other names too, then only of what must stay
        for (let i = 0; i < 2 * DIRS.length + 1 && !on; i++) {
          const s = i ? (i - 1) % DIRS.length : l.dir;
          if (s < 0) continue;
          const [dx, dy] = DIRS[s];
          let top = -1e9;
          for (const p of all) top = Math.max(top, p[0] * dx + p[1] * dy);
          // middle of the points furthest that way: it glides when the map turns
          let sw = 0;
          let px = 0;
          let py = 0;
          for (const p of low) {
            const k = Math.exp((p[0] * dx + p[1] * dy - top) / 8);
            sw += k;
            px += p[0] * k;
            py += p[1] * k;
          }
          if (sw < 1e-9) continue;
          px /= sw;
          py /= sw;
          const ext = (Math.abs(dx) * l.w) / 2 + (Math.abs(dy) * l.h) / 2;
          const go = top - px * dx - py * dy + gap + ext;
          const cx = px + dx * go;
          const cy = py + dy * go;
          const b = [cx - l.w / 2 - 4, cy - l.h / 2 - 4, cx + l.w / 2 + 4, cy + l.h / 2 + 4];
          if (b[0] < 6 || b[2] > W - 6 || b[1] < 6 || b[3] > H - 6 || used.some((u) => meets(u, b)) || (i <= DIRS.length && names.some((u) => meets(u, b)))) continue;
          on = true;
          l.dir = s;
          used.push(b);
          l.el.style.transform = `translate(${(cx - l.w / 2).toFixed(1)}px,${(cy - l.h / 2).toFixed(1)}px)`;
          // the line goes from the quarter (or the building) to the edge of the name
          const ax = l.clear ? px : x;
          const ay = l.clear ? py : y;
          const vx = ax - cx;
          const vy = ay - cy;
          const k = Math.min(1, Math.min((l.w / 2 + 3) / Math.max(1e-6, Math.abs(vx)), (l.h / 2 + 3) / Math.max(1e-6, Math.abs(vy))));
          path += `M${ax.toFixed(1)} ${ay.toFixed(1)}L${(cx + vx * k).toFixed(1)} ${(cy + vy * k).toFixed(1)}`;
        }
      } else if (on && l.clear === "place") {
        on = false;
        for (let i = -1; i < SIDES.length && !on; i++) {
          const s = i < 0 ? l.slot : i;
          const cx = x + SIDES[s][0] * l.w;
          const by = SIDES[s][1] < 0 ? y - 2 : y + l.h + 2;
          const b = [cx - l.w / 2 - 4, by - l.h - 4, cx + l.w / 2 + 4, by + 4];
          if (b[0] < 2 || b[2] > W - 2 || b[1] < 2 || b[3] > H - 2 || used.some((u) => meets(u, b)) || (seen && over(b, low))) continue;
          on = true;
          l.slot = s;
          used.push(b);
          l.el.style.transform = `translate(${(cx - l.w / 2).toFixed(1)}px,${(by - l.h).toFixed(1)}px)`;
        }
      } else if (on) {
        on = false;
        const n = l.stem ? SLOTS.length : 1;
        for (let i = -1; i < n && !on; i++) {
          const s = i < 0 ? l.slot : i;
          const cx = x + SLOTS[s][0] * l.w;
          const by = y - (l.stem ? SLOTS[s][1] : 2);
          const b = [cx - l.w / 2 - 4, by - l.h - 4, cx + l.w / 2 + 4, by + 4];
          if (b[0] < 2 || b[2] > W - 2 || b[1] < 2 || b[3] > H - 2 || used.some((u) => u[0] < b[2] && u[2] > b[0] && u[1] < b[3] && u[3] > b[1])) continue;
          on = true;
          l.slot = s;
          used.push(b);
          l.el.style.transform = `translate(${(cx - l.w / 2).toFixed(1)}px,${(by - l.h).toFixed(1)}px)`;
          if (l.stem) path += `M${x.toFixed(1)} ${y.toFixed(1)}L${(x + (cx - x) * 0.6).toFixed(1)} ${by.toFixed(1)}`;
        }
      }
      if (on !== l.on) {
        l.on = on;
        l.el.style.visibility = on ? "visible" : "hidden";
        l.el.style.opacity = on ? "1" : "0";
      }
    }
    o.stems?.setAttribute("d", path);
    if (gone !== away) o.onAway?.((away = gone));
  }

  let frames = 0;
  function frame(now: number) {
    raf = 0;
    if (dead) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    let more = false;
    if (fly) {
      fly.t += dt * 1000;
      const t = ease(Math.min(1, fly.t / fly.ms));
      const { a, b } = fly;
      const mix = (p: number, q: number) => p + (q - p) * t;
      const da = ((b.az - a.az + 540) % 360) - 180;
      setView({ x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z ?? 0, b.z ?? 0), az: a.az + da * t, el: mix(a.el, b.el), dist: Math.exp(mix(Math.log(a.dist), Math.log(b.dist))) });
      more = true;
      if (fly.t >= fly.ms) {
        fly = null;
        controls.enabled = true;
      }
    } else {
      const c = controls.target;
      const d = Math.hypot(c.x - CENTER.x, c.y - CENTER.y);
      const lim = controls.maxDistance > 2100 ? 5200 : 860;
      // over the grey city the camera stays higher: there is nothing to read from close
      controls.minDistance = 70 + Math.min(1100, Math.max(0, d - 1000) * 0.7);
      if (d > lim) {
        const s = lim / d;
        const x = CENTER.x + (c.x - CENTER.x) * s;
        const y = CENTER.y + (c.y - CENTER.y) * s;
        camera.position.x += x - c.x;
        camera.position.y += y - c.y;
        c.set(x, y, c.z);
      }
      more = controls.update() || more;
    }
    const v = view();
    const up = (a: number, b: number) => {
      const t = Math.min(1, Math.max(0, (v.dist - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    if (farGround && sh.uWide.value < 1) {
      sh.uWide.value = Math.min(1, sh.uWide.value + dt * 1.6);
      more = true;
    }
    sh.uFar.value = up(1300, 3000);
    lineA.value = up(1500, 2600) * sh.uWide.value;
    lineW.value = v.dist / 330;
    if (outline) outline.visible = lineA.value > 0.01;
    // from high up the view turns towards a plan
    controls.maxPolarAngle = (80 - 36 * up(2200, 8000)) * DEG;
    ringW.value = Math.max(1.6, Math.min(night ? 6 : 10, v.dist / 210));
    camera.near = Math.max(2, v.dist * 0.12);
    camera.far = v.dist * 2.2 + (farGround ? 14000 : 2600);
    camera.updateProjectionMatrix();
    more = dress(dt) || more;
    if (ready) {
      const wide = { x: CENTER.x, y: CENTER.y, r: 1060 };
      const want = !night && v.dist < 620 ? { x: v.x, y: v.y, r: Math.max(170, Math.min(520, v.dist * 0.85)) } : wide;
      const off = Math.hypot(want.x - shadowAt.x, want.y - shadowAt.y) > shadowAt.r * 0.3 || want.r < shadowAt.r * 0.62 || want.r > shadowAt.r * 1.25;
      idle = more ? 0 : idle + 1;
      if (shadowDirty) {
        castShadows(want.x, want.y, want.r);
        shadowDirty = false;
      } else if (off) {
        // while the camera moves, only leave the small map when it no longer covers the view
        if (idle > 6 || want.r > shadowAt.r * 1.7) castShadows(want.x, want.y, want.r);
        else more = true;
      }
    }
    renderer.render(scene, camera);
    layout();
    frames++;
    if (more) kick();
    else last = 0;
  }

  controls.addEventListener("change", kick);
  controls.addEventListener("start", () => {
    fly = null;
    kick();
  });

  // ---------- picking on the footprints, faster than testing the meshes ----------
  const ray = new THREE.Raycaster();
  function pick(px: number, py: number): string | null {
    ray.setFromCamera(new THREE.Vector2((px / W) * 2 - 1, 1 - (py / H) * 2), camera);
    const { origin: p, direction: d } = ray.ray;
    let best: string | null = null;
    let bt = 1e9;
    lms.forEach((l, k) => {
      if (l.stage.built <= 0 && !night) return;
      const top = l.stage.built > 0 ? l.it.top * 0.8 : 1;
      for (let z = 0; z <= 6; z++) {
        const t = ((top * z) / 6 - p.z) / d.z;
        if (t <= 0 || t >= bt) continue;
        const x = (p.x + d.x * t) * 10;
        const y = (p.y + d.y * t) * 10;
        let ins = false;
        const f = l.it.foot[0];
        for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) if (f[i + 1] > y !== f[j + 1] > y && x < ((f[j] - f[i]) * (y - f[i + 1])) / (f[j + 1] - f[i + 1]) + f[i]) ins = !ins;
        if (ins) {
          bt = t;
          best = k;
        }
      }
    });
    return best;
  }
  const xy = (e: PointerEvent) => {
    const r = o.canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };
  let down: [number, number, number] | null = null;
  const onDown = (e: PointerEvent) => {
    down = e.isPrimary ? [e.clientX, e.clientY, performance.now()] : null;
  };
  const onUp = (e: PointerEvent) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6 || performance.now() - down[2] > 600) return;
    o.onPick?.(pick(...xy(e)));
  };
  const setHover = (k: string | null) => {
    if (k === hover) return;
    hover = k;
    o.canvas.style.cursor = k ? "pointer" : "";
    o.onHover?.(k);
    kick();
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === "mouse" && !e.buttons) setHover(pick(...xy(e)));
  };
  const onLeave = () => setHover(null);
  o.canvas.addEventListener("pointerdown", onDown);
  o.canvas.addEventListener("pointerup", onUp);
  o.canvas.addEventListener("pointermove", onMove);
  o.canvas.addEventListener("pointerleave", onLeave);

  const resize = () => {
    const r = o.canvas.parentElement!.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.fov = W < H ? 42 : 30;
    camera.updateProjectionMatrix();
    kick();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(o.canvas.parentElement!);
  /** The first view shows the whole city: it is loaded before the first picture. */
  const wide = o.view.dist > 2100;
  if (wide) controls.maxDistance = 12500;
  setView(o.view);
  resize();

  // ---------- files ----------
  const TOTAL = wide ? 3_200_000 : 2_450_000;
  let got = 0;
  const bytes = (n: number) => {
    got += n;
    o.onProgress?.(Math.min(0.97, got / TOTAL));
  };
  const texture = async () => {
    const r = await fetch(`${o.base}ground-v2.webp`);
    const b = await r.blob();
    bytes(b.size);
    const bmp = await createImageBitmap(b, { imageOrientation: "flipY", ...(lite ? { resizeWidth: 2048, resizeHeight: 1618, resizeQuality: "high" as const } : {}) });
    const t = new THREE.Texture(bmp);
    t.flipY = false;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    t.needsUpdate = true;
    owned.push(t);
    const g = new THREE.PlaneGeometry(2050, 1620);
    owned.push(g);
    ground = new THREE.Mesh(g, mat(GROUND_VERT, GROUND_FRAG, { uMap: { value: t }, uGain: { value: new THREE.Vector3(0.72, 0.715, 0.7) } }, { transparent: true }));
    ground.renderOrder = -1;
    ground.position.set(-25, -50, 0);
    scene.add(ground);
  };
  /** The city and the sea round the quarter: the map works without them. */
  const surroundings = async () => {
    const [bmp, buf] = await Promise.all([
      fetch(`${o.base}wide-v1.webp`)
        .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
        .then((b) => {
          if (!ready) bytes(b.size);
          return createImageBitmap(b, { imageOrientation: "flipY", ...(lite ? { resizeWidth: 2048, resizeHeight: 1574, resizeQuality: "high" as const } : {}) });
        }),
      load(`${o.base}wide-v1.bin`, (n) => !ready && bytes(n)),
    ]);
    const c = dead ? null : await readFar(buf, lite, () => dead);
    if (!c || dead) return;
    const t = new THREE.Texture(bmp);
    t.flipY = false;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    t.needsUpdate = true;
    const [x0, y0, x1, y1] = c.box;
    // the open sea goes on north of the picture: its last row is repeated
    const h = y1 - y0;
    const sea = 9000;
    sh.uBox.value.set(x0, y0, x1, y1 + sea);
    (zoneTex.image.data as Uint16Array).set(zoneMap(c.ring));
    zoneTex.needsUpdate = true;
    const g = new THREE.PlaneGeometry(x1 - x0, h + sea);
    const uv = g.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setY(i, (uv.getY(i) * (h + sea)) / h);
    farGround = new THREE.Mesh(g, mat(GROUND_VERT, FARG_FRAG, { uMap: { value: t } }, { transparent: true }));
    farGround.position.set((x0 + x1) / 2, (y0 + y1 + sea) / 2, -0.6);
    farGround.renderOrder = -2;
    scene.add(farGround);
    owned.push(t, g);
    const m = mat(FAR_VERT, FAR_FRAG, { uCity: { value: lin(night ? "8f8778" : "d2d3cd") } });
    for (const q of c.geos) {
      owned.push(q);
      const e = new THREE.Mesh(q, m);
      e.scale.setScalar(0.25);
      scene.add(e);
    }
    ring = c.ring as unknown as number[][];
    // outline of the quarter
    const a = inset(c.ring, 0);
    const b = inset(c.ring, -1);
    const n = a.length;
    const P: number[] = [];
    const E: number[] = [];
    const I: number[] = [];
    a.forEach((v, i) => {
      P.push(v[0], v[1], 1, v[0], v[1], 1);
      E.push(b[i][0] - v[0], b[i][1] - v[1], 0, b[i][0] - v[0], b[i][1] - v[1], 1);
      const j = (i + 1) % n;
      I.push(2 * i, 2 * i + 1, 2 * j + 1, 2 * i, 2 * j + 1, 2 * j);
    });
    const og = new THREE.BufferGeometry();
    og.setAttribute("position", new THREE.BufferAttribute(new Float32Array(P), 3));
    og.setAttribute("edge", new THREE.BufferAttribute(new Float32Array(E), 3));
    og.setIndex(I);
    const om = new THREE.ShaderMaterial({
      vertexShader: "attribute vec3 edge;uniform float uW;void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position+vec3(edge.xy*edge.z*uW,0.),1.);}",
      fragmentShader: "uniform vec3 uC;uniform float uA;void main(){gl_FragColor=vec4(uC,uA);}",
      uniforms: { uW: lineW, uA: lineA, uC: { value: night ? new THREE.Vector3(1, 0.72, 0.29) : new THREE.Vector3(0.09, 0.27, 0.227) } },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    outline = new THREE.Mesh(og, om);
    outline.renderOrder = 3;
    outline.frustumCulled = false;
    scene.add(outline);
    owned.push(og, om);
    // before the first picture the quarter may still be missing: start() draws these shadows
    if (ready) castShadows(-200, -200, 6200, true);
    else sh.uWide.value = 1;
    shadowDirty = true;
    controls.maxDistance = 12500;
    kick();
  };
  const around = () =>
    surroundings().catch(() => {
      // without the city the camera stays near the quarter
      controls.maxDistance = 2100;
      if (wide) setView({ x: -45, y: 62, az: o.view.az, el: 42, dist: 1480 });
      kick();
    });
  const place = (parts: Part[], key: "coarse" | "fine") => {
    for (const p of parts) {
      owned.push(p.geo);
      const l = lms.get(p.k);
      if (!l) continue;
      const m = new THREE.Mesh(p.geo, l.m);
      m.name = p.k;
      m.position.set(p.o[0], p.o[1], 0);
      m.scale.setScalar(0.01);
      l[key] = m;
      l.u.uTop.value = l.it.top;
      scene.add(m);
    }
  };
  const start = async () => {
    await Promise.all([
      texture(),
      load(`${o.base}landmarks-v2.bin`, bytes).then((b) => !dead && place(readLandmarks(b), "coarse")),
      load(`${o.base}city-v2.bin`, bytes).then((b) => {
        if (dead) return;
        const c = readCity(b, lite);
        const m = mat(CITY_VERT, CITY_FRAG, { uCity: city, uRoof: roof });
        for (const g of c.tiles) {
          owned.push(g);
          scene.add(new THREE.Mesh(g, m));
        }
        const n = c.trees[0].length;
        const g = new THREE.IcosahedronGeometry(1, lite ? 1 : 2);
        const at = g.getAttribute("position");
        // three round bulges per axis make the crown uneven
        for (let i = 0; i < at.count; i++) {
          const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
          const s = 0.9 + 0.13 * Math.sin(x * 5.1 + y * 2.3 + 1) * Math.cos(y * 4.7 - z * 1.9) + 0.09 * Math.sin(z * 6.3 + x * 3.1);
          at.setXYZ(i, x * s, y * s, z * s * (z < 0 ? 0.72 : 1));
        }
        g.setAttribute("normal", new THREE.BufferAttribute(Float32Array.from(at.array), 3));
        const tint = new Float32Array(n);
        const im = new THREE.InstancedMesh(g, mat(TREE_VERT, TREE_FRAG, {}), n);
        const M = new THREE.Matrix4();
        for (let i = 0; i < n; i++) {
          const r = c.trees[2][i] / 20;
          const k = c.trees[3][i] / 50;
          tint[i] = (i * 0.6180339) % 1;
          M.makeRotationZ(i * 1.7).scale(new THREE.Vector3(r, r * (0.9 + 0.2 * tint[i]), r * k)).setPosition(c.trees[0][i] / 10, c.trees[1][i] / 10, 1.6 + r * k);
          im.setMatrixAt(i, M);
        }
        g.setAttribute("tint", new THREE.InstancedBufferAttribute(tint, 1));
        im.frustumCulled = false;
        owned.push(g, im);
        scene.add(im);
      }),
      wide && around(),
    ]);
    if (dead) return;
    if (farGround) castShadows(-200, -200, 6200, true);
    ready = true;
    shadowDirty = true;
    o.onProgress?.(1);
    kick();
    o.onReady?.();
    const fine = await load(`${o.base}landmarks-fine-v2.bin`, () => {});
    if (dead) return;
    place(readLandmarks(fine), "fine");
    shadowDirty = true;
    kick();
    if (!wide) await around();
  };
  const done = start();

  return {
    done,
    ready: () => ready,
    view,
    /** Longest distance of the camera: it grows once the wider city is there. */
    max: () => controls.maxDistance,
    pick,
    /** For the still pictures (review/art_deco_map_2026-12-27/3d). */
    raw: { scene, renderer },
    stats: () => ({ frames, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, shadow: shadowAt }),
    kick,
    /** Draws at once, so the canvas can be copied right after. */
    now() {
      cancelAnimationFrame(raf);
      raf = 0;
      frame(performance.now());
    },
    flyTo(b: Partial<View>, ms = 1300) {
      const a = view();
      if (ms <= 0) {
        setView({ ...a, ...b });
        controls.update();
      } else {
        fly = { t: 0, ms, a, b: { ...a, z: 0, ...b } };
        // a long glide (the film) gives way as soon as the reader takes the map
        controls.enabled = ms > 5000;
        last = 0;
      }
      kick();
    },
    setLabels(list: EngineLabel[]) {
      const was = new Map(labels.map((l) => [l.id, l]));
      labels = [...list].sort((a, b) => b.prio - a.prio).map((l) => ({ ...l, w: l.el.offsetWidth, h: l.el.offsetHeight, slot: was.get(l.id)?.slot ?? l.slot ?? 0, dir: was.get(l.id)?.dir ?? -1, on: false }));
      labels.forEach((l) => {
        l.el.style.visibility = "hidden";
      });
      // titles and buttons on the map keep their place: no label goes under them
      const box = o.canvas.getBoundingClientRect();
      kept = [...(o.canvas.parentElement?.querySelectorAll("[data-keep]") ?? [])].map((e) => {
        const r = e.getBoundingClientRect();
        return [r.left - box.left - 6, r.top - box.top - 4, r.right - box.left + 6, r.bottom - box.top + 4];
      });
      kick();
    },
    select(k: string | null) {
      selected = k;
      kick();
    },
    hover: setHover,
    /** Buildings outside the set take the colour of the city. */
    focus(keys: Set<string> | null) {
      lms.forEach((l, k) => (l.fade = keys && !keys.has(k) ? 1 : 0));
      kick();
    },
    stage(k: string, s: Stage) {
      const l = lms.get(k);
      if (l) l.stage = s;
      kick();
    },
    dispose() {
      dead = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      o.canvas.removeEventListener("pointerdown", onDown);
      o.canvas.removeEventListener("pointerup", onUp);
      o.canvas.removeEventListener("pointermove", onMove);
      o.canvas.removeEventListener("pointerleave", onLeave);
      owned.reverse().forEach((d) => d.dispose());
    },
  };
}

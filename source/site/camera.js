// The camera: every pixel fires light rays backwards from the sensor, through the real glass, into the scene,
// and every lamp in the background fires rays forwards through the same glass. Nothing is blurred on purpose.
const Camera = (() => {
  const LENS = `
#define MS 15
uniform vec4 uS[MS];   // curvature, z, half-width, unused
uniform vec4 uG[MS];   // glass behind each surface: Cauchy terms, x<1 means air
uniform int uM, uK;    // surface count, hole sits after surface uK (-1 = in front)
uniform vec4 uStop;    // z, radius, blade count, rotation
uniform float uSensor;
uniform vec2 uHalf;    // half sensor size, mm
uniform vec3 uCrop;    // centre and size of the part of the frame being looked at
uniform uint uFrame;
float idx(int i,float um){vec4 g=uG[i];if(g.x<1.)return 1.;float q=um*um;return g.x+g.y*q+g.z/q+g.w/(q*q);}
bool hole(vec2 p){float r=length(p);if(r>uStop.y)return false;if(uStop.z<3.)return true;
  float a=atan(p.y,p.x)+uStop.w,s=6.2831853/uStop.z;a=abs(mod(a,s)-s*.5);
  float edge=uStop.y*cos(s*.5)/cos(s*.5-a);return r<mix(edge,uStop.y,.35);}
uint pcg(inout uint s){s=s*747796405u+2891336453u;uint w=((s>>((s>>28u)+4u))^s)*277803737u;return (w>>22u)^w;}
float rnd(inout uint s){return float(pcg(s)>>8u)/16777216.;}
bool through(inout vec3 o,inout vec3 d,float um,bool back){
  if(!back&&uK<0){float t=(uStop.x-o.z)/d.z;if(!hole(o.xy+d.xy*t))return false;}
  if(back&&uK==uM-1){float t=(uStop.x-o.z)/d.z;if(!hole(o.xy+d.xy*t))return false;}
  float na=1.;
  for(int j=0;j<MS;j++){if(j>=uM)break;int i=back?uM-1-j:j;vec4 S=uS[i];
    float t=(S.y-o.z)/d.z;vec2 p=o.xy+d.xy*t;
    float F=S.x*dot(p,p),G=d.z-S.x*dot(d.xy,p),q=G*G-S.x*F;if(q<0.)return false;
    float e=F/(G+(back?-1.:1.)*sqrt(q));vec3 h=vec3(p+d.xy*e,d.z*e);
    if(dot(h.xy,h.xy)>S.z*S.z)return false;
    float nb=back?(i>0?idx(i-1,um):1.):idx(i,um);
    vec3 N=vec3(-S.x*h.xy,1.-S.x*h.z);if(!back)N=-N;
    vec3 r=refract(d,N,na/nb);if(dot(r,r)<.5)return false;d=r;na=nb;o=vec3(h.xy,h.z+S.y);
    if((!back&&i==uK)||(back&&i-1==uK)){float s=(uStop.x-o.z)/d.z;if(!hole(o.xy+d.xy*s))return false;}
  }return true;}
vec3 lobe(float um){vec3 a=(um*1000.-vec3(604.,545.,452.))/vec3(26.,24.,18.);return exp(-.5*a*a)/(vec3(26.,24.,18.)*2.5066);}
`;
  // the thing being photographed: a lamp-lit orrery on a table outdoors at night. p = (right, up, distance from lens)
  const SCENE = `
const vec3 SUN=vec3(0.,14.,760.);const float SR=23.;
const float TB=-130.;
const int NP=7;
const vec2 CH=vec2(47.,-34.); // focus chart, 603mm from the lens
const vec4 PL[NP]=vec4[NP](vec4(-60.,4.,782.,7.5),vec4(84.,-8.,838.,13.),vec4(88.,2.,618.,17.),vec4(-96.,-14.,634.,12.),vec4(222.,26.,905.,36.),vec4(-212.,44.,930.,27.),vec4(112.,17.,604.,4.6));
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return .5*vn(p)+.25*vn(p*2.03)+.13*vn(p*4.1)+.07*vn(p*8.2)+.05*vn(p*16.3);}
float sph(vec3 o,vec3 d,vec3 c,float r){vec3 q=o-c;float b=dot(q,d);vec3 w=q-b*d;float h=r*r-dot(w,w);if(h<0.)return 1e9;h=sqrt(h);float t=-b-h;return t>.01?t:(-b+h>.01?-b+h:1e9);}
float cap(vec3 o,vec3 d,vec3 a,vec3 b,float r,out vec3 n){vec3 ba=b-a,oa=o-a;float L=dot(ba,ba),bd=dot(ba,d),bo=dot(ba,oa),A=L-bd*bd;
  // shift the origin close first, single precision needs it
  float t0=max(0.,dot(.5*(a+b)-o,d)-length(ba)-r);oa+=d*t0;bo=dot(ba,oa);
  float rd=dot(d,oa),B=L*rd-bo*bd,C=L*dot(oa,oa)-bo*bo-r*r*L,h=B*B-A*C;if(h<0.)return 1e9;
  float t=(-B-sqrt(h))/A,y=bo+t*bd;if(y<=0.||y>=L||t+t0<.01)return 1e9;n=normalize(oa+t*d-ba*y/L);return t+t0;}
// materials: 0 none 1 table 2 brass 3 lamp 4.. planets, 20 ring
void prim(vec3 o,vec3 d,bool shadow,inout float T,inout vec3 N,inout int M){float t;vec3 n;
  if(d.y<0.){t=(TB-o.y)/d.y;if(t>.01&&t<T){vec3 p=o+d*t;if(p.z<1290.&&p.z>300.&&abs(p.x)<620.){T=t;N=vec3(0,1,0);M=1;}}}
  if(!shadow){t=sph(o,d,SUN,SR);if(t<T){T=t;N=normalize(o+d*t-SUN);M=3;}}
  for(int i=0;i<NP;i++){vec4 P=PL[i];t=sph(o,d,P.xyz,P.w);if(t<T){T=t;N=(o+d*t-P.xyz)/P.w;M=4+i;}
    if(i<6){float y=-58.-float(i)*5.5;vec3 e=vec3(P.x,y,P.z);
      t=cap(o,d,vec3(P.x,y-3.,P.z),P.xyz-vec3(0,P.w*.9,0),1.5,n);if(t<T){T=t;N=n;M=2;}
      t=cap(o,d,vec3(0.,y,SUN.z),e,1.8,n);if(t<T){T=t;N=n;M=2;}
      t=sph(o,d,e,3.6);if(t<T){T=t;N=normalize(o+d*t-e);M=2;}
      // a counterweight on the short end of each arm
      vec3 w=normalize(vec3(-P.x,0.,SUN.z-P.z))*(34.+float(i)*2.);vec3 c=vec3(0.,y,SUN.z)+w;
      t=cap(o,d,vec3(0.,y,SUN.z),c,1.8,n);if(t<T){T=t;N=n;M=2;}
      t=sph(o,d,c,5.);if(t<T){T=t;N=normalize(o+d*t-c);M=2;}}}
  // moon arm
  t=cap(o,d,vec3(88.,-13.5,618.),vec3(112.,-1.,604.),.8,n);if(t<T){T=t;N=n;M=2;}
  t=cap(o,d,vec3(112.,-1.,604.),vec3(112.,13.,604.),.8,n);if(t<T){T=t;N=n;M=2;}
  // column, collars, foot
  t=cap(o,d,vec3(0.,TB,760.),vec3(0.,-9.,760.),7.,n);if(t<T){T=t;N=n;M=2;}
  t=cap(o,d,vec3(0.,-93.,760.),vec3(0.,-53.,760.),9.5,n);if(t<T){T=t;N=n;M=2;}
  {vec3 k=vec3(1.,.62,1.),c=vec3(0.,-138.,760.);vec3 q=(o-c)/k,e=d/k;float l=length(e);t=sph(q,e/l,vec3(0.),46.)/l;if(t<T){T=t;N=normalize((q+e*t)/k);M=2;}}
  t=sph(o,d,vec3(0.,-11.,760.),11.);if(t<T){T=t;N=normalize(o+d*t-vec3(0.,-11.,760.));M=2;}
  // engraved ring: flat top and outer wall
  t=(-104.-o.y)/d.y;if(t>.01&&t<T){vec3 p=o+d*t;float r=length(p.xz-SUN.xz);if(r>226.&&r<256.){T=t;N=vec3(0,1,0);M=20;}}
  {vec2 q=o.xz-SUN.xz;float a=dot(d.xz,d.xz),b=dot(q,d.xz),c=dot(q,q)-256.*256.,h=b*b-a*c;if(h>0.){h=sqrt(h);t=(-b-h)/a;float y=o.y+t*d.y;if(t>.01&&t<T&&y<-104.&&y>-111.){T=t;N=vec3((q+d.xz*t)/256.,0.).xzy;M=2;}}}
  t=(603.-o.z)/d.z;if(t>.01&&t<T){vec2 q=(o+d*t).xy-CH;if(abs(q.x)<17.&&abs(q.y)<17.){T=t;N=vec3(0,0,-1);M=22;}}
  t=cap(o,d,vec3(CH.x,TB,605.2),vec3(CH.x,CH.y+10.,605.2),1.5,n);if(t<T){T=t;N=n;M=2;}
  // Saturn's ring
  {vec3 c=PL[5].xyz,u=normalize(vec3(.28,.93,-.28));t=dot(c-o,u)/dot(d,u);if(t>.01&&t<T){float r=length(o+d*t-c);if(r>34.&&r<56.&&!(r>47.&&r<48.6)){T=t;N=u;M=21;}}}
  // tilted hoop, found by stepping along the ray
  {vec3 c=vec3(0.,-14.,760.);vec3 u=normalize(vec3(.34,.90,.26));vec3 q=o-c;float b=dot(q,d),h=b*b-dot(q,q)+290.*290.;if(h>0.){h=sqrt(h);float s=max(-b-h,.5),e=min(-b+h,T);
    for(int i=0;i<44;i++){if(s>e)break;vec3 p=q+d*s;float y=dot(p,u);float D=length(vec2(length(p-u*y)-282.,y))-2.6;if(D<.12){T=s;vec3 g=p-u*y;g=g/length(g)*282.;N=normalize(p-g);M=2;break;}s+=D*.98;}}}
}
vec3 sky(vec3 d){float e=d.y/max(.2,abs(d.z));vec3 a=mix(vec3(.034,.034,.078),vec3(.004,.013,.040),smoothstep(-.02,.30,e));
  a+=vec3(.190,.070,.052)*exp(-abs(e+.05)*17.);
  float hill=-.055+.018*sin(d.x*9.)+.012*sin(d.x*23.+1.);if(e<hill)a=vec3(.010,.008,.018);return a;}
const vec3 KEY=vec3(-420.,330.,250.);
// light arriving at a point from one of two lamps, picked at random, with a soft shadow. One shadow ray keeps the program small.
vec3 lightAt(vec3 p,vec3 n,bool thin,inout uint s){bool lamp=rnd(s)<.6;vec3 j=vec3(rnd(s),rnd(s),rnd(s))*2.-1.;
  vec3 L=(lamp?SUN+j*SR*.62:KEY+j*55.)-p;float D=length(L);L/=D;float c=dot(n,L),k=1.;if(thin&&c<0.){c=-c;n=-n;k=.5;}if(c<=0.)return vec3(0);
  float T=lamp?D-SR*.7:D;vec3 N;int M=0;prim(p+n*.05,L,true,T,N,M);if(M>0)return vec3(0);
  return k*c/(D*D)*(lamp?vec3(1.,.66,.34)*SR*SR*158.:vec3(.74,.80,1.)*1.35e6);}
// fine engraved lines of latitude and longitude, every st degrees, w degrees wide
float grid(vec3 n,float st,float w){float la=asin(clamp(n.y,-1.,1.))*57.29578,lo=atan(n.x,-n.z)*57.29578,k=1./max(.15,cos(la*.0174533));
  return abs(fract(la/st+.5)-.5)*st<w||(abs(la)<90.-st&&abs(fract(lo/st+.5)-.5)*st<w*k)?1.:0.;}
// craters: x is a hard rim, y the floor
vec2 pits(vec3 q){vec3 c=floor(q);float rim=0.,fl=0.;for(int i=0;i<27;i++){vec3 g=c+vec3(i%3,(i/3)%3,i/9)-1.;float h=h3(g+.7),r=.16+.34*h*h;float d=length(q-g-.2-.6*vec3(h3(g+3.1),h3(g+7.7),h3(g+11.3)));if(d<r)fl=max(fl,h);if(abs(d-r)<.028)rim=1.;}return vec2(rim,fl);}
vec3 pal(int m,vec3 p,vec3 n){
  if(m==4){vec2 c=pits(n*4.2),e=pits(n*9.+5.);vec3 a=mix(vec3(.46,.42,.38),vec3(.62,.57,.51),step(.5,fbm(n*6.)));a*=1.-.32*step(.1,c.y);a=mix(a,vec3(.86,.82,.76),max(c.x,e.x*.7));return a;}
  if(m==5){float f=fbm(n*vec3(2.6,6.,2.6)+fbm(n*3.2)*2.2);vec3 a=mix(vec3(.80,.62,.36),vec3(.97,.88,.68),smoothstep(.35,.65,f));float k=abs(fract(f*15.)-.5);return a*(k<.055?.34:1.);}
  if(m==6){float l=fbm(n*3.1+4.)+.10*(vn(n*34.)-.5)+.05*(vn(n*71.)-.5),c=smoothstep(.565,.60,fbm(n*vec3(5.,10.,5.)+fbm(n*9.)*1.2+9.)+.05*(vn(n*60.)-.5));
    vec3 a=l>.52?mix(vec3(.16,.36,.12),vec3(.66,.52,.28),smoothstep(.54,.66,l+.12*(vn(n*46.)-.5))):mix(vec3(.02,.10,.32),vec3(.06,.30,.50),smoothstep(.42,.52,l));
    if(abs(l-.52)<.006)a=vec3(.03,.025,.02);if(abs(n.y)>.90+.03*vn(n*20.))a=vec3(.9);a=mix(a,vec3(.95),c*.8);return a*(grid(n,15.,.36)>.5?.22:1.);}
  if(m==7){float f=fbm(n*4.+2.)+.08*(vn(n*30.)-.5);vec3 a=mix(vec3(.80,.40,.20),vec3(.90,.55,.32),vn(n*17.));if(f<.47)a=vec3(.36,.15,.09);if(abs(f-.47)<.005)a=vec3(.10,.04,.03);vec2 c=pits(n*5.+1.);a*=1.-.45*c.x;if(n.y>.88+.03*vn(n*16.))a=vec3(.95,.93,.90);return a*(grid(n,20.,.45)>.5?.30:1.);}
  if(m==8){float y=n.y*9.+fbm(n*vec3(5.,14.,5.))*1.5+.12*vn(n*40.),b=sin(y*2.1);vec3 a=b>.35?vec3(.95,.88,.76):b>-.25?vec3(.86,.70,.50):vec3(.62,.36,.21);if(abs(b-.35)<.035||abs(b+.25)<.035)a*=.42;a*=.9+.2*vn(n*vec3(8.,60.,8.));
    vec2 g=vec2(n.x+.36,n.y+.28)/vec2(.24,.11);float r=length(g);if(n.z<0.){if(r<1.)a=mix(vec3(.80,.30,.17),vec3(.66,.20,.11),step(.5,fract(r*3.2)));if(abs(r-1.)<.045)a=vec3(.12,.05,.03);}return a;}
  if(m==9){float b=sin(n.y*17.);vec3 a=b>0.?vec3(.93,.84,.62):vec3(.82,.70,.45);return a*(abs(b)<.07||abs(sin(n.y*51.))<.035?.40:1.);}
  vec2 c=pits(n*3.),e=pits(n*7.+2.);vec3 a=mix(vec3(.50,.49,.47),vec3(.74,.72,.69),step(.48,fbm(n*4.)));return mix(a*(1.-.25*step(.1,c.y)),vec3(.92),max(c.x,e.x*.6));}
vec3 shade(vec3 o,vec3 d,float T,vec3 N,int M,inout uint s,out vec3 ro,out vec3 rd,out vec3 rk){
  rk=vec3(0);vec3 p=o+d*T;if(M==0)return sky(d);if(dot(N,d)>0.)N=-N;
  if(M==3){float c=-dot(N,d);return vec3(1.,.60,.25)*mix(.9,7.5,pow(max(c,0.),2.2))*(.9+.2*vn(p*.35));}
  vec3 amb=mix(vec3(.030,.020,.022),vec3(.028,.036,.075),.5+.5*N.y)+vec3(.085,.047,.026)*max(0.,.35*N.y+.75*N.z)+vec3(.02,.035,.06)*max(0.,-.5*N.z-.5*N.x);
  vec3 E=lightAt(p,N,M==21,s);
  if(M==2||M==20||M==21&&false){
    vec3 tint=vec3(.98,.64,.25);float rough=.05;
    if(M==20){vec2 q=p.xz-SUN.xz;float r=length(q),a=atan(q.y,q.x)*57.29578+180.;float k=abs(fract(a)-.5);float w=57.3*.42/r;
      float len=mod(floor(a),10.)<.5?1.:mod(floor(a),5.)<.5?.7:.42;float ink=step(.5-w,k)*step(r,229.+len*13.)*step(230.,r);
      float a2=floor(a/10.);vec2 g=vec2((fract(a/10.)-.5)*40.,(r-248.));ink=max(ink,step(abs(length(g*vec2(1.,1.))-(2.2+1.6*h1(a2))),.35)*step(h1(a2+3.),.8));ink=max(ink,step(abs(r-228.),.25));ink=max(ink,step(abs(r-254.),.25));
      if(ink>.5)return vec3(.05,.03,.02)*(E+amb*3.);rough=.09;}
    vec3 j=vec3(rnd(s),rnd(s),rnd(s))*2.-1.;rd=normalize(reflect(d,N)+j*rough);if(dot(rd,N)<0.)rd=reflect(rd,N);ro=p+N*.06;rk=tint*.85;
    return tint*(E*.34/3.14+amb*.6);}
  if(M==22){vec2 q=p.xy-CH,c=abs(q);float r=length(q),a=atan(q.y,q.x),v=.84;
    if(r<12.2)v=r<.45?.03:(sin(a*36.)>0.?.84:.03);else if(r<12.7)v=.03;
    // bars in the corners: 1, 2, 3 and 4 pairs a millimetre, two ways round
    vec2 k=c-vec2(13.3);if(max(abs(k.x),abs(k.y))<2.3){float f=q.x<0.?(q.y>0.?1.:2.):(q.y>0.?3.:4.);v=abs(k.x)<.12?.84:sin((k.x>0.?q.x:q.y)*f*6.2831853)>0.?.84:.03;}
    if(max(c.x,c.y)>16.4)v=.03;
    return vec3(v)*(E/3.14+amb*1.6);}
  if(M==1){float g=fbm(vec3(p.x*.012+fbm(p*.004)*3.,p.z*.10,3.)),pl=floor((p.x+900.)/118.);float seam=smoothstep(.9,.3,abs(fract((p.x+900.)/118.)-.5)*118.<58.2?1.:0.);
    vec3 a=mix(vec3(.17,.075,.040),vec3(.40,.21,.105),g)*(.75+.5*h1(pl))*(1.-.8*seam);float f=.035+.75*pow(max(0.,1.-max(0.,-d.y)),5.);
    vec3 j=vec3(rnd(s),rnd(s),rnd(s))*2.-1.;rd=normalize(reflect(d,N)+j*.035);rd.y=abs(rd.y);ro=p+N*.06;rk=vec3(f*.8);return a*(E/3.14+amb*.9);}
  vec3 a=M==21?(vec3(.88,.77,.56)*(abs(fract(length(p-PL[5].xyz)*.62)-.5)<.10?.38:fract(length(p-PL[5].xyz)*.155)<.5?1.:.78)):pal(M,p,N);
  float fr=.03+.5*pow(max(0.,1.-max(0.,-dot(N,d))),5.);rd=reflect(d,N);ro=p+N*.06;rk=vec3(fr);
  return a*(E/3.14+amb);}
`;
  const NLAMP = 200;
  const LAMPS = `
// lamp k: position, colour x strength. 0-44 hang on three wires, the rest are the town
void lamp(int k,inout uint s,out vec3 p,out vec3 c){float f=float(k);
  if(k<45){int w=k/15;float u=(float(k-w*15)+.5)/15.,z=w==0?2350.:w==1?3500.:5100.,W=w==0?1750.:w==1?2700.:3900.;
    float x=(u-.5)*W,sag=pow(abs(fract(u*(w==0?2.:3.)+.21*float(w))-.5)*2.,2.);float y=(w==0?265.:w==1?330.:640.)+sag*(w==0?210.:w==1?300.:300.)+x*(w==1?-.08:.06);
    vec3 j=vec3(rnd(s),rnd(s),rnd(s))-.5;p=vec3(x,y,z+x*(w==1?.25:-.2))+j*26.;
    c=mix(vec3(1.,.52,.18),vec3(1.,.70,.36),h1(f))*(.75+.5*h1(f+7.))*(w==0?1.5e3:w==1?2.4e3:4.2e3);}
  else{float a=h1(f*1.7),z=mix(3.5e4,2.2e5,h1(f+31.)*h1(f+31.)),e=-.088+.115*pow(h1(f+77.),1.7);p=vec3((a-.5)*.86*z,e*z,z);float q=h1(f+5.);
    c=q<.46?vec3(1.,.55,.20):q<.64?vec3(1.,.86,.66):q<.76?vec3(.42,.86,1.):q<.86?vec3(1.,.16,.12):q<.94?vec3(.25,1.,.62):vec3(.95,.35,.85);
    c*=(.25+1.6*pow(h1(f+13.),3.))*3.6e-5*z*z;}
}
bool blocked(vec3 o,vec3 d,float T){for(int i=0;i<NP;i++)if(sph(o,d,PL[i].xyz,PL[i].w)<T)return true;vec3 n;
  if(sph(o,d,SUN,SR)<T)return true;{float t=(603.-o.z)/d.z;vec2 q=abs((o+d*t).xy-CH);if(t<T&&max(q.x,q.y)<17.)return true;}if(cap(o,d,vec3(0.,TB,760.),vec3(0.,-9.,760.),7.,n)<T)return true;
  if(d.y<0.){float t=(TB-o.y)/d.y;if(t<T&&o.z+d.z*t<1290.&&o.z+d.z*t>300.)return true;}
  vec3 c=PL[5].xyz,u=normalize(vec3(.28,.93,-.28));float t=dot(c-o,u)/dot(d,u);if(t>0.&&t<T){float r=length(o+d*t-c);if(r>34.&&r<56.)return true;}return false;}
`;
  const HEAD = '#version 300 es\nprecision highp float;precision highp int;\n';
  const quadVS = HEAD + 'void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}';
  const traceFS = HEAD + LENS + SCENE + `
uniform vec2 uRes;uniform vec4 uPB[12];uniform float uExp;uniform int uSpp;out vec4 O;
vec3 radiance(vec3 o,vec3 d,inout uint s){vec3 sum=vec3(0),k=vec3(1);
  for(int b=0;b<2;b++){float T=1e8;vec3 N,ro,rd,rk;int M=0;prim(o,d,false,T,N,M);vec3 c=shade(o,d,T,N,M,s,ro,rd,rk);
    if(b==1){if(rk.x>.3)c+=rk*vec3(.05,.035,.03);
      if(M==0){float g=smoothstep(.965,1.,vn(vec3(d.xy/max(.1,abs(d.z))*26.,d.z>0.?1.:7.)));c+=vec3(1.,.6,.28)*g*3.+vec3(.20,.16,.20)*smoothstep(.2,.95,d.y)+vec3(.55,.60,.75)*smoothstep(.90,.985,dot(d,normalize(vec3(-.62,.55,-.55))));}
      c=min(c,vec3(7.));}
    sum+=k*c;if(rk.x+rk.y+rk.z<=.02)break;k=rk;o=ro;d=rd;}
  return sum;}
void main(){uvec2 q=uvec2(gl_FragCoord.xy);uint s=q.x*1973u+q.y*9277u+uFrame*26699u;pcg(s);
  uint s0=q.x*7919u+q.y*104729u+17u;pcg(s0);vec4 cp=vec4(rnd(s0),rnd(s0),rnd(s0),rnd(s0));vec3 sum=vec3(0);
  for(int k=0;k<uSpp;k++){float n=float(uFrame)*float(uSpp)+float(k);vec4 u=fract(cp+n*vec4(.7548776662,.5698402910,.8191725134,.6180339887));
    vec2 uv=(gl_FragCoord.xy+vec2(u.z,rnd(s)))/uRes*2.-1.;uv=uCrop.xy+uv*uCrop.z;vec2 P=-uv*uHalf;                       // the picture lands upside down
    float r=length(P);vec2 e=r>1e-4?P/r:vec2(0,1);float b=clamp(r/21.8*11.,0.,10.999);int i=int(b);vec4 B0=uPB[i],B1=uPB[i+1];
    float X=max(B0.x,B1.x),lo=min(B0.y,B1.y),hi=max(B0.z,B1.z);float lx=mix(-X,X,u.x),ly=mix(lo,hi,u.y);
    vec2 L=e*ly+vec2(-e.y,e.x)*lx;float h=uSensor-uS[uM-1].y;vec3 o0=vec3(P,uSensor),d0=normalize(vec3(L-P,-h));
    float w=pow(-d0.z,4.)*2.*X*(hi-lo)/(h*h);
    float jw=(u.w-.5)*2.;vec3 ums=vec3(.604+.040*jw,.545+.036*jw,.452+.028*jw);
    for(int c=0;c<3;c++){vec3 o=o0,d=d0;if(!through(o,d,ums[c],true))continue;
      vec3 wo=vec3(o.xy,-o.z),wd=vec3(d.xy,-d.z);uint sc=s;vec3 v=radiance(wo,wd,sc);float g=v[c]*w;if(g>=0.&&g<1e5)sum[c]+=g;}
    pcg(s);}
  O=vec4(sum*uExp/float(uSpp),1.);}`;
  const splatVS = HEAD + LENS + SCENE + LAMPS + `
uniform vec2 uRes;uniform float uExp,uPer;uniform vec2 uFront;uniform float uDpr;out vec3 vC;
void main(){int k=gl_VertexID%${NLAMP};uint s=uint(gl_VertexID)*747796405u+uFrame*2891336453u;pcg(s);pcg(s);gl_Position=vec4(9,9,9,1);gl_PointSize=1.;vC=vec3(0);
  vec3 p,c;lamp(k,s,p,c);float a=rnd(s)*6.2831853,r=sqrt(rnd(s))*uFront.y;vec3 A=vec3(r*cos(a),r*sin(a),uFront.x),o=vec3(p.xy,-p.z);
  vec3 d=A-o;float D=length(d);d/=D;float um=mix(.40,.69,rnd(s));vec3 w=lobe(um)*290.;
  if(blocked(vec3(A.xy,-A.z),vec3(-d.xy,d.z),D))return;
  vec3 oo=A-d*8.;if(!through(oo,d,um,false))return;float t=(uSensor-oo.z)/d.z;vec2 P=oo.xy+d.xy*t;
  vec2 ndc=(-P/uHalf-uCrop.xy)/uCrop.z;if(abs(ndc.x)>1.||abs(ndc.y)>1.)return;gl_Position=vec4(ndc,0,1);
  float px=4.*uHalf.x*uHalf.y*uCrop.z*uCrop.z/(uRes.x*uRes.y);vC=c*w*(3.14159*uFront.y*uFront.y*d.z/(D*D))/uPer/px*uExp;}`;
  const splatFS = HEAD + 'in vec3 vC;out vec4 O;void main(){O=vec4(vC,0);}';
  const accFS = HEAD + 'uniform sampler2D a,b,c;uniform float k;out vec4 O;void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec3 n=texelFetch(b,p,0).rgb+texelFetch(c,p,0).rgb;O=vec4(mix(texelFetch(a,p,0).rgb,min(n,vec3(4e3)),k),1);}';
  const showFS = HEAD + `uniform sampler2D a;uniform vec2 uRes,uOut;out vec4 O;
vec3 f(vec3 x){x*=.92;return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec2 u=gl_FragCoord.xy/uOut;vec3 c=texture(a,u).rgb;float l=dot(c,vec3(.25,.6,.15));c=mix(vec3(l),c,1.06);c=max(c,0.);c=f(c);O=vec4(pow(c,vec3(1./2.2)),1);}`;
  async function create(canvas, onfail) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) { onfail('This browser cannot run the live camera.'); return null; }
    const f32 = !!gl.getExtension('EXT_float_blend'); gl.getExtension('OES_texture_float_linear');
    const prog = (v, f, n) => { const P = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const S = gl.createShader(t); gl.shaderSource(S, s); gl.compileShader(S); gl.attachShader(P, S); P['s' + t] = S; } gl.linkProgram(P); P.n = n; P.u = {}; return P; };
    const progs = [prog(quadVS, traceFS, 'trace'), prog(splatVS, splatFS, 'splat'), prog(quadVS, accFS, 'acc'), prog(quadVS, showFS, 'show')], [pT, pS, pA, pO] = progs;
    const par = gl.getExtension('KHR_parallel_shader_compile');
    if (par) while (!progs.every(P => gl.getProgramParameter(P, par.COMPLETION_STATUS_KHR))) await new Promise(r => setTimeout(r, 60));
    for (const P of progs) if (!gl.getProgramParameter(P, gl.LINK_STATUS)) { console.error(P.n, gl.getProgramInfoLog(P), gl.getShaderInfoLog(P['s' + gl.VERTEX_SHADER]), gl.getShaderInfoLog(P['s' + gl.FRAGMENT_SHADER])); onfail('The camera could not start on this graphics chip.'); return null; }
    const U = (P, n) => n in P.u ? P.u[n] : (P.u[n] = gl.getUniformLocation(P, n));
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    let W = 0, H = 0, T = {}, frame = 0, seq = 1, st = null;
    const tex = half => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, half ? gl.RGBA16F : gl.RGBA32F, W, H, 0, gl.RGBA, half ? gl.HALF_FLOAT : gl.FLOAT, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, half ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_MAG_FILTER, half ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f }; };
    const linear = !!gl.getExtension('OES_texture_float_linear');
    function size(w, h) { if (w === W && h === H) return; for (const k in T) { gl.deleteTexture(T[k].t); gl.deleteFramebuffer(T[k].f); } W = w; H = h; T = { now: tex(true), sp: tex(!f32), a: tex(false), b: tex(false) }; if (linear) for (const k of ['a', 'b']) { gl.bindTexture(gl.TEXTURE_2D, T[k].t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); } frame = 0; }
    // state: {lens (built), sensor, stopR, blades, expo, bounds}
    function set(s) { st = s; frame = 0; }
    function lensUniforms(P) {
      const L = st.lens, a = new Float32Array(60), g = new Float32Array(60);
      L.S.forEach((s, i) => { a.set([s.c, s.z, s.h, 0], i * 4); if (s.g) g.set(st.glass[s.g].slice(0, 4), i * 4); });
      gl.uniform4fv(U(P, 'uS'), a); gl.uniform4fv(U(P, 'uG'), g); gl.uniform1i(U(P, 'uM'), L.S.length); gl.uniform1i(U(P, 'uK'), L.sk);
      gl.uniform4f(U(P, 'uStop'), L.stopZ, st.stopR, st.blades, .3); gl.uniform1f(U(P, 'uSensor'), st.sensor); gl.uniform2f(U(P, 'uHalf'), 18, 18 * H / W); gl.uniform1ui(U(P, 'uFrame'), seq >>> 0); gl.uniform2f(U(P, 'uRes'), W, H); { const c = st.crop || [0, 0, 1]; gl.uniform3f(U(P, 'uCrop'), c[0], c[1], c[2]); } gl.uniform1f(U(P, 'uExp'), st.expo);
    }
    const bind = (P, n, t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(U(P, n), i); };
    function step(spp, per) {
      if (!st) return; seq++; gl.viewport(0, 0, W, H); gl.disable(gl.BLEND);
      gl.useProgram(pT); lensUniforms(pT); gl.uniform4fv(U(pT, 'uPB'), st.bounds); gl.uniform1i(U(pT, 'uSpp'), spp); gl.bindFramebuffer(gl.FRAMEBUFFER, T.now.f); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.useProgram(pS); lensUniforms(pS); gl.uniform1f(U(pS, 'uPer'), per); const L = st.lens, s0 = L.S[0];
      const f = L.sk < 0 ? [L.stopZ, st.stopR * 1.02] : [Math.min(0, s0.c * s0.h * s0.h / 2) - .1, s0.h * 1.12]; gl.uniform2f(U(pS, 'uFront'), f[0], f[1]);
      gl.bindFramebuffer(gl.FRAMEBUFFER, T.sp.f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArrays(gl.POINTS, 0, NLAMP * per); gl.disable(gl.BLEND);
      frame++; gl.useProgram(pA); bind(pA, 'a', T.a.t, 0); bind(pA, 'b', T.now.t, 1); bind(pA, 'c', T.sp.t, 2); gl.uniform1f(U(pA, 'k'), 1 / frame); gl.bindFramebuffer(gl.FRAMEBUFFER, T.b.f); gl.drawArrays(gl.TRIANGLES, 0, 3); [T.a, T.b] = [T.b, T.a];
    }
    function show() { gl.useProgram(pO); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); bind(pO, 'a', T.a.t, 0); gl.uniform2f(U(pO, 'uOut'), canvas.width, canvas.height); gl.uniform2f(U(pO, 'uRes'), W, H); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    return { gl, size, set, step, show, finish: () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)), get frame() { return frame; }, get w() { return W; } };
  }
  // things a focus puller would mark, in the same space as the scene
  const MARKS = [['focus chart', 603, 47, -34], ['Earth', 618 - 15, 88, 2], ['Mars', 634 - 11, -96, -14], ['the lamp', 760 - 23, 0, 14], ['Venus', 838 - 13, 84, -8], ['Jupiter', 905 - 36, 222, 26], ['Saturn', 930 - 27, -212, 44], ['string lights', 2350, 300, 420], ['the town', 60000, 9000, -3000]];
  return { create, MARKS };
})();

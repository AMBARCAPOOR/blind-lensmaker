// The Blind Lensmaker - evolves camera lenses from one flat pane of glass.
// Knows: Snell's law, a glass catalogue, and where each ray ought to land. Nothing else.
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <cstring>
#include <vector>
#include <string>
#include <random>
#include <algorithm>
#include <map>
#include <unordered_map>
#include <chrono>
using namespace std;
typedef double D;
struct Glass{char name[24];D nd,v,n[3],co[4];};
static vector<Glass> G;
static const D FL=50, FNO=2.0, IMGH=21.63;          // 50mm, f/2, full-frame corner
static const D EPR=FL/FNO/2;                          // entrance beam radius on axis
static const D BACK=28, TOTAL=82, MAXR=30;            // clearance to sensor, length, element half-width
static const int NF=5,NW=3,NP=12,NR=NF*NW*NP, MAXS=16;
static const D FH[NF]={0,.40,.65,.85,1.0};
static const D FW[NF]={1.4,1.2,1.0,.7,.4};
static const D WW[NW]={.8,1.2,.9};
static const D VIG[NF]={1,.94,.84,.74,.66};           // how much of the beam height survives toward the corner
struct Lens{int m;D c[MAXS],t[MAXS];int g[MAXS];int sk;D sd;}; // g[i]: glass after surface i (-1 air). stop: sd mm after surface sk (sk=-1: in front, sd<0 distance to surf 0)
static D px[NP],py[NP],pw[NP],fcos[NF],fsin[NF];
static void init(){
  // 3 Gauss-Legendre rings (area) x 4 half-pupil angles
  const D r2[3]={.1127016654,.5,.8872983346}, w[3]={.2777777778,.4444444444,.2777777778};int k=0;
  for(int i=0;i<3;i++)for(int j=0;j<4;j++){D a=M_PI*(j+.5)/4;px[k]=sqrt(r2[i])*sin(a);py[k]=sqrt(r2[i])*cos(a);pw[k]=w[i]/4;k++;}
  for(int f=0;f<NF;f++){D th=atan(FH[f]*IMGH/FL);fcos[f]=cos(th);fsin[f]=sin(th);}
}
static inline D nx(const Lens&L,int i,int w){int g=L.g[i];return g<0?1.0:G[g].n[w];}
static inline D nd(const Lens&L,int i){int g=L.g[i];return g<0?1.0:G[g].nd;}
// paraxial position of the entrance pupil (image of the hole seen from the front), measured from surface 0
static D pupil(const Lens&L,D&stopR,D zep_in=1e99){
  D z; // trace from stop centre backwards
  if(L.sk<0) z=L.sd; else{
    D y=0,u=1; // moving left: use reversed trace
    D d=L.sd; y=u*d; // height at surface sk
    for(int i=L.sk;i>=0;i--){D n1=nd(L,i),n0=i?nd(L,i-1):1.0; // going from medium i to medium i-1 leftwards; u positive = diverging from axis while moving left
      // refraction: n0 u' = n1 u + y*(n0-n1)*c   (leftward travel)
      u=(n1*u+y*(n0-n1)*L.c[i])/n0; if(i) y=y+u*L.t[i-1];}
    z=fabs(u)<1e-9?1e6:y/u; // where the back-projected ray crosses the axis, measured right of surface 0
  }
  // marginal ray forward to find the hole radius
  D y=EPR,u=0; if(L.sk>=0){for(int i=0;i<=L.sk;i++){D n0=i?nd(L,i-1):1.0,n1=nd(L,i);u=(n0*u-y*(n1-n0)*L.c[i])/n1;if(i<L.sk)y+=u*L.t[i];}y+=u*L.sd;}
  stopR=fabs(y);return z;
}
struct Eval{D rms,F;bool ok;D sdm[MAXS];D stopR,zep;D spot[NF];D cen[NF];int nres;D cost;};
static const int MAXRES=NR*2+NF+4*MAXS+16;
// residuals
static void evaluate(const Lens&L,Eval&E,D*res){
  alignas(64) D x[NR],y[NR],l[NR],mm[NR],n[NR];alignas(64) D bad[NR];
  E.zep=pupil(L,E.stopR);D zp=E.zep; if(zp>200)zp=200; if(zp<-200)zp=-200;
  int k=0;
  for(int w=0;w<NW;w++)for(int f=0;f<NF;f++)for(int p=0;p<NP;p++,k++){
    // beam perpendicular to its direction, centred on pupil centre
    D yy=py[p]*EPR*VIG[f],xx=px[p]*EPR; D S=fsin[f],C=fcos[f];
    // field goes up at the image -> light comes from below (dir M=+S gives y'=f tan)
    D X=xx,Y=yy*C,Z=zp-yy*S; // point in disc
    D d=-Z/C; x[k]=X;y[k]=Y+S*d;l[k]=0;mm[k]=S;n[k]=C;bad[k]=0;}
  for(int i=0;i<L.m;i++){
    D c=L.c[i],t=L.t[i];D mx=0;D sag[NR];
    for(int w=0,k0=0;w<NW;w++,k0+=NF*NP){
      D n0=i?nx(L,i-1,w):1.0,n1=nx(L,i,w),q=n0/n1,q2=q*q;
      for(int k=k0;k<k0+NF*NP;k++){
        D F=c*(x[k]*x[k]+y[k]*y[k]),g=n[k]-c*(l[k]*x[k]+mm[k]*y[k]);
        D ds=g*g-c*F; D b=ds<1e-3?1.0:0.0; ds=ds<1e-3?1e-3:ds; D ci=sqrt(ds);
        D dl=F/(g+ci); D Xx=x[k]+l[k]*dl,Yy=y[k]+mm[k]*dl,Zz=n[k]*dl;
        D s2=1-q2*(1-ds); b+=s2<1e-3?1.0:0.0; s2=s2<1e-3?1e-3:s2; D cp=sqrt(s2);
        D K=cp-q*ci; D l2=q*l[k]-c*K*Xx,m2=q*mm[k]-c*K*Yy,n2=q*n[k]-c*K*Zz+K;
        n2=n2<.05?.05:n2;
        D Dd=(t-Zz)/n2; x[k]=Xx+l2*Dd;y[k]=Yy+m2*Dd;l[k]=l2;mm[k]=m2;n[k]=n2;bad[k]+=b;
        D r2=Xx*Xx+Yy*Yy; sag[k]=r2;}
    }
    for(int k=0;k<NR;k++)mx=max(mx,sag[k]);
    E.sdm[i]=sqrt(mx);
  }
  // now x,y at the sensor
  int r=0;D tot=0,wsum=0;D nb=0;for(int k=0;k<NR;k++)nb+=bad[k]>0;E.ok=nb==0;
  for(int f=0;f<NF;f++){
    D cy=0,sw=0;k=f*NP;
    for(int w=0;w<NW;w++)for(int p=0;p<NP;p++){D W=WW[w]*pw[p];cy+=W*y[k+w*NF*NP+p];sw+=W;}
    cy/=sw;D v=0;
    for(int w=0;w<NW;w++)for(int p=0;p<NP;p++){int q=k+w*NF*NP+p;D W=sqrt(WW[w]*pw[p]/sw*FW[f]);
      D ex=x[q],ey=y[q]-cy; ex=ex>60?60:ex<-60?-60:ex;ey=ey>60?60:ey<-60?-60:ey; res[r++]=W*ex;res[r++]=W*ey;v+=WW[w]*pw[p]/sw*(ex*ex+ey*ey);}
    E.spot[f]=sqrt(v);tot+=FW[f]*v;wsum+=FW[f];E.cen[f]=cy;
    if(f){D e=(cy-FH[f]*IMGH);res[r++]=.05*e*sqrt(FW[f]);tot+=.0025*e*e*FW[f];}
  }
  E.rms=sqrt(tot/wsum);
  auto pen=[&](D v,D w){res[r++]=v>0?w*v:0;};
  auto sg=[&](int i,D h){D c=L.c[i],q=1-c*c*h*h;if(q<.02)q=.02;return c*h*h/(1+sqrt(q));};
  D len=0;
  for(int i=0;i<L.m;i++){
    if(i<L.m-1){D h=max(E.sdm[i],E.sdm[i+1]);D e=L.t[i]+sg(i+1,min(h,MAXR+4.))-sg(i,min(h,MAXR+4.));
      if(L.g[i]>=0)pen(1.0-e,.3);else pen(.15-e,.3);len+=L.t[i];}
    pen(E.sdm[i]-MAXR,.3);pen(fabs(L.c[i])*E.sdm[i]-.86,8);
  }
  D last=L.t[L.m-1]-max(0.,sg(L.m-1,E.sdm[L.m-1]));pen(BACK-last,.2);
  pen(len+(L.sk<0?-L.sd:0)-TOTAL,.1);
  if(L.sk>=0){D h=E.stopR;pen(.6-(L.sd-sg(L.sk,h)),.3); if(L.sk<L.m-1)pen(.6-(L.t[L.sk]-L.sd+sg(L.sk+1,h)),.3);}
  else pen(.6+L.sd-min(0.,sg(0,E.stopR)),.3);
  pen(nb,.5);
  E.nres=r;D F=0;for(int i=0;i<r;i++)F+=res[i]*res[i];E.F=F;
}
static bool INSIDE=false;
static int nel(const Lens&L){int e=0;for(int i=0;i<L.m;i++)e+=L.g[i]>=0;return e;}
static int nair(const Lens&L){int a=0;for(int i=0;i<L.m;i++){bool A=(i?L.g[i-1]>=0:false),B=L.g[i]>=0;a+=(A!=B);}return a;}
static D score(const Lens&L,Eval&E){return sqrt(E.F/ (1.4+1.2+1+.7+.4))*(1+.012*nel(L)+.006*nair(L))*(INSIDE&&(L.sk<0||L.sk>=L.m-1)?1.5:1);}
struct RNG{mt19937_64 e;D u(){return uniform_real_distribution<D>(0,1)(e);}D n(){return normal_distribution<D>()(e);}int i(int k){return (int)(u()*k)%k;}};
static void clampL(Lens&L){for(int i=0;i<L.m;i++){L.c[i]=min(.12,max(-.12,L.c[i]));
   if(i<L.m-1){D lo=L.g[i]>=0?1.2:.15,hi=L.g[i]>=0?13:30;L.t[i]=min(hi,max(lo,L.t[i]));}else L.t[i]=min(120.,max(5.,L.t[i]));}
  if(L.sk>=0&&L.sk<L.m-1)L.sd=min(L.t[L.sk]-.2,max(.2,L.sd));else if(L.sk>=0)L.sd=min(15.,max(.5,L.sd));else L.sd=max(-15.,min(-.5,L.sd));}
// damped least squares by finite differences: "childhood"
static D grow(Lens&L,Eval&E,int its,D&lam,D Fw=1e30){
  static thread_local vector<D> J,r0(MAXRES),r1(MAXRES);
  evaluate(L,E,r0.data());
  for(int it=0;it<its;it++){
    if((it==5&&E.F>6*Fw)||(it==11&&E.F>2.2*Fw))break;
    int nv=2*L.m+1,nr=E.nres;J.assign(nv*nr,0);
    Lens T;Eval e;
    for(int v=0;v<nv;v++){T=L;D h;if(v<L.m){h=1e-6;T.c[v]+=h;}else if(v<2*L.m){h=1e-4;T.t[v-L.m]+=h;}else{h=1e-4;T.sd+=h;}
      evaluate(T,e,r1.data());for(int i=0;i<nr;i++)J[v*nr+i]=(r1[i]-r0[i])/h;}
    vector<D>A(nv*nv),g(nv);
    for(int a=0;a<nv;a++){D s=0;for(int i=0;i<nr;i++)s+=J[a*nr+i]*r0[i];g[a]=s;for(int b=0;b<=a;b++){D q=0;const D*p1=&J[a*nr],*p2=&J[b*nr];for(int i=0;i<nr;i++)q+=p1[i]*p2[i];A[a*nv+b]=A[b*nv+a]=q;}}
    bool done=false;
    for(int tr=0;tr<5&&!done;tr++){
      vector<D>M=A,d=g;
      for(int a=0;a<nv;a++){D sc=a<L.m?1e2:1e-3;M[a*nv+a]+=lam*(A[a*nv+a]+sc*1e-2)+1e-12;}
      // cholesky
      bool ok=true;
      for(int a=0;a<nv&&ok;a++)for(int b=0;b<=a;b++){D s=M[a*nv+b];for(int k=0;k<b;k++)s-=M[a*nv+k]*M[b*nv+k];if(a==b){if(s<=0){ok=false;break;}M[a*nv+a]=sqrt(s);}else M[a*nv+b]=s/M[b*nv+b];}
      if(ok){for(int a=0;a<nv;a++){D s=d[a];for(int k=0;k<a;k++)s-=M[a*nv+k]*d[k];d[a]=s/M[a*nv+a];}
        for(int a=nv-1;a>=0;a--){D s=d[a];for(int k=a+1;k<nv;k++)s-=M[k*nv+a]*d[k];d[a]=s/M[a*nv+a];}
        T=L;for(int v=0;v<nv;v++){if(v<L.m)T.c[v]-=max(-.02,min(.02,d[v]));else if(v<2*L.m)T.t[v-L.m]-=max(-6.,min(6.,d[v]));else T.sd-=max(-4.,min(4.,d[v]));}
        clampL(T);evaluate(T,e,r1.data());
        if(e.F<E.F){D gain=(E.F-e.F)/E.F;L=T;E=e;swap(r0,r1);lam=max(1e-9,lam*.25);done=true;if(gain<1e-5)return E.F;break;}
      }
      lam=min(1e6,lam*5);
    }
    if(!done)break;
  }
  return E.F;
}
struct Ind{Lens L;D s;int id,par,gen;D lam;char mut[12];string sig;int age;};
// name a design by the bending power of each piece of glass, front to back, with | for the hole
static string sigOf(const Lens&L){string s;if(L.sk<0)s="|";
  for(int i=0;i<L.m;i++){if(L.g[i]>=0){D n=G[L.g[i]].nd,c1=L.c[i],c2=L.c[i+1];D ph=(n-1)*(c1-c2+(n-1)/n*L.t[i]*c1*c2);
      if(s.size()&&s.back()!='|'&&i&&L.g[i-1]>=0)s+='.'; s+=fabs(ph)<.0012?'0':ph>0?'+':'-';}
    if(L.sk==i)s+='|';}
  return s;}
static void insS(Lens&L,int at,int cnt){for(int i=L.m-1;i>=at;i--){L.c[i+cnt]=L.c[i];L.t[i+cnt]=L.t[i];L.g[i+cnt]=L.g[i];}L.m+=cnt;}
static void delS(Lens&L,int at,int cnt){for(int i=at;i+cnt<L.m;i++){L.c[i]=L.c[i+cnt];L.t[i]=L.t[i+cnt];L.g[i]=L.g[i+cnt];}L.m-=cnt;}
static bool birth(Lens&L,RNG&R){ if(L.m+2>MAXS-1)return false;
  // a thin powerless shell slips into a random air gap (or in front, or behind)
  vector<int>gaps;gaps.push_back(-1);for(int i=0;i<L.m;i++)if(L.g[i]<0)gaps.push_back(i);
  int k=gaps[R.i(gaps.size())];int gl=R.i(G.size());D th=2;
  D c=k<0?L.c[0]:(k==L.m-1?L.c[k]:(R.u()<.5?L.c[k]:L.c[k+1]));if(R.u()<.25)c=0;
  if(k<0){insS(L,0,2);L.c[0]=L.c[1]=c;L.t[0]=th;L.g[0]=gl;L.t[1]=.4;L.g[1]=-1;if(L.sk>=0)L.sk+=2;else if(R.u()<.5){L.sk=1;L.t[1]=2;L.sd=1;}return true;}
  D gap=L.t[k];insS(L,k+1,2);
  if(L.sk==k){ // hole lives in this gap: choose the side
    if(R.u()<.5){L.t[k]=.4;L.c[k+1]=L.c[k+2]=c;L.t[k+1]=th;L.g[k+1]=gl;L.t[k+2]=gap;L.g[k+2]=-1;L.sk=k+2;}
    else{L.c[k+1]=L.c[k+2]=c;L.t[k+1]=th;L.g[k+1]=gl;L.t[k+2]=k+2==L.m-1?max(5.,gap-th-1):.4;L.g[k+2]=-1;L.t[k]=(k+2==L.m-1)?max(1.,L.sd+1):gap;}
  }else{ if(L.sk>k)L.sk+=2; if(k+2==L.m-1){L.t[k]=.4;L.t[k+2]=max(5.,gap-th-.4);}else{D a=R.u()<.5?.4:max(.4,gap*.5);L.t[k]=a;L.t[k+2]=max(.4,gap-a-th*.5);}
    L.c[k+1]=L.c[k+2]=c;L.t[k+1]=th;L.g[k+1]=gl;L.g[k+2]=-1;}
  return true;}
static bool death(Lens&L,RNG&R){int e=nel(L);if(e<2)return false;int w=R.i(e),i=0;for(;i<L.m;i++)if(L.g[i]>=0&&w--==0)break;
  bool cl=i&&L.g[i-1]>=0,cr=L.g[i+1]>=0;
  if(cl||cr){int d=cl&&!cr?i:(cr&&!cl?i:i);if(L.sk>=d)L.sk--;D t=L.t[i];
     if(cl&&!cr){ // remove surface i, previous glass reaches surface i+1
        delS(L,i,1);L.t[i-1]+=0; }else{delS(L,i,1);} (void)t; return true;}
  // singlet: remove both surfaces, merge gaps
  if(L.sk==i-1&&i>0){ if(i+1==L.m-1){D b=L.t[i+1];delS(L,i,2);L.t[L.m-1]=b+2;}else{L.t[i-1]+=L.t[i+1]+1;delS(L,i,2);} }
  else if(L.sk==i+1){ D sd=L.sd; if(i==0){delS(L,0,2);L.sk=-1;L.sd=-1;}else{D g0=L.t[i-1];D b=L.t[i+1];L.sk=i-1;L.sd=g0+1+sd;L.t[i-1]=g0+1+b;D keep=L.t[i-1];delS(L,i,2);L.t[i-1]=keep;} }
  else{ if(L.sk>i)L.sk-=2; if(i==0){delS(L,0,2);}else{D k=L.t[i-1]+L.t[i]+L.t[i+1];delS(L,i,2);L.t[i-1]=k;} }
  return true;}
static bool mutate(Lens&L,RNG&R,int cap,char*name){
  D u=R.u();int e=nel(L);
  auto pick=[&](){int w=R.i(e),i=0;for(;i<L.m;i++)if(L.g[i]>=0&&w--==0)break;return i;};
  if(u<.22){strcpy(name,"nudge");D s=pow(10,-2+1.8*R.u());for(int i=0;i<L.m;i++)if(R.u()<.4){L.c[i]+=R.n()*.02*s;if(i<L.m-1)L.t[i]*=exp(R.n()*s*.6);}return true;}
  if(u<.44){strcpy(name,"glass");int i=pick();if(R.u()<.6){int g=L.g[i]+(int)lround(R.n()*4);L.g[i]=max(0,min((int)G.size()-1,g));}else L.g[i]=R.i(G.size());return true;}
  if(u<.62){strcpy(name,"birth");if(e>=cap){ // full house: swap - one goes, one comes
      strcpy(name,"swap");if(!death(L,R))return false;}return birth(L,R);}
  if(u<.67){strcpy(name,"death");return death(L,R);}
  if(u<.73){strcpy(name,"split");if(e>=cap||L.m+2>MAXS-1)return false;int i=pick();D c=(L.c[i]+L.c[i+1])*.5,t=L.t[i];if(t<2.6)t=2.6;int g=L.g[i];if(L.sk>=i+1)L.sk+=2;else if(L.sk>i)L.sk+=2;
     insS(L,i+1,2);L.t[i]=t/2;L.g[i]=g;L.c[i+1]=c;L.g[i+1]=-1;L.t[i+1]=.4;L.c[i+2]=c;L.g[i+2]=g;L.t[i+2]=t/2;return true;}
  if(u<.80){strcpy(name,"cement");vector<int>v;for(int i=1;i<L.m-1;i++)if(L.g[i]<0&&L.sk!=i&&L.g[i-1]>=0&&L.g[i+1]>=0)v.push_back(i);if(v.empty())return false;int i=v[R.i(v.size())];
     // a chain longer than two is allowed
     L.c[i]=(L.c[i]+L.c[i+1])*.5;int g=L.g[i+1];D t=L.t[i+1];if(L.sk>i)L.sk--;delS(L,i+1,1);L.g[i]=g;L.t[i]=t;return true;}
  if(u<.86){strcpy(name,"uncement");vector<int>v;for(int i=1;i<L.m;i++)if(L.g[i]>=0&&L.g[i-1]>=0)v.push_back(i);if(v.empty()||L.m+1>MAXS-1)return false;int i=v[R.i(v.size())];
     insS(L,i,1);L.c[i]=L.c[i+1];L.g[i]=-1;L.t[i]=.4;if(L.sk>=i)L.sk++;return true;}
  if(u<.91){strcpy(name,"hole");vector<int>v;v.push_back(-1);for(int i=0;i<L.m;i++)if(L.g[i]<0)v.push_back(i);int k=v[R.i(v.size())];if(k==L.sk)return false;L.sk=k;if(k<0)L.sd=-1;else if(k==L.m-1)L.sd=1;else{L.t[k]=max(L.t[k],2.);L.sd=L.t[k]*.5;}return true;}
  if(u<.96){strcpy(name,"bend");int i=pick();D d=R.n()*.012;L.c[i]+=d;L.c[i+1]+=d;return true;}
  strcpy(name,"flip");int i=pick();if((i&&L.g[i-1]>=0)||L.g[i+1]>=0)return false;D a=L.c[i];L.c[i]=-L.c[i+1];L.c[i+1]=-a;return true;}
static bool cross(const Lens&A,const Lens&B,Lens&C,int cap){ // front of A up to its hole, back of B after its hole
  if(A.sk<0||B.sk<0||A.sk>=A.m-1||B.sk>=B.m-1)return false;int na=A.sk+1,nb=B.m-B.sk-1;if(na+nb>MAXS-1)return false;C=A;C.m=na+nb;
  for(int i=0;i<nb;i++){C.c[na+i]=B.c[B.sk+1+i];C.t[na+i]=B.t[B.sk+1+i];C.g[na+i]=B.g[B.sk+1+i];}C.t[A.sk]=A.sd+(B.t[B.sk]-B.sd);C.sd=A.sd;return nel(C)<=cap;}
static void dump(FILE*f,const Lens&L,D s,int gen,const char*mut,const string&sig,Eval&E){
  fprintf(f,"{\"gen\":%d,\"mut\":\"%s\",\"score\":%.6f,\"rms\":%.6f,\"sig\":\"%s\",\"sk\":%d,\"sd\":%.4f,\"stopR\":%.4f,\"zep\":%.3f,\"spot\":[",gen,mut,s,E.rms,sig.c_str(),L.sk,L.sd,E.stopR,E.zep);
  for(int i=0;i<NF;i++)fprintf(f,"%s%.5f",i?",":"",E.spot[i]);fprintf(f,"],\"cen\":[");for(int i=0;i<NF;i++)fprintf(f,"%s%.4f",i?",":"",E.cen[i]);fprintf(f,"],\"s\":[");
  for(int i=0;i<L.m;i++)fprintf(f,"%s[%.7f,%.4f,\"%s\",%.3f]",i?",":"",L.c[i],L.t[i],L.g[i]<0?"":G[L.g[i]].name,E.sdm[i]);fprintf(f,"]}");}
int main(int ac,char**av){
  init();FILE*gf=fopen("glass.txt","r");int ng;if(fscanf(gf,"%d",&ng)!=1)return 1;G.resize(ng);for(auto&g:G)if(fscanf(gf,"%23s %lf %lf %lf %lf %lf %lf %lf %lf %lf",g.name,&g.nd,&g.v,g.n,g.n+1,g.n+2,g.co,g.co+1,g.co+2,g.co+3)!=10)return 1;fclose(gf);
  if(ac>1&&!strcmp(av[1],"refine")){ // refine lens read on stdin: m sk sd ; c t glass...; its ; mode 0 fixed glass,1 glass swaps
    Lens L;int its,mode;long seed;while(scanf("%d %d %lf %d %d %ld",&L.m,&L.sk,&L.sd,&its,&mode,&seed)==6){for(int i=0;i<L.m;i++){char n[32];if(scanf("%lf %lf %31s",&L.c[i],&L.t[i],n)!=3)return 1;L.g[i]=-1;for(int k=0;k<ng;k++)if(!strcmp(G[k].name,n))L.g[i]=k;if(strcmp(n,"-")&&L.g[i]<0){fprintf(stderr,"glass? %s\n",n);return 1;}}
      Eval E;D lam=1e-2;vector<D>r(MAXRES);evaluate(L,E,r.data());if(its==0){dump(stdout,L,score(L,E),0,"given",sigOf(L),E);puts("");continue;}
      grow(L,E,300,lam);D best=score(L,E);RNG R;R.e.seed(seed);
      for(int k=0;k<its;k++){Lens T=L;D q=R.u();if(q<.5&&mode){int i;do i=R.i(T.m);while(T.g[i]<0);T.g[i]=R.u()<.6?max(0,min(ng-1,T.g[i]+(int)lround(R.n()*4))):R.i(ng);}else{D s=pow(10,-2+1.6*R.u());for(int i=0;i<T.m;i++){T.c[i]+=R.n()*.02*s;if(i<T.m-1)T.t[i]*=exp(R.n()*s*.6);}}
        clampL(T);Eval e;D la=1e-2;grow(T,e,25,la);D s=score(T,e);if(s<best*1.05&&s>best*.9999){}if(s<best){best=s;L=T;E=e;}}
      lam=1e-3;grow(L,E,300,lam);dump(stdout,L,score(L,E),0,"tuned",sigOf(L),E);puts("");fflush(stdout);}
    return 0;}
  int cap=atoi(av[1]);long seed=atol(av[2]);int gens=atoi(av[3]);INSIDE=ac>4&&av[4][0]=='i';int P=18,O=26;
  RNG R;R.e.seed(seed*7919+cap*104729);int nid=0;unordered_map<int,Ind>all;vector<Ind>pop;
  for(int i=0;i<P;i++){Ind a;memset(&a.L,0,sizeof(Lens));a.L.m=2;a.L.c[0]=a.L.c[1]=0;a.L.t[0]=3;a.L.t[1]=50;a.L.g[0]=R.i(ng);a.L.g[1]=-1;bool fr=R.u()<.5;a.L.sk=fr?-1:1;a.L.sd=fr?-2:2;if(ac>5){FILE*sf=fopen(av[5],"r");if(fscanf(sf,"%d %d %lf",&a.L.m,&a.L.sk,&a.L.sd)!=3)return 1;for(int q=0;q<a.L.m;q++){char nm[32];if(fscanf(sf,"%lf %lf %31s",&a.L.c[q],&a.L.t[q],nm)!=3)return 1;a.L.g[q]=-1;for(int z=0;z<ng;z++)if(!strcmp(G[z].name,nm))a.L.g[q]=z;}fclose(sf);if(i)for(int q=0;q<a.L.m;q++)a.L.c[q]+=R.n()*1e-5;}a.lam=10;a.id=nid++;a.par=-1;a.gen=0;a.age=0;strcpy(a.mut,"pane");Eval E;vector<D>r(MAXRES);evaluate(a.L,E,r.data());a.s=score(a.L,E);a.sig=sigOf(a.L);all[a.id]=a;pop.push_back(a);}
  vector<D>hist;long ev=0;
  for(int g=1;g<=gens;g++){
    vector<Ind>off;D Fw=pop.back().s*pop.back().s*5.2/1.2;
    for(int o=0;o<O;o++){
      int a=R.i(pop.size()),b=R.i(pop.size());if(pop[b].s<pop[a].s)a=b;Ind c=pop[a];c.par=pop[a].id;bool st=false;
      if(R.u()<.12){int z=R.i(pop.size());Lens T;if(z!=a&&cross(pop[a].L,pop[z].L,T,cap)){c.L=T;strcpy(c.mut,"cross");st=true;}}
      if(!st){if(!mutate(c.L,R,cap,c.mut)){strcpy(c.mut,"nudge");c.L.c[R.i(c.L.m)]+=R.n()*.002;}
        if(R.u()<.25){char q[12];mutate(c.L,R,cap,q);}}
      if(c.L.m>MAXS-1||nel(c.L)>cap)continue;
      clampL(c.L);Eval E;c.lam=1.0;
      int its=ac>5?12:g<12?1:g<40?3:g<100?8:12; // short childhood early on, so the first steps stay visible
      if(g>=12&&strcmp(c.mut,"nudge")&&strcmp(c.mut,"glass"))its=its*2;
      grow(c.L,E,its,c.lam,g<30?1e30:Fw);c.s=score(c.L,E);if(!(c.s==c.s)||!E.ok)continue;c.gen=g;c.age=0;c.sig=sigOf(c.L);c.id=nid++;off.push_back(c);}
    // a few of the living also keep growing
    if(g>40)for(int k=0;k<3;k++){int a=R.i(pop.size());Ind c=pop[a];c.par=c.id;c.gen=g;strcpy(c.mut,"grow");Eval E;c.lam=1e-2;grow(c.L,E,15,c.lam);D s=score(c.L,E);if(s<c.s*.9995){c.s=s;c.id=nid++;c.sig=sigOf(c.L);pop[a]=c;all[c.id]=c;}}
    for(auto&o:off){all[o.id]=o;pop.push_back(o);}
    stable_sort(pop.begin(),pop.end(),[](const Ind&a,const Ind&b){return a.s<b.s;});
    // species cap: no more than 3 of one body plan, so one good idea cannot flood the world
    vector<Ind>np;map<string,int>cnt;vector<D>seen;
    for(auto&p:pop){if((int)np.size()>=P)break;bool dup=false;for(D s:seen)if(fabs(s-p.s)<1e-5*p.s)dup=true;if(dup&&g>3)continue;if(cnt[p.sig]>=(g<20?6:3))continue;cnt[p.sig]++;seen.push_back(p.s);np.push_back(p);}
    pop=np;hist.push_back(pop[0].s);
    if(g%200==0){ // forget the dead with no living descendants
      unordered_map<int,Ind>keep;for(auto&p:pop){int id=p.id;while(id>=0&&!keep.count(id)){auto it=all.find(id);if(it==all.end())break;keep[id]=it->second;id=it->second.par;}}all.swap(keep);}
  }
  // champion polish + lineage
  Ind&b=pop[0];Eval E;D lam=1e-3;grow(b.L,E,400,lam);b.s=score(b.L,E);b.sig=sigOf(b.L);
  vector<Ind>chain;chain.push_back(b);int id=b.par;while(id>=0){auto it=all.find(id);if(it==all.end())break;chain.push_back(it->second);id=it->second.par;}reverse(chain.begin(),chain.end());
  char fn[64];sprintf(fn,ac>5?"seeded/%c%d_%ld.json":"runs/%c%d_%ld.json",INSIDE?'i':'f',cap,seed);FILE*f=fopen(fn,"w");vector<D>r(MAXRES);
  fprintf(f,"{\"cap\":%d,\"seed\":%ld,\"gens\":%d,\"born\":%d,\"hist\":[",cap,seed,gens,nid);for(size_t i=0;i<hist.size();i++)if(i%5==0||i<30)fprintf(f,"%s%.4f",i?",":"",hist[i]);fprintf(f,"],\"line\":[");
  for(size_t i=0;i<chain.size();i++){evaluate(chain[i].L,E,r.data());fprintf(f,"%s\n",i?",":"");dump(f,chain[i].L,chain[i].s,chain[i].gen,chain[i].mut,chain[i].sig,E);}
  fprintf(f,"],\n\"rivals\":[");for(size_t i=1;i<pop.size()&&i<8;i++)fprintf(f,"%s[%.5f,\"%s\"]",i>1?",":"",pop[i].s,pop[i].sig.c_str());fprintf(f,"]}\n");fclose(f);
  printf("%c cap %d seed %ld  %.1f um  %-14s line %zu born %d\n",INSIDE?'i':'f',cap,seed,b.s*1000,b.sig.c_str(),chain.size(),nid);
}

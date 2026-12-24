#include <cstdio>
#include <cmath>
#include <vector>
// held-out blur: stdin per lens: m sk sd stopR ; then c t h a b c d (a<1 = air)
int main(){int m,sk;double sd,R;while(scanf("%d %d %lf %lf",&m,&sk,&sd,&R)==4){double c[20],t[20],h[20],g[20][4],z[20];double zz=0;for(int i=0;i<m;i++){if(scanf("%lf %lf %lf %lf %lf %lf %lf",c+i,t+i,h+i,g[i],g[i]+1,g[i]+2,g[i]+3)!=7)return 1;z[i]=zz;zz+=t[i];}
 double zs=sk<0?sd:z[sk]+sd,sens=zz;const int NF=16,NG=36,NW=7;double H=std::fmax(h[0],R)*1.25,tot=0,ws=0;const double fx[5]={0,.4,.65,.85,1},fw[5]={1.4,1.2,1,.7,.4};
 for(int f=0;f<NF;f++){double fh=f/(NF-1.),th=std::atan(fh*21.63/50),S=std::sin(th),C=std::cos(th);double n=0,sx=0,sy=0,sy2=0;
  for(int w=0;w<NW;w++){double um=.45+.2*w/6,q=um*um,ix[20];for(int i=0;i<m;i++)ix[i]=g[i][0]<1?1:g[i][0]+g[i][1]*q+g[i][2]/q+g[i][3]/(q*q);
   for(int a=0;a<NG;a++)for(int b=NG/2;b<NG;b++){double x=((b+.5)/NG*2-1)*H,y=((a+.5)/NG*2-1)*H-20*S/C,zc=-20,l=0,M=S,N=C,n0=1;bool ok=true;
    auto stop=[&]{double k=(zs-zc)/N;return std::hypot(x+l*k,y+M*k)<=R*1.0001;};if(sk<0&&!stop())continue;
    for(int i=0;i<m&&ok;i++){double k=(z[i]-zc)/N;x+=l*k;y+=M*k;double F=c[i]*(x*x+y*y),G=N-c[i]*(l*x+M*y),d=G*G-c[i]*F;if(d<=0){ok=false;break;}double e=F/(G+std::sqrt(d));x+=l*e;y+=M*e;double wz=N*e;if(std::hypot(x,y)>h[i]*1.015+.05){ok=false;break;}
     double r=n0/ix[i],kk=1-r*r*(1-d);if(kk<=0){ok=false;break;}double K=std::sqrt(kk)-r*std::sqrt(d);l=r*l-c[i]*K*x;M=r*M-c[i]*K*y;N=r*N-c[i]*K*wz+K;n0=ix[i];zc=z[i]+wz;if(i==sk&&!stop())ok=false;}
    if(!ok)continue;double k=(sens-zc)/N;x+=l*k;y+=M*k;n++;sx+=x*x;sy+=y;sy2+=y*y;}}
  int j=0;while(j<3&&fh>fx[j+1])j++;double W=fw[j]+(fw[j+1]-fw[j])*(fh-fx[j])/(fx[j+1]-fx[j]);if(n>0){double v=(sx+sy2)/n-(sy/n)*(sy/n);tot+=W*v;ws+=W;}}
 printf("%.6f\n",std::sqrt(tot/ws));}}

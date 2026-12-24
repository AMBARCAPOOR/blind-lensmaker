# every published lens, re-traced by an independent package (Optiland)
import json,numpy as np,warnings,export;warnings.filterwarnings('ignore')
from optiland import optic; import optiland.backend as be
from optiland.rays import RealRays
import dense,sys
from optiland.materials import Material
if len(sys.argv)>1: # same test with the exact catalogue formula in place of my fitted curve
    CC={}
    def ex(g,um):
        if not g: return 1.0
        if (g,um) not in CC: CC[g,um]=float(np.ravel(Material(g,'schott').n(um))[0])
        return CC[g,um]
    dense.idx=ex
F=[0,.40,.65,.85,1.0];VIG=[1,.94,.84,.74,.66]
def pupil(L):
    # where the iris seems to sit, seen from the front (green light, on-axis)
    if L['sk']<0: return L['sd']
    y=L['sd'];u=1.;s=L['s']
    for i in range(L['sk'],-1,-1):
        n1=dense.idx(s[i][2],.5461);n0=dense.idx(s[i-1][2],.5461) if i else 1.
        u=(n1*u+y*(n0-n1)*s[i][0])/n0
        if i: y+=u*s[i-1][1]
    return max(-200,min(200,y/u))
def opt(L):
    o=optic.Optic();o.surfaces.add(index=0,radius=be.inf,thickness=be.inf)
    for i,(c,t,g,h) in enumerate(L['s']):
        kw=dict(index=i+1,radius=1/c if c else be.inf,thickness=t)
        if g: kw['material']=(g,'schott')
        if i==0: kw['is_stop']=True
        o.surfaces.add(**kw)
    o.surfaces.add(index=len(L['s'])+1);o.set_aperture('EPD',25);o.fields.set_type('angle');o.fields.add(y=0);o.wavelengths.add(value=.5461,is_primary=True);return o
D=json.load(open('site/data.json'));worst=0;pos=0;lost=0;tot=0
for L in D['runs']+D['humans']:
    o=opt(L);zp=pupil(L)
    for f,fh in enumerate(F):
        th=np.arctan(fh*21.63/50);S,C=np.sin(th),np.cos(th);A=[[],[]];B=[[],[]];K=[]
        g=np.linspace(-.93,.93,9);PX,PY=np.meshgrid(g,g);k=np.hypot(PX,PY)<.96;x=PX[k]*12.5;y=PY[k]*12.5*VIG[f];z0=np.full_like(x,-30.)
        zz=zp-y*S;Y=y*C+(z0-zz)*S/C
        for um in (.47,.55,.63):
            a,b,okk=dense.trace(L,x,Y,z0,S,C,um,True);n=len(x);r=RealRays(x,Y,z0,np.zeros(n),np.full(n,S),np.full(n,C),np.ones(n),np.full(n,um));o.surfaces.trace(r)
            K+=list(okk);A[0]+=list(a);A[1]+=list(b);B[0]+=list(np.ravel(r.x));B[1]+=list(np.ravel(r.y))
        A,B=np.array(A),np.array(B);k2=np.array(K)&~np.isnan(B).any(0);lost+=int((np.isnan(B).any(0)&np.array(K)).sum());A=A[:,k2];B=B[:,k2];tot+=k2.sum();pos=max(pos,np.nanmax(np.hypot(*(A-B)))*1000);sp=lambda q:np.sqrt((q[0]**2+(q[1]-q[1].mean())**2).mean())*1000
        worst=max(worst,abs(sp(A)-sp(B)))
print('raw max um',pos,worst);print('largest single-ray disagreement %.3f um, largest blur disagreement %.4f um over %d lenses, %d rays, %d disagreements about getting through'%(pos,worst,len(D['runs']+D['humans']),tot,lost))
if len(sys.argv)<2: open('verify.txt','w').write('%.4f'%pos)

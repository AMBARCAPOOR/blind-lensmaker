# independent check: trace the same rays with optiland and with a plain python Snell tracer matching evo.cpp conventions
import json,sys,numpy as np,warnings;warnings.filterwarnings('ignore')
from optiland import optic; import optiland.backend as be
from optiland.rays import RealRays
d=json.load(open(sys.argv[1]));L=d['line'][-1];S=L['s']
o=optic.Optic();o.surfaces.add(index=0,radius=be.inf,thickness=be.inf)
for i,(c,t,g,h) in enumerate(S):
    kw=dict(index=i+1,radius=1/c if c else be.inf,thickness=t)
    if g: kw['material']=(g,'schott')
    if i==0: kw['is_stop']=True
    o.surfaces.add(**kw)
o.surfaces.add(index=len(S)+1)
o.set_aperture('EPD',25);o.fields.set_type('angle');o.fields.add(y=0);o.fields.add(y=20);o.wavelengths.add(value=.5461,is_primary=True)
F=[0,.40,.65,.85,1.0];VIG=[1,.94,.84,.74,.66]
r2=[.1127016654,.5,.8872983346];w=[.2777777778,.4444444444,.2777777778]
WL=[.4861,.5461,.6438];WW=[.8,1.2,.9]
tot=[]
for f,fh in enumerate(F):
    th=np.arctan(fh*21.63/50);xs=[];ys=[];W=[]
    for wl,ww in zip(WL,WW):
        X=[];Y=[]
        for i in range(3):
            for j in range(4):
                a=np.pi*(j+.5)/4;x=np.sqrt(r2[i])*np.sin(a)*12.5;y=np.sqrt(r2[i])*np.cos(a)*12.5*VIG[f]
                zz=L['zep']-y*np.sin(th);yy=y*np.cos(th);dd=-zz/np.cos(th)
                X.append(x);Y.append(yy+np.sin(th)*dd);W.append(ww*w[i]/4)
        n=len(X);r=RealRays(X,Y,np.zeros(n)-0.0,np.zeros(n),np.full(n,np.sin(th)),np.full(n,np.cos(th)),np.ones(n),np.full(n,wl))
        # start 30mm to the left
        r.x=r.x;r.y=r.y-30*np.tan(th);r.z=r.z-30
        o.surfaces.trace(r) if hasattr(o.surfaces,'trace') else o.surface_group.trace(r)
        xs+=list(np.ravel(r.x));ys+=list(np.ravel(r.y))
    W=np.array(W);W/=W.sum();xs=np.array(xs);ys=np.array(ys);cy=(W*ys).sum()
    tot.append((np.sqrt((W*(xs**2+(ys-cy)**2)).sum()),cy))
print('mine    ',['%.5f'%x for x in L['spot']],L['cen']);print('optiland',['%.5f'%t[0] for t in tot],['%.4f'%t[1] for t in tot])

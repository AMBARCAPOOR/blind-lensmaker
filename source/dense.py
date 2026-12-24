# held-out test: directions, colours and rays that evolution never saw. Third, separate ray tracer (numpy).
import numpy as np, json, glob, export
def idx(g,um):
    if not g: return 1.0
    a,b,c,d=export.G[g][:4];q=um*um;return a+b*q+c/q+d/q**2
WL=np.linspace(.45,.65,7); VF=np.array([[0,.40,.65,.85,1.0],[1,.94,.84,.74,.66]])
def trace(L,X,Y,Z,M,N,um,clip):
    s=L['s'];x,y=X.copy(),Y.copy();l=np.zeros_like(x);m=np.full_like(x,M);n=np.full_like(x,N);z=Z.copy();ok=np.ones(x.shape,bool);n0=1.;zz=0.
    zs=L['sd'] if L['sk']<0 else sum(t for _,t,_,_ in s[:L['sk']])+L['sd'];R=L['stopR']
    def stop(): 
        t=(zs-z)/n;return np.hypot(x+l*t,y+m*t)<=R*1.0001
    if L['sk']<0 and clip: ok&=stop()
    for i,(c,t,g,h) in enumerate(s):
        q=(zz-z)/n;x=x+l*q;y=y+m*q
        F=c*(x*x+y*y);G=n-c*(l*x+m*y);d=G*G-c*F;ok&=d>0;d=np.maximum(d,1e-9)
        e=F/(G+np.sqrt(d));x=x+l*e;y=y+m*e;w=n*e
        if clip: ok&=np.hypot(x,y)<=h*1.015+.05
        n1=idx(g,um);r=n0/n1;k=1-r*r*(1-d);ok&=k>0;k=np.maximum(k,1e-9);K=np.sqrt(k)-r*np.sqrt(d)
        l=r*l-c*K*x;m=r*m-c*K*y;n=r*n-c*K*w+K;z=zz+w;n0=n1;zz+=t
        if i==L['sk'] and clip: ok&=stop()
    q=(zz-z)/n;return x+l*q,y+m*q,ok
def dense(L,nf=16,ng=36):
    H=max(L['s'][0][3],L['stopR'])*1.25;out=[];thr=[]
    g=(np.arange(ng)+.5)/ng*2-1
    for f in np.linspace(0,1,nf):
        th=np.arctan(f*21.63/50);S,C=np.sin(th),np.cos(th);PX,PY=np.meshgrid(g[ng//2:]*H,g*H)
        PX=PX.ravel();PY=PY.ravel();z0=np.full_like(PX,-20.);Y=PY-20*S/C*1.0
        pts=[];
        for um in WL:
            x,y,ok=trace(L,PX,Y,z0,S,C,um,True);pts.append((x[ok],y[ok]))
        X=np.concatenate([p[0] for p in pts]);Yy=np.concatenate([p[1] for p in pts]);cy=Yy.mean()
        out.append(np.sqrt((X**2+(Yy-cy)**2).mean()));thr.append(len(X))
    w=np.interp(np.linspace(0,1,nf),[0,.4,.65,.85,1],[1.4,1.2,1.,.7,.4]);b=np.sqrt((w*np.array(out)**2).sum()/w.sum())
    return float(b),[float(v) for v in out],thr[-1]/thr[0]
if __name__=='__main__':
    D=json.load(open('site/data.json'))
    for r in D['humans']+D['runs']:
        b,o,v=dense(r);s=np.sqrt((np.array(r['spot'])**2*[1.4,1.2,1.,.7,.4]).sum()/4.7);print(r['id'],'seen %.1f  held-out %.1f'%(s*1000,b*1000),'corner light %.2f'%v,[round(x*1000) for x in o[::3]])

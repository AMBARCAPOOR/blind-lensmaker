import numpy as np, json, warnings; warnings.filterwarnings('ignore')
from optiland.materials import Material
names="N-FK51A N-PK52A N-FK5 N-BK7 N-K5 N-BAK4 N-BAK1 N-PSK3 N-SK2 N-SK4 N-SK5 N-SK11 N-SK14 N-SK16 N-SSK2 N-SSK5 N-SSK8 N-LAK7 N-LAK8 N-LAK9 N-LAK10 N-LAK12 N-LAK14 N-LAK21 N-LAK22 N-LAK33B N-LAK34 N-BAF4 N-BAF10 N-BAF51 N-BAF52 N-LAF2 N-LAF7 N-LAF21 N-LAF33 N-LAF34 N-LASF31A N-LASF40 N-LASF41 N-LASF43 N-LASF44 N-LASF45 N-LASF9 N-BALF4 N-BALF5 LLF1 LF5 F5 F2 N-F2 N-BASF2 N-BASF64 N-KZFS2 N-KZFS4 N-KZFS5 N-KZFS8 N-KZFS11 SF2 N-SF5 N-SF8 N-SF1 N-SF4 N-SF6 N-SF10 N-SF11 N-SF14 N-SF15 N-SF57 N-SF66".split()
wl=[0.4861,0.5461,0.6438]; out=[]
grid=np.linspace(.42,.68,14)
for g in names:
    try:
        m=Material(g,'schott')
        n=[float(np.ravel(m.n(w))[0]) for w in wl]
        nd,nF,nC=[float(np.ravel(m.n(w))[0]) for w in (.58756,.48613,.65627)]
        v=np.array([float(np.ravel(m.n(w))[0]) for w in grid])
        A=np.stack([np.ones_like(grid),grid**2,grid**-2,grid**-4],1)
        co,*_=np.linalg.lstsq(A,v,rcond=None); err=abs(A@co-v).max()
        out.append((g,nd,(nd-1)/(nF-nC),n,co.tolist(),err))
    except Exception as e: print('skip',g,str(e)[:80])
out.sort(key=lambda r:r[1])
print(len(out),'max cauchy err',max(o[5] for o in out))
print(out[0],out[-1]); print([o for o in out if o[0]=='N-BK7'])
with open('glass.txt','w') as f:
    f.write(f"{len(out)}\n")
    for o in out: f.write(f"{o[0]} {o[1]:.6f} {o[2]:.3f} "+" ".join(f"{x:.8f}" for x in o[3])+" "+" ".join(f"{x:.10f}" for x in o[4])+"\n")

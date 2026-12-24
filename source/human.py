import subprocess,json,sys
# human designs from optiland samples (textbook prescriptions), radius thickness glass; scaled to 50mm
inf=float('inf')
H={
'Double Gauss':(0.5,[(56.20238,8.75,'N-SSK2'),(152.28580,.5,'-'),(37.68262,12.5,'N-SK2'),(inf,3.8,'F5'),(24.23130,16.369445+13.747957,'-'),(-28.37731,3.8,'F5'),(inf,11,'N-SK16'),(-37.92546,.5,'-'),(177.41176,7,'N-SK16'),(-79.41143,61.487536,'-')],4,16.369445),
'Cooke triplet':(1.0,[(22.01359,3.25896,'N-SK16'),(-435.76044,6.00755,'-'),(-22.21328,.99997,'F2'),(20.29192,4.75041,'-'),(79.68360,2.95208,'N-SK16'),(-18.39533,42.20778,'-')],3,.6),
'Tessar':(50/4.33133,[(1.3329, 0.2791, 'N-SK16'), (-9.9754, 0.2054, '-'), (-2.0917, 0.09, 'F2'), (1.2123, 0.2243, '-'), (-7.5205, 0.09, 'N-K5'), (1.301, 0.3389, 'N-SK16'), (-1.5218, 3.4025, '-')],3,.0709),
}
def run(k,its,mode,seed):
    sc,s,sk,sd=H[k];txt=f"{len(s)} {sk} {sd*sc} {its} {mode} {seed}\n"+"".join(f"{0 if r==inf else 1/(r*sc)} {t*sc} {g}\n" for r,t,g in s)
    out=subprocess.run(['./evo','refine'],input=txt,capture_output=True,text=True);
    if not out.stdout: print(out.stderr); return
    return json.loads(out.stdout)
if __name__=='__main__':
    for k in H:
        for its,mode in ((0,0),(1,0),(300,0),(300,1)):
            o=run(k,its,mode,1);print(k,its,mode,'%.1f um'%(o['score']*1000),o['sig'],o['spot'],o['cen'][-1])

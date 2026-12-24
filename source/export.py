import json,glob,re,collections,sys
G={}
for l in open('glass.txt').read().split('\n')[1:]:
    p=l.split()
    if p: G[p[0]]=[float(x) for x in p[6:10]]+[float(p[1]),float(p[2])]
runs=[]
for f in glob.glob('runs/*.json'):
    m=re.match(r'runs/([fi])(\d)_(\d+).json',f); 
    try: d=json.load(open(f))
    except Exception: continue
    if int(m[3])<=20: d['world']=m[1]+m[2]; runs.append(d)
def slim(x): return {k:x[k] for k in ('gen','mut','score','sig','sk','sd','stopR','spot','s')}
if __name__=='__main__':
    c=collections.defaultdict(list)
    for d in runs: L=d['line'][-1]; c[d['world']].append((round(L['score']*1000,1),L['sig'],d['seed']))
    for w in sorted(c): print(w,len(c[w]),sorted(c[w]))

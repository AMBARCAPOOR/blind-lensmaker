import json,os,sys,subprocess,collections,glob
from concurrent.futures import ProcessPoolExecutor as ThreadPoolExecutor
import export,classify,human,dense
ITS=int(sys.argv[1]) if len(sys.argv)>1 else 40
HITS=int(sys.argv[2]) if len(sys.argv)>2 else 60
os.makedirs('site/lines',exist_ok=True);os.makedirs('polish',exist_ok=True)
def refine(L,its,seed,mode=1):
    s=L['s'];txt=f"{len(s)} {L['sk']} {L['sd']} {its} {mode} {seed}\n"+"".join(f"{c} {t} {g or '-'}\n" for c,t,g,h in s)
    o=subprocess.run(['./evo','refine'],input=txt,capture_output=True,text=True);return json.loads(o.stdout)
def blurs(Ls):
    t=''
    for L in Ls:
        t+=f"{len(L['s'])} {L['sk']} {L['sd']} {L['stopR']}\n"
        for c,th,g,h in L['s']: t+=f"{c} {th} {h} "+(' '.join(map(str,export.G[g][:4])) if g else '0 0 0 0')+'\n'
    return [float(v) for v in subprocess.run(['./dense_c'],input=t,capture_output=True,text=True).stdout.split()]
def rnd(x):
    x=export.slim(x);x['s']=[[round(c,7),round(t,3),g,round(h,2)] for c,t,g,h in x['s']]
    for k in('sd','stopR','score'):x[k]=round(x[k],5)
    x['blur']=round(blurs([x])[0]*1000,2);x.pop('spot');x.pop('score');return x
def one(d):
    k=f"{d['world']}_{d['seed']}";L=d['line'][-1];pf=f'polish/{k}_{ITS}.json'
    if os.path.exists(pf): P=json.load(open(pf))
    else: P=refine(L,ITS,7); json.dump(P,open(pf,'w'))
    P['gen']=d['gens'];P['mut']='polish'
    if P['score']>=L['score']: P=dict(L);P['mut']='polish'
    # thin the ancestry: keep every change of body plan and every visible gain
    out=[d['line'][0]]
    for x in d['line'][1:]:
        if x['gen']==out[-1]['gen']: out[-1]=x;continue
        if x['sig']!=out[-1]['sig'] or x['score']<.985*out[-1]['score']: out.append(x)
    out[0]=d['line'][0]
    json.dump([rnd(x) for x in out+[P]],open(f'site/lines/{k}.json','w'),separators=(',',':'))
    r=rnd(P);r.update(score=P['score'],id=k,world=d['world'],seed=d['seed'],fam=classify.fam(P),raw_score=L['score'],fam0=classify.fam(L));return r
def humans():
    out=[]
    for key,(name,w) in {'Double Gauss':('Double Gauss',('i6','f6')),'Cooke triplet':('Cooke triplet',('i3',)),'Tessar':('Tessar',('i4',))}.items():
        pf=f'polish/human_{key}_{HITS}.json'
        if os.path.exists(pf): best=json.load(open(pf))
        else:
            best=min((human.run(key,HITS,1,s) for s in (1,2,3)),key=lambda o:o['score']);json.dump(best,open(pf,'w'))
        for q in w:
            r=rnd(best);r.update(score=best['score'],id='h_'+key.replace(' ','')+'_'+q,world=q,human=1,name=name,mut='polish',gen=0);out.append(r)
    return out
if __name__=='__main__':
    for f in glob.glob('site/lines/*'):os.remove(f)
    runs=sorted(export.runs,key=lambda d:(d['world'],d['seed']))
    with ThreadPoolExecutor(2) as ex: R=list(ex.map(one,runs))
    H=humans();mu=collections.Counter()
    for d in runs:
        for x in d['line'][1:]: mu[{'uncement':'cement','bend':'nudge','flip':'nudge'}.get(x['mut'],x['mut'])]+=1
    best=min((r for r in R if r['world'] in('i6','f6')),key=lambda r:r['blur'])
    D=dict(glass={k:v for k,v in export.G.items()},runs=R,humans=H,muts=mu,hero=os.environ.get('HERO',best['id']),axis=100,born=sum(d['born'] for d in runs),
      fams={'triplet':'Cooke triplet','tessar':'Tessar','ernostar':'Ernostar, reversed','double gauss':'Double Gauss','hole in front':'Iris in front','hole behind':'Iris behind','hollow both sides':'Hollow at the iris','both curve toward scene':'Bowed one way','other':'No name for it'},
      worlds=json.load(open('worlds.json')))
    json.dump(D,open('site/data.json','w'),separators=(',',':'))
    for w in ('i3','i4','i6','f6'):
        q=sorted((r for r in R if r['world']==w),key=lambda r:r['score']);print(w,len(q),collections.Counter(r['fam'] for r in q).most_common());print('   ',[(r['blur'],r['sig'],r['fam'],r['seed']) for r in sorted(q,key=lambda r:r['blur'])])
    print('human',[(h['id'],h['blur'],h['sig']) for h in H]);print('born',D['born'],'hero',D['hero'],dict(mu))

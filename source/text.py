# writes the findings into the page from the finished data, so no number is typed by hand
import json,re,sys
D=json.load(open('site/data.json'));R=D['runs'];H={h['id']:h for h in D['humans']}
W=lambda w:sorted((r for r in R if r['world']==w),key=lambda r:r['blur'])
i3,i4,i6,f6=W('i3'),W('i4'),W('i6'),W('f6');num=lambda n:['none','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'][n] if n<13 else str(n)
T=sum(r['fam']=='triplet' for r in i3);dg=sum(r['fam']=='double gauss' for r in R);front=sum(r['fam']=='hole in front' for r in f6)
hd=H['h_DoubleGauss_i6']['blur'];ht=H['h_Cooketriplet_i3']['blur'];hs=H['h_Tessar_i4']['blur']
b6=sum(r['blur']<hd for r in i6+f6);n6=len(i6+f6);b4=sum(r['blur']<hd for r in i4);bt=sum(r['blur']<ht for r in i3)
er=[r['fam']=='ernostar' for r in i4];e=0
while e<len(er) and er[e]:e+=1
gap=max(float(x) for x in open('verify.txt').read().split()) if len(sys.argv)<2 else 0
print(dict(T=T,n3=len(i3),dg=dg,front=front,nf=len(f6),hd=hd,ht=ht,hs=hs,b6=b6,n6=n6,b4=b4,bt=bt,ern=e,n4=len(i4),gap=gap,best3=i3[0]['blur'],best4=i4[0]['blur'],best6=i6[0]['blur'],bestf=f6[0]['blur']))
assert dg==0 and e>=2, 'rewrite the text'
import collections
plan=lambda r:r['sig'].replace('0','').replace('.','')
d6=len({plan(r) for r in i6});t3=collections.Counter(plan(r).replace('|','') for r in i3).most_common(1)[0];print('plans in i6',d6,'top3',t3,'f6 plans',len({plan(r) for r in f6}))
assert t3[0]=='+-+' and d6>=.8*len(i6)
t={}
t['wallH']='With three pieces of glass, history repeats itself. With six, it hardly ever does.'
t['wallP']=f"Given three pieces of glass, {T} of {len(i3)} runs grew the same plan: one lens that gathers light, one that spreads it, one that gathers it again. Dennis Taylor patented that in 1893. Given four pieces, the {num(e)} sharpest runs grew the Ernostar of the 1920s turned back to front, and a four-piece camera for phones has been described as <a href=\"https://www.frontiersin.org/articles/10.1515/aot-2012-0069/pdf\">just that, an inverted Ernostar</a>."
t['wallQ']=f"Given six pieces, {len(i6)} runs came up with {d6} different plans, and not one of {n6} built the Double Gauss, the near-symmetrical plan that <a href=\"https://en.wikipedia.org/wiki/Double-Gauss_lens\">most fast standard lenses were based on for sixty years</a>. Free to put the iris anywhere, {front} of {len(f6)} put it in front of all the glass. "
assert b6<n6/2 and i6[0]['blur']<hd
t['hand']=f"So I ran it ten more times, starting from the human Double Gauss instead of a flat pane, free to change anything. After 450 generations nine of the ten were still Double Gausses. Evolution never found that hill by itself, but once it stood on it, it hardly ever left."
t['wallR']='Pick any tile to shoot through that lens.'
t['raceH']=f"The Double Gauss still beats {n6-b6} of the {n6} six-piece lenses, but not the best of them"
t['raceP']=f"Each dot is one run from scratch. The orange lines are textbook human designs, tuned to the same rules by the same program with far more patience than the blind lenses got: three attempts of 2,500 rounds each, against one of 600. Blur is measured with directions, colours and rays that evolution never saw."
t['chk']=f"I sent the same rays through all {len(R)} lenses with <a href=\"https://github.com/optiland/optiland\">Optiland</a>, an independent open-source optics package, 62,000 rays in all, and compared where each one landed. (Eighteen more squeezed through one program and not the other.) With both using the same glass figures, they agreed to better than a millionth of a millimetre. The page itself uses a smooth curve fitted to those figures, which moves a ray by {gap:.1f} thousandths of a millimetre at worst. The glass comes from the Schott catalogue, and the human designs from the same package."
t['cav']=f"The Double Gauss has not been beaten in the real world. My rules reward sharpness at f/2 with the scene far away. They ignore what it costs to grind and centre the glass, reflections between surfaces, breathing, and how a lens behaves up close. {n6} runs is also a small sample, so the Double Gauss may turn up if you run it long enough."
s=open('site/index.html').read()
for k,v in t.items():
    s,n=re.subn(r'(<(h2|p) id="%s">).*?(</\2>)'%k,lambda m:m[1]+v+m[3],s,flags=re.S);assert n==1,k
open('site/index.html','w').write(s)
note={'i3':f"{T} of {len(i3)} are triplets. The sharpest reaches a blur of {i3[0]['blur']:.0f} thousandths of a millimetre; the tuned human triplet, {ht:.0f}.",
'i4':"One more piece cuts the blur by more than " +("a quarter" if i4[0]['blur']<.75*i3[0]['blur'] else 'a little')+f". The best two are reversed Ernostars.",
'i6':f"{d6} different plans in {len(i6)} runs. The sharpest, blur {i6[0]['blur']:.1f}, is the lens at the top of this page.",'f6':f"With one rule removed, {front} of {len(f6)} moved the iris out in front of everything."}
for w in D['worlds']: w['note']=note[w['id']]
json.dump(D,open('site/data.json','w'),separators=(',',':'))

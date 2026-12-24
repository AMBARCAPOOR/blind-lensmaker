import export,collections
def fam(L):
    S=L['s'];sk=L['sk'];m=len(S);sig=L['sig'];core=sig.replace('0','').replace('.','');a,_,b=core.partition('|')
    if sk<0: return 'hole in front'
    if sk>=m-1: return 'hole behind'
    c1,c2=S[sk][0],S[sk+1][0]
    hollow=c1>0 and c2<0
    nel=sum(1 for q in S if q[2])
    if a+b=='+-+' and nel==3 and '.' not in sig: return 'triplet'
    if sig in('+-|-.+','+-|+.-'): return 'tessar'
    if a+b=='+-++' and nel==4 and '.' not in sig: return 'ernostar'
    if len(a)>=2 and len(b)>=2 and a[0]=='+' and a[-1]=='-' and b[0]=='-' and b[-1]=='+' and hollow: return 'double gauss'
    if hollow: return 'hollow both sides'
    if c1<0 and c2<0: return 'both curve toward scene' 
    return 'other'
if __name__=='__main__':
    c=collections.defaultdict(list)
    for d in export.runs: L=d['line'][-1];c[d['world']].append((round(L['score']*1000,1),L['sig'],fam(L),d['seed'],L['sk']))
    for w in sorted(c):
        print(w,len(c[w]));[print('   ',*x) for x in sorted(c[w])]

"""Build the offline Power View subset of Cito API's CC BY 4.0 CS2 dataset.
Run from the repository root with Python 3. The source is https://citoapi.com/cs2-dataset/.
"""
import csv, re, collections, json, urllib.request, io, sys
from fractions import Fraction
from pathlib import Path

def rows(file):
    if len(sys.argv)>1:
        data=Path(sys.argv[1],file+'.csv').read_text()
    else:
        url=f'https://citoapi.com/datasets/cs2/cs2-{file}-sample-30d.csv'
        data=urllib.request.urlopen(url,timeout=30).read().decode('utf-8-sig')
    return list(csv.DictReader(io.StringIO(data)))

names={n.lower() for n in re.findall('nickname: "(.*?)"',Path('src/db/seed.ts').read_text())}
stats=rows('player-map-stats')
idx=collections.defaultdict(list)
lines=collections.defaultdict(list)
out=collections.defaultdict(list)
identities=collections.defaultdict(set)
for m in rows('maps'):
    if m['status']=='completed': idx[m['match_id']].append(m)
for r in stats:
    lines[r['map_id']].append(r)
    identities[r['player_name'].lower()].add(r['player_id'])

def key(r): return (int(r['kills']),int(r['assists']),-int(r['deaths']))
def aim(r): return Fraction(int(r['headshots']),int(r['kills'])) if int(r['kills']) else -1
for g in sorted(rows('matches'),key=lambda g:g['starts_at'],reverse=True):
    ms=idx[g['match_id']]
    if not ms or not g['winner_team_id'] or g['status']!='completed' or len(ms)!=int(g['team1_score'])+int(g['team2_score']): continue
    required=['rating','first_kills','first_deaths','kills','assists','deaths']
    if any(len(lines[m['map_id']])!=10 or not all(all(r[k] for k in required) for r in lines[m['map_id']]) for m in ms): continue
    for p in lines[ms[0]['map_id']]:
        name=p['player_name'].lower()
        if name not in names or len(identities[name])!=1 or len(out[name])>=5: continue
        team=p['team_id']
        a,b=('team1','team2') if team==g['team1_id'] else ('team2','team1')
        detail=[]
        for m in ms:
            group=lines[m['map_id']]
            others=[r for r in group if r['team_id']==team]
            me=next((r for r in others if r['player_id']==p['player_id']),None)
            if not me or len(others)!=5: break
            detail.append(dict(n=int(m['map_number']),map=m['map_name'],ra=int(m[a+'_score']),rb=int(m[b+'_score']),
                k=int(me['kills']),d=int(me['deaths']),a=int(me['assists']),hs=int(me['headshots']) if me['headshots'] else None,
                adr=float(me['adr']) if me['adr'] else None,kast=float(me['kast']) if me['kast'] else None,
                rating=float(me['rating']),fk=int(me['first_kills']),fd=int(me['first_deaths']),
                aimKnown=all(bool(r['headshots']) for r in group),top=key(me)==max(map(key,others)),bottom=key(me)==min(map(key,others)),aim=all(r['headshots'] for r in group) and aim(me)>=0 and aim(me)==max(map(aim,group))))
        if len(detail)==len(ms):
            out[name].append(dict(pid=p['player_id'],id=int(g['match_id'].split('-')[-1]),time=g['starts_at'],stage=g['event_name'],
                opponent=g[b+'_name'],bo=int(g['best_of']),sa=int(g[a+'_score']),sb=int(g[b+'_score']),maps=detail))
result={name:games for name,games in out.items() if games}
if not result: raise ValueError('No matching players')
print(len(result),sum(map(len,result.values())))
Path('src/lib/cito-snapshot.json').write_text(json.dumps(result,separators=(',',':')))

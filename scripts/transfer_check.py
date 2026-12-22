"""Verify the 3,960 transfer tasks by enumeration, without calling the TypeScript implementation."""
import csv
import hashlib
import itertools
import json
from math import ceil
from pathlib import Path
from collections import Counter

root=Path(__file__).resolve().parents[1]
src=root/'data/tlc-zone-times.json'
x=json.loads(src.read_bytes())
ref=json.loads((root/'evidence/route-transfer.json').read_bytes())['result']
source_order=[z['id'] for z in x['zones']]
ids=sorted(source_order)
def matrix(k):
    return {(a,b):x[k]['seconds'][i][j] for i,a in enumerate(source_order) for j,b in enumerate(source_order)}
first={k:ceil(v/60) for k,v in matrix('jan').items()}
second=matrix('feb')

def rank(order):
    elapsed=0
    extra=[]
    for a,b in itertools.pairwise(order):
        elapsed+=first[a,b]
        extra.append(max(elapsed-first[order[0],b],0))
        elapsed+=1
    return elapsed,max(extra),sum(extra),order[1:]

def nearest(nodes):
    rest=set(nodes[1:])
    order=[nodes[0]]
    while rest:
        chosen=min(rest,key=lambda k:(first[order[-1],k],k))
        order.append(chosen)
        rest.remove(chosen)
    return tuple(order)

def estimate(seq):
    return sum(second[a,b]+60 for a,b in itertools.pairwise(seq))
def route(seq):
    return ' → '.join(map(str,seq))

table=list(csv.reader((root/'evidence/route-transfer.csv').read_text(encoding='utf-8-sig').splitlines()))[1:]
s=Counter()
n=0
failures=[]
for origin in ids:
    for stops in itertools.combinations([k for k in ids if k!=origin],4):
        nodes=(origin,*stops)
        options=[(origin,*p) for p in itertools.permutations(stops)]
        pick=min(options,key=rank)
        baseline=nearest(nodes)
        candidate=estimate(pick)
        reference=estimate(baseline)
        oracle=min(map(estimate,options))
        n+=1
        s['tasks']+=1
        s['better' if candidate<reference else 'equal' if candidate==reference else 'worse']+=1
        s['janMinutes']+=rank(pick)[0]
        s['janGreedyMinutes']+=rank(baseline)[0]
        s['febEstimatedSeconds']+=candidate
        s['febGreedySeconds']+=reference
        s['febOracleSeconds']+=oracle
        s['oracleMatches']+=int(candidate==oracle)
        row=table[n-1]
        if ([int(row[0]),row[3],row[4]] != [n,route(pick),route(baseline)] or
            list(map(float,row[5:12]))!=[rank(pick)[0],rank(baseline)[0],candidate,reference,reference-candidate,oracle,candidate-oracle]):
            failures.append(n)
if not n==3960==len(table) or any(ref[k]!=v for k,v in s.items()):
    raise ValueError('Overall counts differ from archived study')
info={'source_sha256':hashlib.sha256(src.read_bytes()).hexdigest(),'totals':dict(s),'orders':n*24,'failed_tasks':failures}
(root/'evidence/route-transfer-check.json').write_bytes((json.dumps(info,indent=2)+'\n').encode())
print(info)
if failures:
    raise SystemExit(1)

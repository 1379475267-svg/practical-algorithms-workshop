"""Independent verification of every proposed subset against NetworkX weighted Dijkstra."""
import datetime as dt
import gzip
import hashlib
import json
from pathlib import Path
import networkx as nx

evidence = Path(__file__).resolve().parents[1] / 'evidence'
source = evidence / 'access-cases.json.gz'
cases = json.loads(gzip.decompress(source.read_bytes()))
stats = dict(networkx=nx.__version__, source_sha256=hashlib.sha256(source.read_bytes()).hexdigest(),
             cases=len(cases), subsets=0, distances=0, budget_winners=0, frontier_points=0, failures=[])

def check(case):
    s = case['campus']
    asof = dt.date.fromisoformat(s['asOf'])
    graph = nx.Graph()
    graph.add_nodes_from(range(len(s['nodes'])))
    candidates = []
    for e in s['links']:
        if e['state']=='pass' and (asof - dt.date.fromisoformat(e['checked'])).days <= s['days']:
            graph.add_edge(e['a'], e['b'], weight=e['metres'])
        if e['state']=='block' and e['cost']>0:
            candidates.append(e)
    results = []
    for mask in range(2**len(candidates)):
        current = graph.copy()
        cost = 0
        for k,e in enumerate(candidates):
            if (mask >> k) & 1:
                current.add_edge(e['a'], e['b'], weight=e['metres'])
                cost += e['cost']
        lengths = dict(nx.all_pairs_dijkstra_path_length(current))
        served, pairs, walk = 0,0,0
        route_lengths = []
        for t in s['needs']:
            d = lengths[t['from']].get(t['to'])
            route_lengths.append(d)
            if d is not None and (not t['limit'] or d<=t['limit']):
                served += t['trips']
                pairs += 1
                walk += d*t['trips']
        computed = [cost,served,pairs,walk,*route_lengths]
        if case['all'][mask]!=computed:
            raise ValueError(f"subset {mask} objective or length mismatch")
        stats['distances']+=len(route_lengths)
        stats['subsets']+=1
        results.append((mask,cost,served,pairs,walk))
    for target in (0,1):
        def rank(t):
            mask,cost,served,pairs,walk=t
            primary = (-pairs,-served) if target else (-served,-pairs)
            return (*primary, cost, walk, mask.bit_count(), mask)
        feasible=[r for r in results if r[1]<=case['budget']]
        winner=min(feasible,key=rank)[0]
        if case['best'][target]!=winner:
            raise ValueError(f"objective {target} expected {winner}")
        stats['budget_winners']+=1
        # For each distinct cost, take the best previously affordable bundle.
        by_price={}
        for t in results:
            by_price.setdefault(t[1],[]).append(t)
        curve=[]
        incumbent=None
        for price in sorted(by_price):
            v=min(by_price[price],key=rank)
            if incumbent is None or rank(v)<rank(incumbent):
                curve.append(v[0])
                incumbent=v
        if case['steps'][target]!=curve:
            raise ValueError(f"budget frontier {target}")
        stats['frontier_points']+=len(curve)
for i,case in enumerate(cases,1):
    try:
        check(case)
    except Exception as exc:
        stats['failures'].append([i,str(exc)])
(evidence/'access-networkx.json').write_text(json.dumps(stats,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
print(stats)
if stats['failures']:
    raise SystemExit(1)

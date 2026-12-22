"""Check the browser solvers using independent CP-SAT integer models.

Run after `npm run bench`. The only nonstandard dependency is ortools.
The independent constraints deliberately do not call the TypeScript engines.
"""
import sys, json, gzip, time
from pathlib import Path
from itertools import product
from collections import Counter
import ortools
from ortools.sat.python import cp_model

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'evidence'
def cases(name):
    return json.loads(gzip.decompress((OUT/(name+'-cases.json.gz')).read_bytes()))

def solve_lex(model,objectives):
    solver=cp_model.CpSolver()
    solver.parameters.max_time_in_seconds=12.0
    solver.parameters.num_search_workers=1
    solver.parameters.random_seed=173
    values=[]
    for obj in objectives:
        if isinstance(obj,int):
            values.append(obj)
            continue
        model.minimize(obj)
        status=solver.solve(model)
        if status!=cp_model.OPTIMAL:
            return None,solver.status_name(status)
        val=round(solver.objective_value)
        values.append(val)
        model.add(obj==val)
    return values,'OPTIMAL'

def dispatch(z,fair=False):
    t=z['trip']
    n=len(t['stops'])
    v=range(n+1)
    d=t['minutes']
    dwell=[0]+[s['dwell'] for s in t['stops']]
    # Every vertex must be visited. The final arc to 0 closes a dummy cycle
    # for open trips, and adds real travel time only when a return is required.
    model=cp_model.CpModel()
    arcs={(i,j):model.new_bool_var(f'x{i}_{j}') for i in v for j in v if i!=j}
    model.add_circuit([(i,j,x) for (i,j),x in arcs.items()])
    H=sum(dwell)+(n+1)*max(map(max,d))
    eta=[0]+[model.new_int_var(0,H,f't{i}') for i in range(1,n+1)]
    for (i,j),x in arcs.items():
        if j:
            model.add(eta[j]==eta[i]+dwell[i]+d[i][j]).only_enforce_if(x)
    late,minutes,extras,weighted=[],[],[],[]
    for j,s in enumerate(t['stops'],1):
        if s['due'] is not None:
            missed=model.new_bool_var(f'late{j}')
            model.add(eta[j]>s['due']).only_enforce_if(missed)
            model.add(eta[j]<=s['due']).only_enforce_if(~missed)
            delay=model.new_int_var(0,H,'delay')
            model.add_max_equality(delay,[0,eta[j]-s['due']])
            late.append(s['people']*missed)
            minutes.append(s['people']*delay)
        extra=model.new_int_var(0,H,f'extra{j}')
        model.add_max_equality(extra,[0,eta[j]-d[0][j]])
        extras.append(extra)
        weighted.append(s['people']*extra)
    longest=model.new_int_var(0,H,'worst')
    model.add_max_equality(longest,extras)
    paid=[(i,j,x) for (i,j),x in arcs.items() if j or z['rules']['back']]
    duration=sum(dwell)+sum(x*d[i][j] for i,j,x in paid)
    distance=sum(x*t['metres'][i][j] for i,j,x in paid)
    objs=[sum(late),sum(minutes),*( [longest,duration] if fair else [duration,longest] ),sum(weighted),distance]
    received,status=solve_lex(model,objs)
    b=z['fair' if fair else 'best']
    fields=['latePeople','lateBy',*(['maxExtra','duration'] if fair else ['duration','maxExtra']),'totalExtra','metres']
    expected=[b[k] for k in fields]
    return {'status':status,'expected':expected,'independent':received,'match':expected==received}

def cutting(z):
    o=z['order']
    m=cp_model.CpModel()
    raw=o['raw']
    # The baseline is a feasible upper bound on fresh bars. Each part type has integer multiplicity.
    old=len(o['offcuts'])
    L=[s['mm'] for s in o['offcuts']]+[raw]*z['greedy'][0]
    B=range(len(L))
    y=[m.new_bool_var(f'open{j}') for j in B]
    q=[[m.new_int_var(0,p['count'],f'x{j}_{i}') for i,p in enumerate(o['parts'])] for j in B]
    for i,p in enumerate(o['parts']):
        m.add(sum(q[j][i] for j in B)==p['count'])
    costs=[]; stored=[];loads=[]
    N=sum(p['count'] for p in o['parts'])
    for j in B:
        parts=sum(q[j])
        m.add(parts<=y[j]*N)
        m.add(parts>=y[j])
        net=sum(q[j][i]*p['mm'] for i,p in enumerate(o['parts']))
        loads.append(net)
        factory=m.new_bool_var(f'end{j}')
        m.add(factory<=y[j])
        if not o['flush']:m.add(factory==0)
        off=m.new_int_var(0,L[j],f'left{j}')
        fixed=o['trim']*y[j]+o['kerf']*(parts-factory)
        m.add(net+fixed+off==L[j]*y[j])
        m.add(off==0).only_enforce_if(factory)
        save=m.new_bool_var(f'store{j}')
        m.add(off>=o['keep']).only_enforce_if(save)
        m.add(off<o['keep']).only_enforce_if(~save)
        short=m.new_int_var(0,L[j],f'short{j}')
        m.add(short==0).only_enforce_if(save)
        m.add(short==off).only_enforce_if(~save)
        stored.append(off-short+((1-y[j])*L[j] if j<old else 0))
        costs.append(fixed+short)
        if j>old:
            m.add(loads[j]<=loads[j-1])
    maximum=m.new_int_var(0,raw,'maximum')
    m.add_max_equality(maximum,stored)
    goals=[sum(y[old:])]
    if o.get('turnover'):
        margins=[]
        for j,amount in enumerate(stored):
            surplus=m.new_int_var(0,raw,f'margin{j}')
            m.add_max_equality(surplus,[0,amount-o['keep']])
            margins.append(surplus)
        goals.append(-sum(margins))
    answer,status=solve_lex(m,[*goals,sum(costs),sum(y),-maximum])
    return {'status':status,'expected':z['answer'],'independent':answer,'match':answer==z['answer'],'browserProof':z['proven']}

def composition_check(z):
    """A second CP-SAT model. Enumerate complete multisets per length, then
    solve integer counts, without the TS state recurrence or assignment model.
    Used on the bounded benchmark only, no candidate or bound from the app.
    """
    o=z['order']
    m=cp_model.CpModel()
    demand=[p['count'] for p in o['parts']]
    lengths=[p['mm'] for p in o['parts']]
    ways=[[] for n in demand]
    buys=[]; waste=[]; used=[]; margins=[]; longest=[]
    lots=Counter(v['mm'] for v in o['offcuts'])
    # Include a choice to leave each old bar uncut. Even a short uncut input remains inventory.
    for size,qty,old in [(*item,True) for item in lots.items()]+[(o['raw'],sum(demand),False)]:
        counts=[]
        ranges=[range(min(n,size//mm)+1) for n,mm in zip(demand,lengths)]
        for p in product(*ranges):
            count=sum(p)
            if not count and not old: continue
            net=sum(k*mm for k,mm in zip(p,lengths))
            if count:
                left=size-net-o['trim']-count*o['kerf']
                if left<0:
                    if o['flush'] and left==-o['kerf']: left=0
                    else: continue
                retained=left if left>=o['keep'] else 0
            else: retained=size
            mult=min([qty]+[n//k for n,k in zip(demand,p) if k])
            x=m.new_int_var(0,mult,'qty')
            counts.append(x)
            for i,n in enumerate(p):
                if n: ways[i].append(n*x)
            if count: used.append(x)
            if not old: buys.append(x)
            waste.append((size-net-retained)*x)
            margins.append(max(0,retained-o['keep'])*x)
            if retained:
                chosen=m.new_bool_var('chosen')
                m.add(x>=chosen)
                m.add(x<=mult*chosen)
                longest.append(retained*chosen)
        if old: m.add(sum(counts)==qty)
    for row,n in zip(ways,demand): m.add(sum(row)==n)
    mx=m.new_int_var(0,o['raw'],'longest')
    m.add_max_equality(mx,longest or [0])
    objectives=[sum(buys)]
    if o.get('turnover'): objectives.append(-sum(margins))
    answer,status=solve_lex(m,[*objectives,sum(waste),sum(used),-mx])
    return {'status':status,'expected':z['answer'],'independent':answer,'match':answer==z['answer'],'browserProof':z['proven']}

def check(kind):
    rows=cases('route' if kind.startswith('route') else kind)
    results=[]
    start=time.perf_counter()
    for i,z in enumerate(rows):
        d=composition_check(z) if kind=='stock-rotation' else cutting(z) if kind.startswith('stock') else dispatch(z,kind=='route-fair')
        d['case']=i+1
        results.append(d)
        if not d['match']: print('Difference',kind,d,flush=True)
        if (i+1)%40==0:
            print(kind,i+1,'/',len(rows),'%.1fs'%(time.perf_counter()-start),flush=True)
    group={'solver':'OR-Tools CP-SAT '+ortools.__version__,'kind':kind,'cases':len(results),
           'model':'composition counts' if kind=='stock-rotation' else 'per-bar assignment' if kind.startswith('stock') else 'circuit',
           'optimal':sum(d['status']=='OPTIMAL' for d in results),'matches':sum(d['match'] for d in results),
           'provedMismatches':[d['case'] for d in results if d['status']=='OPTIMAL' and not d['match'] and d.get('browserProof',True)],
           'elapsedSeconds':round(time.perf_counter()-start,3),'details':results}
    print({k:v for k,v in group.items() if k!='details'},flush=True)
    (OUT/(kind+'-cp-sat.json')).write_text(json.dumps(group,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
    if group['provedMismatches']: raise SystemExit('A browser optimality claim disagrees with CP-SAT')
    if group['optimal']!=len(results): raise SystemExit('An independent optimum is still unverified')
if __name__=='__main__':
    for which in sys.argv[1:] or ['route','route-fair','stock','stock-extra','stock-rotation']:
        check(which)

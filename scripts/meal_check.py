"""Independently replay the meal study from archived registry counts. Python standard library."""
import bisect
import csv
import datetime as dt
import gzip
import hashlib
import io
import json
import math
import statistics
from collections import Counter, defaultdict
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
E = ROOT / 'evidence'
HORIZONS = {'sameDay': (0, True), 'twoWeeks': (14, True), 'threeWeeks': (21, True), 'blind': (21, False)}
WEIGHTS = {'equal': (1,1), 'supply': (3,1), 'excess': (1,2)}
def read_json(f):
    return json.loads(f.read_text(encoding='utf8'))

def digest(b):
    return hashlib.sha256(b).hexdigest()

def require(value, message):
    if not value:
        raise ValueError(message)

@lru_cache(None)
def ordinal(s):
    return dt.date.fromisoformat(s).toordinal()

@lru_cache(None)
def iso(num):
    return dt.date.fromordinal(num).isoformat()

def groups(raw, key='id_name', end=2019, zero=False):
    data = defaultdict(list)
    for row in csv.DictReader(io.StringIO(raw.decode('utf-8-sig')),delimiter=';'):
        date = row['Date']
        if not 2017<=int(date[:4])<=end:
            continue
        name, code, level = (row[x].strip() for x in ['Nom du site','Identifiant du site','Type de site'])
        identity = (code, name) if key=='id_name' else (name, level)
        if not all(identity):
            continue
        try:
            booked, actual=int(row['Prévision']), int(row['Réel'])
        except ValueError:
            continue
        if not 0<booked<=999 or not (0 if zero else 1)<=actual<=999:
            continue
        data[identity,date].append((booked,actual))
    clean=defaultdict(list)
    conflicts=0
    affected=set()
    for (key,date),items in data.items():
        if len(items)!=1:
            conflicts+=len(items)
            affected.add(key)
            continue
        clean[key].append((ordinal(date),*items[0]))
    # Eligibility fixed using only pre-2019 records. Never select on 2019 test success.
    ready={key:sorted(seq) for key,seq in sorted(clean.items()) if sum(n<ordinal('2019-01-01') for n,_,_ in seq)>=60}
    return ready, {'ambiguous_records':conflicts,'ambiguous_groups':len(affected),'eligible_groups':len(ready)}

@lru_cache(None)
def recency(n):
    return [math.exp2((i+1-n)/max(4,n/2)) for i in range(n)]

def replay(seq, n, booked, days, flag):
    stop=bisect.bisect_left(seq,(n-days,))
    train=seq[max(0,stop-48):stop]
    require(len(train)>=8,'Insufficient data for the frozen cohort')
    dow=[actual for date,_,actual in train if date%7==n%7]
    weekday=math.floor(statistics.median((dow or [v[2] for v in train])[-4:])+.5)
    w=recency(len(train))
    values=sorted((max(0,actual + (booked-estimate if flag else 0)), w[j]*(3 if date%7==n%7 else 1))
                  for j,(date,estimate,actual) in enumerate(train))
    cumulative=[]
    total=0.0
    for _,mass in values:
        total+=mass
        cumulative.append(total)
    def q(prob):
        return values[bisect.bisect_left(cumulative,prob*total-1e-10)][0]
    def unweighted(prob):
        return values[math.ceil(prob*len(values)-1e-10)-1][0]
    return {'decision':iso(n-days),'latest':iso(train[-1][0]),'base':booked if flag else weekday,'weekday':weekday,
            'low':q(.1),'mid':q(.5),'high':q(.9),'predictions':{k:(q(a/(a+b)),unweighted(a/(a+b))) for k,(a,b) in WEIGHTS.items()}}

def check_primary(raw,meta):
    cohort,info=groups(raw)
    snapshot=read_json(ROOT/'src/meal/nantes.json')
    require(len(cohort)==len(snapshot),'Grouping differs')
    expected_count=0
    for idx,(key,seq) in enumerate(cohort.items()):
        v=snapshot[idx]
        require(key==(v['id'],v['name']) and [[iso(n),b,a] for n,b,a in seq]==v['days'],f'Source differs for stream {idx}')
        expected_count+=sum(n>=ordinal('2019-01-01') for n,_,_ in seq)
    require(expected_count==meta['counts']['test_2019'],'Wrong cohort size')
    archived=(E/'meal-daily.csv.gz').read_bytes()
    audit=read_json(E/'meal-audit.json')
    require(audit['daily_sha256']==digest(archived),'The archived predictions changed')
    examples=[]
    totals=defaultdict(Counter)
    distinct=set()
    # Avoid recomputing the same 48 days for each of the three weights.
    checked=0
    duplicates=0
    with gzip.open(io.BytesIO(archived),'rt',encoding='utf-8-sig',newline='') as f:
        reader=csv.DictReader(f)
        original=list(cohort.values())
        table=[{n:(b,a) for n,b,a in seq} for seq in original]
        cache={}
        for row in reader:
            setting,weight,i,when=row['timing'],row['weight'],int(row['idx']),row['date']
            key=(setting,weight,i,when)
            if key in distinct:
                duplicates+=1
                continue
            distinct.add(key)
            n=ordinal(when)
            require(when.startswith('2019-'),'Unexpected test year')
            booked,actual=table[i][n]
            k=(setting,i,n)
            if k not in cache:
                cache[k]=replay(original[i],n,booked,*HORIZONS[setting])
            prediction=cache[k]
            model,simple=prediction['predictions'][weight]
            expected={a:b for a,b in prediction.items() if a!='predictions'}
            expected.update(booked=booked,actual=actual,model=model,simple=simple)
            errors=[col for col,val in expected.items() if row[col]!=str(val)]
            if errors and len(examples)<8:
                examples.append([key,errors])
            checked+=len(expected)
            stats=totals[setting,weight]
            stats['n']+=1
            for attr in ['model','simple','base','weekday']:
                delta=expected[attr]-actual
                stats[attr+'_over']+=max(0,delta)
                stats[attr+'_short']+=max(0,-delta)
    for item in audit['summary']:
        case=item['timing'],item['setting']
        a,b=WEIGHTS[case[1]]
        computed=totals[case]
        require(computed['n']==expected_count,f'Wrong size for {case}')
        for col,key in [('model','model'),('simple','simple'),('base','base'),('weekday','same')]:
            over,short=computed[col+'_over'],computed[col+'_short']
            output=item['stats'][key]
            require([over,short,over*b+short*a]==[output['over'],output['short'],output['cost']],f'Wrong totals {case} {key}')
    info.update(daily_predictions=len(distinct),sets=len(totals),individual_fields=checked,duplicates=duplicates,
                independent_counts_match=True,first_differences=examples)
    require(len(distinct)==expected_count*len(HORIZONS)*len(WEIGHTS) and not duplicates and not examples,str(info))
    return info

def sensitivity(cohort,year,lead,known=True):
    totals=Counter()
    for seq in cohort.values():
        deltas=[]
        for n,b,a in seq:
            if iso(n)[:4]!=str(year):
                continue
            guess=replay(seq,n,b,lead,known)
            model,simple=guess['predictions']['equal']
            base=guess['base']
            totals.update(n=1,base=abs(a-base),model=abs(a-model),simple=abs(a-simple),
                          short=max(0,a-model),over=max(0,model-a),base_short=max(0,a-base),base_over=max(0,base-a))
            deltas.append(abs(a-model)-abs(a-base))
        if deltas:
            totals['groups']+=1
            diff=sum(deltas)
            totals['losses' if diff>0 else 'wins' if diff<0 else 'ties']+=1
    val=dict(totals)
    val.update(year=year,lead=lead,use_booked=known,improvement_pct=round(100*(1-totals['model']/totals['base']),3))
    return val

def run():
    meta=read_json(ROOT/'src/meal/nantes-source.json')
    raw=gzip.decompress((ROOT/'data/nantes-original.csv.gz').read_bytes())
    require(digest(raw)==meta['sha256_original'],'Unexpected register export')
    require(digest((ROOT/'src/meal/nantes.json').read_bytes())==meta['sha256_extract'],'Unexpected JSON')
    primary=check_primary(raw,meta)
    print('Independent replay',primary,flush=True)
    results=dict(source_sha256=digest(raw),original_register=meta['source'],license=meta['license'],
                 catalog_modified=meta['catalog_modified'],primary=primary,sensitivity={})
    for scenario,kwargs,years in [
        ('name_type',dict(key='name_type'),[2019]),
        ('allow_zero_actual',dict(zero=True),[2019]),
        ('frozen_cohort_new_years',dict(end=2022),[2020,2021,2022])
    ]:
        cohort,info=groups(raw,**kwargs)
        info['runs']=[sensitivity(cohort,year,lead) for year in years for lead in [0,14,21]]
        results['sensitivity'][scenario]=info
        print(scenario,[(q['year'],q['lead'],q['n'],q['improvement_pct']) for q in info['runs']],flush=True)
    (E/'meal-independent.json').write_bytes((json.dumps(results,ensure_ascii=False,indent=2)+'\n').encode())
if __name__=='__main__':
    run()

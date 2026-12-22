"""Rebuild inventories and every per-bar loss from the frozen multibatch traces.
Use --prove to additionally solve each non-greedy order via integer pattern counts.
No TypeScript or browser functions are used.
"""
from collections import Counter
import csv, gzip, json, sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
E=ROOT/'evidence'

def replay(case,method,prove):
    prev={}
    purchased=losses=manufactured=peak=bars=proved=0
    assert len(case[method])==len(case['orders'])==12
    for i,(o,r) in enumerate(zip(case['orders'],case[method]),1):
        assert (o['raw'],o['kerf'],o['trim'],o['keep'],o['flush'])==(3000,3,10,300,False)
        assert r['opening']==sum(prev.values())
        end=prev.copy()
        made=Counter()
        material=loss=credit=output=shrink=ordinal=0
        planned=[]
        for length,source,parts,kerfs,tail in r['bars']:
            bars+=1
            if source is None:
                assert length==o['raw']
                material+=1
            else:
                assert end.pop(source)==length
            assert len(parts)==kerfs>0
            assert all(0<=p<len(o['parts']) for p in parts)
            made.update(parts)
            product=sum(o['parts'][p]['mm'] for p in parts)
            output+=product
            fixed=o['kerf']*kerfs+o['trim']
            assert length-product-fixed==tail>=0
            loss+=fixed
            if tail>=o['keep']:
                ordinal+=1
                key=f'R{i:02}-{ordinal:02}'
                assert key not in prev
                planned.append(tail)
                actual=tail-case['gap']
                if actual>=o['keep']:
                    end[key]=actual
                    shrink+=case['gap']
                else: shrink+=tail
            else: loss+=tail
        planned.extend(n for k,n in prev.items() if k in end)
        assert made==Counter({k:p['count'] for k,p in enumerate(o['parts'])})
        assert len(end)==len(r['inventory']) and end=={b['id']:b['mm'] for b in r['inventory']}
        assert (r['closing'],r['fresh'],r['product'],r['loss'],r['discrepancy'])==(sum(end.values()),material,output,loss,shrink)
        assert sum(prev.values())+material*o['raw']==output+loss+shrink+sum(end.values())
        if prove and method!='greedy':
            from independent_check import composition_check
            order=dict(o,offcuts=[dict(id=k,mm=n) for k,n in prev.items()],turnover=method=='turnover')
            credit=sum(max(0,n-o['keep']) for n in planned)
            key=[material]+([-credit] if order['turnover'] else [])+[loss,len(r['bars']),-max([0]+planned)]
            result=composition_check(dict(order=order,answer=key,proven=True))
            assert result['status']=='OPTIMAL' and result['match'], (case['phase'],case['gap'],case['chain'],method,i,result)
            proved+=1
        prev=end
        peak=max(peak,len(prev))
        purchased+=material
        losses+=loss+shrink
        manufactured+=output
    assert manufactured+losses+sum(prev.values())==purchased*3000
    return purchased,losses,sum(prev.values()),manufactured,peak,bars,proved

def check(prove=False):
    if not __debug__: raise RuntimeError('Please run without -O to enable assertions')
    cases=json.loads(gzip.decompress((E/'stock-chains.json.gz').read_bytes()))
    assert len(cases)==160
    summary=json.loads((E/'stock-chains.json').read_text(encoding='utf8'))['result']
    assert len(summary)==4
    bars=proved=orders=0
    for group in summary:
        phase,gap=group['phase'],group['gap']
        seq=[v for v in cases if v['phase']==phase and v['gap']==gap]
        assert [q['chain'] for q in seq]==list(range(1,41))
        prefix='holdout-' if phase=='holdout' else ''
        with (E/f'stock-chains-{prefix}{gap}.csv').open(encoding='utf-8-sig',newline='') as stream:
            table=[{k:int(v) for k,v in row.items()} for row in csv.DictReader(stream)]
        assert len(table)==len(seq)
        for j,(case,row) in enumerate(zip(seq,table),1):
            assert (row['series'],row['orders'],row['shortened_mm'])==(j,12,gap)
            peak=0
            for method,labels in [('main',('new_bars','loss','inventory')),('greedy',('greedy_bars','greedy_loss','greedy_inventory')),('turnover',('rotating','rotating_loss','rotating_inventory'))]:
                buy,waste,end,output,maxlots,count,n=replay(case,method,prove)
                assert (buy,waste,end,output)==tuple(row[k] for k in (*labels,'product'))
                peak=max(peak,maxlots)
                bars+=count;proved+=n;orders+=len(case['orders'])
            assert peak==row['max_lots']
        assert max(v['max_lots'] for v in table)==group['maxLots']
        for key,v in group['totals'].items(): assert v==sum(row[key] for row in table)
        for key,baseline,less,more in [('new_bars','greedy_bars','fewerBars','moreBars'),('loss','greedy_loss','lowerLoss','higherLoss'),
              ('rotating','greedy_bars','rotationFewer','rotationMore'),('rotating_loss','greedy_loss','rotationLessLoss','rotationMoreLoss')]:
            assert sum(r[key]<r[baseline] for r in table)==group[less]
            assert sum(r[key]>r[baseline] for r in table)==group[more]
        print(phase,gap,'OK',orders,'orders',proved,'solved',flush=True)
    result=dict(sequences=80,orders=960,shorteningMm=[0,5],methods=3,replayed=orders,bars=bars,
                balanceErrors=0,tableDifferences=0)
    if prove:
        import ortools
        result.update(solver='OR-Tools CP-SAT '+ortools.__version__,model='independent pattern multiplicities',
                      checkedPlanObjectives=proved,objectiveMismatches=0)
    print(result)
    file='stock-flow-proof.json' if prove else 'stock-flow-check.json'
    (E/file).write_text(json.dumps(result,indent=2)+'\n',encoding='utf8')
if __name__=='__main__':check('--prove' in sys.argv)

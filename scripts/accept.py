"""Run the existing checks in a fixed order, persist a log after every command."""
import argparse
import hashlib
import json
import os
import platform
import re
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from time import perf_counter

ROOT=Path(__file__).resolve().parents[1]
os.chdir(ROOT)
E=ROOT/'evidence'
E.mkdir(exist_ok=True)
parser=argparse.ArgumentParser()
parser.add_argument('stage',choices=['first','other','all'],default='all',nargs='?')
parser.add_argument('--local-tlc',action='store_true',help='Rebuild the zone matrices from the separately downloaded TLC source files.')
args=parser.parse_args()
if not __debug__: raise SystemExit('Do not pass -O. This suite requires assertions.')
def read(name):return json.loads((E/name).read_bytes())
def digest(file):return hashlib.sha256(Path(file).read_bytes()).hexdigest()
def now():return datetime.now(timezone.utc).isoformat(timespec='seconds')
def run(stage,commands):
    log=E/('accept-'+stage+'.txt')
    out=E/('accept-'+stage+'.json')
    data={'started':now(),'platform':platform.system(),'python':platform.python_version(),
          'node':subprocess.check_output(['node','--version'],text=True).strip(),'result':'running','steps':[]}
    def save():out.write_bytes((json.dumps(data,indent=2,ensure_ascii=False)+'\n').encode())
    save()
    with log.open('w',encoding='utf8',newline='\n') as stream:
        for line in commands:
            start=perf_counter()
            print('>',line,flush=True)
            cmd=line.split()
            if cmd[0]=='python':cmd[0]=sys.executable
            if cmd[0]=='npm':cmd[0]=shutil.which('npm.cmd' if os.name=='nt' else 'npm') or 'npm'
            proc=subprocess.run(cmd,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,encoding='utf8',errors='replace',
                                env={**os.environ,'PYTHONUTF8':'1','NO_COLOR':'1'})
            text=re.sub(r'\x1b\[[0-9;]*m','',proc.stdout).replace(str(ROOT),'.').replace(ROOT.as_uri(),'file:///workspace')
            stream.write('$ '+line+'\n'+text+'\nexit '+str(proc.returncode)+'\n\n')
            stream.flush()
            rec={'command':line,'exit':proc.returncode,'seconds':round(perf_counter()-start,2)}
            data['steps'].append(rec)
            if line=='npm run verify':
                data['tests']={key:int(val) for key,val in re.findall(r'\b(tests|pass|fail|cancelled|skipped|todo)\s+(\d+)',text)}
            if proc.returncode!=0:
                data['result']='failed';save();print(text[-3500:]);raise SystemExit(proc.returncode)
            print('  OK',rec['seconds'],'s',flush=True)
            save()
    try:
        if stage=='first':
            data['html_sha256']={p.name:digest(p) for p in sorted((ROOT/'dist').glob('*.html')) if p.stem in {'归线','余尺','饭量簿','连步'}}
            assert len(data['html_sha256'])==4
            ui=read('ui.json')
            assert len(ui['apps'])==4
            data['browser']=ui['browser']
            data['offline_workflow_groups']={k:len(v['checks']) for k,v in ui['apps'].items()}
            assert all(v['pass'] and not v['errors'] and not v['requests'] for v in ui['apps'].values())
            meal=read('meal-rehearsal.json')
            assert meal['sha256']==data['html_sha256']['饭量簿.html']
            data['meal_browsers']=[dict(name=v['engine'],version=v.get('version'),passed=bool(v.get('passed')),settings=len(v['runs']),
                                          cells=sum(x['checkedCells'] for x in v['runs'])) for v in meal['runs']]
            assert any(v['passed'] and v['settings']==12 for v in data['meal_browsers'])
            a=read('meal-independent.json')['primary']
            assert a['independent_counts_match'] and not a['first_differences'] and a['daily_predictions']==139548
            assert not read('access-networkx.json')['failures']
        else:
            data['objectives']={}
            for name in ['route','route-fair','stock','stock-extra','stock-rotation']:
                x=read(name+'-cp-sat.json')
                assert x['matches']==x['optimal']==x['cases']
                data['objectives'][name]=x['matches']
            assert read('stock-flow-proof.json')['checkedPlanObjectives']==3840
            assert not read('route-transfer-check.json')['failed_tasks']
    except Exception:
        data['result']='inconsistent';save();raise
    data.update(result='passed',finished=now(),log_sha256=digest(log))
    save()
    print(stage,'passed',flush=True)

if args.stage in ['first','all']:
    run('first',['python scripts/prepare_meals.py','npm run audit:meal','python scripts/meal_check.py',
                 'npm run verify','npm run demo:meal','python scripts/network_check.py'])
if args.stage in ['other','all']:
    run('other',(['python scripts/prepare_tlc.py'] if args.local_tlc else [])+
        ['python scripts/transfer_check.py','python scripts/independent_check.py route route-fair',
         'npm run audit:stock','python scripts/stock_flow_check.py',
         'python scripts/independent_check.py stock stock-extra stock-rotation','python scripts/stock_flow_check.py --prove'])

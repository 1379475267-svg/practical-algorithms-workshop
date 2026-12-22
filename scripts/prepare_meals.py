"""Rebuild the archived Nantes evaluation extract. Standard library only."""
from collections import Counter, defaultdict
from pathlib import Path
from urllib.request import urlopen
from datetime import date
import csv, gzip, hashlib, io, json, sys

ROOT = Path(__file__).resolve().parents[1]
SOURCE = 'https://data.nantesmetropole.fr/api/explore/v2.1/catalog/datasets/244400404_nombre-convives-jour-cantine-nantes-2011/exports/csv?use_labels=true'
LANDING = 'https://www.data.gouv.fr/datasets/nombre-de-convives-par-jour-et-par-cantine-a-nantes-depuis-2011'
LICENSE = 'https://www.data.gouv.fr/pages/legal/licences/etalab-2-0'

def extract(raw:bytes):
    data = csv.DictReader(io.StringIO(raw.decode('utf-8-sig')), delimiter=';')
    assert {'Identifiant du site', 'Nom du site', 'Date', 'Prévision', 'Réel'} <= set(data.fieldnames or []), 'Unexpected CSV schema'
    counts = Counter()
    valid = defaultdict(list)
    for row in data:
        counts['raw'] += 1
        when = date.fromisoformat(row['Date'])
        if not 2017 <= when.year <= 2019:
            counts['outside_window'] += 1
            continue
        code, title = row['Identifiant du site'].strip(),row['Nom du site'].strip()
        if not code or not title:
            counts['missing_site'] += 1
            continue
        planned, actual = row['Prévision'].strip(),row['Réel'].strip()
        if not planned.isdecimal() or not actual.isdecimal():
            counts['missing_pair'] += 1
            continue
        planned, actual = int(planned),int(actual)
        if min(planned,actual)==0:
            counts['zero_pair'] += 1
            continue
        if max(planned,actual)>999:
            counts['out_of_range'] += 1
            continue
        valid[code,title,when.isoformat()].append([planned, actual])
    groups = defaultdict(list)
    for (code,title,when),rows in valid.items():
        if len(rows)!=1:
            counts['duplicate'] += len(rows)
            continue
        groups[code,title].append([when,*rows[0]])
    # Membership is based solely on records BEFORE the fixed test year.
    sites=[]
    for (code,title),rows in sorted(groups.items()):
        history=sum(x[0]<'2019-01-01' for x in rows)
        if history<60:
            counts['short_history'] += len(rows)
            continue
        sites.append({'id':code,'name':title,'days':sorted(rows)})
        counts['pre_2019'] += history
        counts['test_2019'] += len(rows)-history
    assert counts['raw'] == sum(counts.values())-counts['raw']
    meta={
      'source':'Ville de Nantes', 'title':'Nombre de convives par jour et par cantine à Nantes depuis 2011',
      'catalog_modified':'2020-12-15', 'download_date_utc':'2026-12-21',
      'license':'Licence Ouverte 2.0', 'licenseUrl':LICENSE, 'url':LANDING, 'csv':SOURCE,
      'sha256_original':hashlib.sha256(raw).hexdigest(),
      'scope':'2017–2019, pairs in [1, 999], unique site ID + name + date, >=60 valid pre-2019 days',
      'cohort':len(sites), 'sites_with_2019':sum(any(d[0][:4]=='2019' for d in s['days']) for s in sites),
      'counts':{k:counts[k] for k in ['raw','outside_window','missing_site','missing_pair','zero_pair','out_of_range','duplicate','short_history','pre_2019','test_2019']}
    }
    return meta, sites

if __name__ == '__main__':
    # No live download on the default path. A changed upstream resource must not overwrite the archived extract.
    if len(sys.argv)>1 and sys.argv[1]=='--fetch':
        raw=urlopen(SOURCE,timeout=120).read()
    else:
        path=Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'data'/'nantes-original.csv.gz'
        raw=gzip.decompress(path.read_bytes()) if path.suffix=='.gz' else path.read_bytes()
    expected='8d1616c122900e0bad49dd1b16cd650fc70588b498442aa7e9ffcbddd6009ac2'
    if hashlib.sha256(raw).hexdigest()!=expected:
        raise SystemExit('CSV changed. The archived 2019 study has not been overwritten. Re-run without arguments to use the frozen copy.')
    meta,sites=extract(raw)
    data=(json.dumps(sites,ensure_ascii=False,separators=(',',':'))+'\n').encode()
    meta['sha256_extract']=hashlib.sha256(data).hexdigest()
    out=ROOT/'src'/'meal'
    (out/'nantes.json').write_bytes(data)
    output=json.dumps(meta,ensure_ascii=False,indent=2)+'\n'
    (out/'nantes-source.json').write_bytes(output.encode())
    print(output)

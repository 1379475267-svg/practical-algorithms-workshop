"""Aggregate public TLC data locally. The distributed apps only contain zone-to-zone aggregates."""
import argparse
import csv
import hashlib
import json
import shutil
from pathlib import Path
from urllib.request import urlopen
import duckdb

ROOT=Path(__file__).resolve().parents[1]
BASE='https://d37ci6vzurychx.cloudfront.net/'
FILES=['misc/taxi_zone_lookup.csv','trip-data/yellow_tripdata_2025-01.parquet','trip-data/yellow_tripdata_2025-02.parquet']
EXPECTED={'2025-01':'9af277e4c0d3f9deb30644da822981e1e7df6af58313170fd3aa8a474485488a',
          '2025-02':'037cba555a73663f3a51a2c27816e40e3feb364769942bdf122b9da31e377bd3'}
MINIMUM=30

def inputs(dir_path,download):
    files=[]
    hashes=[]
    for resource in FILES:
        output=dir_path/Path(resource).name
        if download and not output.exists():
            dir_path.mkdir(parents=True,exist_ok=True)
            temp=output.with_suffix('.download')
            with urlopen(BASE+resource,timeout=240) as src,temp.open('wb') as dst:
                shutil.copyfileobj(src,dst)
            temp.replace(output)
        file_hash=hashlib.sha256(output.read_bytes()).hexdigest()
        for month,expected in EXPECTED.items():
            if month in resource and file_hash!=expected:
                raise ValueError('Upstream file changed, preserving the frozen aggregates for '+month)
        hashes.append({'url':BASE+resource,'sha256':file_hash,'bytes':output.stat().st_size})
        files.append(str(output))
    return files,hashes

def aggregate(file,month):
    con=duckdb.connect(':memory:')
    con.execute("SET threads=3")
    count=con.execute('SELECT count(*) FROM read_parquet(?)',[file]).fetchone()[0]
    # Include all reported rides with valid distinct zones and plausible positive elapsed times.
    # No fares, coordinates, identities or individual trips are retained.
    data=con.execute("""
        WITH base AS (
          SELECT PULocationID AS a, DOLocationID AS b, tpep_pickup_datetime AS t,
            date_diff('second', tpep_pickup_datetime, tpep_dropoff_datetime) AS duration
          FROM read_parquet(?)
        )
        SELECT a,b,count(*) AS n, median(duration) AS seconds
        FROM base
        WHERE a BETWEEN 1 AND 263 AND b BETWEEN 1 AND 263 AND a<>b
          AND t >= CAST(? AS DATE) AND t < CAST(? AS DATE)+INTERVAL 1 MONTH
          AND isodow(t) BETWEEN 1 AND 5 AND hour(t) >= 9 AND hour(t)<16
          AND duration BETWEEN 60 AND 5400
        GROUP BY a,b
        ORDER BY a,b
        """,[file,month+'-01',month+'-01']).fetchall()
    con.close()
    return {'raw':count,'filtered':sum(t[2] for t in data)}, {(a,b):(n,sec) for a,b,n,sec in data}

def run():
    parser=argparse.ArgumentParser()
    parser.add_argument('--fetch',action='store_true')
    parser.add_argument('--dir',type=Path,default=ROOT/'.research')
    args=parser.parse_args()
    (lookup,jan,feb),hashes=inputs(args.dir,args.fetch)
    with open(lookup,encoding='utf-8-sig',newline='') as f:
        names={int(r['LocationID']):r['Zone'] for r in csv.DictReader(f)}
    jan_meta,jan_pairs=aggregate(jan,'2025-01')
    count={k:sum(n for (a,_),(n,_) in jan_pairs.items() if a==k) for k in range(1,264)}
    # A deterministic January-only selection. All origins and all sets of four other zones are scored.
    ids=[]
    for k in sorted(count,key=lambda k:(-count[k],k)):
        if all(min(jan_pairs.get((k,j),(0,))[0],jan_pairs.get((j,k),(0,))[0])>=MINIMUM for j in ids):
            ids.append(k)
        if len(ids)==12:
            break
    if len(ids)<5:
        raise ValueError('Too few sufficiently connected training zones')
    feb_meta,feb_pairs=aggregate(feb,'2025-02')
    def part(meta,graph):
        volume=[[graph.get((a,b),(0,0))[0] for b in ids] for a in ids]
        times=[[0 if a==b else graph.get((a,b),(0,None))[1] for b in ids] for a in ids]
        all_edges=[n for i,row in enumerate(volume) for j,n in enumerate(row) if i!=j]
        return dict(**meta,counts=volume,seconds=times,selected=sum(all_edges),min_pair=min(all_edges),
                    missing=sum(k<MINIMUM for k in all_edges))
    result={
        'source':'NYC Taxi and Limousine Commission, Yellow Taxi Trip Records',
        'url':'https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page',
        'terms':'https://www.nyc.gov/opendata/get-started/FAQs',
        'download_utc':'2026-12-22','files':hashes,
        'rules':'Weekdays 09:00-15:59 local pickup, 60-5400 seconds, distinct zones 1-263, min 30 per directed pair.',
        'minimum':MINIMUM,'zones':[{'id':k,'name':names[k],'january_pickups':count[k]} for k in ids],
        'jan':part(jan_meta,jan_pairs),'feb':part(feb_meta,feb_pairs)
    }
    out=ROOT/'data'/'tlc-zone-times.json'
    out.write_bytes((json.dumps(result,ensure_ascii=False,indent=2)+'\n').encode())
    print(ids)
    for key in ['jan','feb']:
        print(key,{k:v for k,v in result[key].items() if k not in ('counts','seconds')})
if __name__=='__main__':
    run()

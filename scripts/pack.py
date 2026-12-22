"""Collect this internal release without the local development environment or personal data."""
import hashlib, json, re, zipfile, tempfile, sys
from pathlib import Path
from urllib.parse import unquote
from html.parser import HTMLParser
from xml.etree import ElementTree as ET
root=Path(__file__).resolve().parents[1]
def sha(d):return hashlib.sha256(d).hexdigest()
def read(f):return json.loads((root/f).read_bytes())
def check(condition,msg):
    if not condition:raise ValueError(msg)
files={root/x for x in ['打开作品集.html','README.md','阶段验收.md','.gitattributes','.gitignore','package.json','package-lock.json','tsconfig.json',
          'output/docx/项目说明与试点手册.docx','output/饭量簿-离线演示.mp4']}
for name in ['src','tests','docs','scripts','samples','evidence','data']:
    for fp in (root/name).rglob('*'):
        if fp.is_file() and not any(p.startswith('.') or p=='__pycache__' for p in fp.relative_to(root).parts) and fp.suffix not in {'.pyc','.log'}:
            files.add(fp)
a=read('evidence/accept-first.json')
b=read('evidence/accept-other.json')
for item,stage in ((a,'first'),(b,'other')):
    check(item['result']=='passed',stage)
    check(sha((root/f'evidence/accept-{stage}.txt').read_bytes())==item['log_sha256'],'log changed')
for name,expected in a['html_sha256'].items():
    fp=root/'dist'/name
    check(sha(fp.read_bytes())==expected,'recheck '+name)
    files.add(fp)
video=read('evidence/meal-demo.json')
check(video['html']==a['html_sha256']['饭量簿.html'],'stale video')
check(sha((root/'output/饭量簿-离线演示.mp4').read_bytes())==video['video'],'video changed')
names={f.relative_to(root).as_posix():f for f in files}
for f in files:
    check(f.is_file() and f.resolve().is_relative_to(root) and not f.is_symlink(),f)
    check(f.suffix.lower() not in {'.exe','.dll','.bin','.ps1','.env','.bat','.pfx','.db','.parquet','.pdf'},f.name)
class Targets(HTMLParser):
    def __init__(self):super().__init__();self.urls=[]
    def handle_starttag(self,tag,attrs):
        for k,v in attrs:
            if k in ('src','href'):self.urls.append(v)
links=0
for name,f in names.items():
    if f.suffix=='.md':targets=re.findall(r'\]\(([^)]+)\)',f.read_text(encoding='utf-8-sig'))
    elif name=='打开作品集.html':
        parser=Targets();parser.feed(f.read_text(encoding='utf8'));targets=parser.urls
    else:continue
    for v in targets:
        if v.startswith(('https://','http://','#')):continue
        check((f.parent/unquote(v.split('#')[0])).resolve() in files,(name,v))
        links+=1
with zipfile.ZipFile(root/'output/docx/项目说明与试点手册.docx') as word:
    check(word.testzip() is None,'docx CRC')
    xml=ET.fromstring(word.read('word/document.xml'))
    table_count=len(xml.findall('.//{http://schemas.openxmlformats.org/wordprocessingml/2006/main}tbl'))
    urls=[z.attrib['Target'] for z in ET.fromstring(word.read('word/_rels/document.xml.rels')) if z.get('TargetMode')=='External']
    check(table_count==10 and len(urls)==7 and all(z.startswith('https://') for z in urls),'docx structure')
manifest={k:sha(names[k].read_bytes()) for k in sorted(names)}
target=root.parent/'实用算法工具箱.zip'
tmp=root/'tmp'
tmp.mkdir(exist_ok=True)
archive=tmp/'internal-build.zip'
with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=7) as z:
    for name in sorted(names):z.write(names[name],'实用算法工具箱/'+name)
    z.writestr('实用算法工具箱/SHA256SUMS.txt',''.join(code+'  '+name+'\n' for name,code in manifest.items()))
with zipfile.ZipFile(archive) as z:
    check(z.testzip() is None,'ZIP CRC failed')
    check(all(not Path(v).is_absolute() and '..' not in Path(v).parts for v in z.namelist()),'bad name')
    location=Path(tempfile.mkdtemp(prefix='离线复验 ',dir=tmp))
    z.extractall(location)
folder=location/'实用算法工具箱'
check(all(sha((folder/n).read_bytes())==h for n,h in manifest.items()),'file hash mismatch')
archive.replace(target)
digest=sha(target.read_bytes())
(target.parent/(target.name+'.sha256')).write_bytes((digest+'  '+target.name+'\n').encode())
stage={'archive':target.name,'bytes':target.stat().st_size,'files_including_manifest':len(manifest)+1,'sha256':digest,
       'local_references':links,'crc':'passed','verified_files':len(manifest),'docx_tables':table_count,'docx_source_links':len(urls)}
(tmp/'last-package.json').write_text(json.dumps({**stage,'directory':str(folder)},ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(stage,ensure_ascii=False,indent=2))
print(folder)

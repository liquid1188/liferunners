"""Checks every outside link on the built site, one site at a time, and sorts gone-for-good links from ones that are only blocked or slow.
Run after a build: python3 scripts/check_links.py. Collect links first with the snippet in notes, then copy the dead ones into data/deadlinks.json."""
import json,subprocess,time,concurrent.futures as cf
from urllib.parse import urlparse
L=json.load(open('/tmp/alllinks.json'))
UA='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'
PARK=('hugedomains.com','sedo.com','dan.com','afternic.com','godaddy.com/domainsearch','parkingcrew','bodis.com','sinislot','domainmarket','undeveloped.com')
SKIP=('facebook.com','instagram.com','twitter.com','x.com','linkedin.com','fonts.googleapis','fonts.gstatic','youtube.com','youtu.be','wp-admin')
def curl(u,t=30):
    r=subprocess.run(['curl','-s','-o','/dev/null','-L','--max-redirs','8','-m',str(t),'-A',UA,'-H','Accept: text/html,*/*','-H','Accept-Language: en-US,en','-w','%{http_code} %{exitcode} %{url_effective}',u],capture_output=True,text=True)
    c,e,eff=(r.stdout.split(' ',2)+['',''])[:3]; return c,e,eff
homecache={}
LOG=open('/tmp/linklog.jsonl','w')
def home(h,scheme):
    k=(h,scheme)
    if k not in homecache: homecache[k]=curl(f'{scheme}://{h}/',30)
    return homecache[k]
def classify(u):
    h=urlparse(u).hostname or ''
    if any(s in u for s in SKIP): return 'skip',''
    c,e,eff=curl(u)
    if c=='000' and e=='28': c,e,eff=curl(u,60)
    if any(p in eff for p in PARK): return 'dead','parked domain'
    if e=='6': return 'dead','site no longer exists'
    if c=='000':
        hc,he,_=home(h,'http')
        if he=='6': return 'dead','site no longer exists'
        if he in('7',): return 'dead','site refuses connections'
        if hc=='000': return 'dead','site does not respond'
        return 'check','page did not load (site is up)'
    if c in('404','410'):
        hc,he,_=home(h,urlparse(u).scheme)
        if hc in('404','403','000'): return 'blocked','site blocks checks'
        return 'dead','page removed ('+c+')'
    return 'ok',c
def runhost(items):
    out=[]
    for u in items:
        r=(u,)+classify(u); out.append(r); LOG.write(json.dumps(r)+'\n'); LOG.flush(); time.sleep(0.3)
    return out
byhost={}
for u in L:
    if (urlparse(u).hostname or '').endswith('liferunners.org'): continue
    byhost.setdefault(urlparse(u).hostname,[]).append(u)
res=[]
with cf.ThreadPoolExecutor(48) as ex:
    for r in ex.map(runhost,byhost.values()): res+=r
json.dump(res,open('/tmp/linkstatus.json','w'))
from collections import Counter
print(Counter(r[1] for r in res))

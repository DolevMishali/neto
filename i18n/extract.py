import sys,json,re
import os
HERE=os.path.dirname(os.path.abspath(__file__));ROOT=os.path.dirname(HERE)
sys.path.insert(0,HERE)
from jstok import Tok,HEB
from srcload import load
s=load(ROOT)
a=s.index('<script>')+8;b=s.index('</script>',a)
js=s[a:b]
t=Tok(js);t.run()
recs=[r for r in t.recs if HEB.search(js[r[1]:r[2]])]
print('js literals with hebrew',len(recs))
def unesc_str(raw):
    q=raw[0];body=raw[1:-1]
    return re.sub(r'\\(u\{?[0-9a-fA-F]+\}?|.)',lambda m:{'n':'\n','t':'\t'}.get(m.group(1),m.group(1)) if not m.group(1).startswith('u') else chr(int(m.group(1)[1:].strip('{}'),16)),body)
vals=[]
for r in recs:
    raw=js[r[1]:r[2]]
    v=unesc_str(raw) if r[0]=='str' else raw.replace('\\`','`').replace('\\$','$').replace('\\\\','\\')
    vals.append(v)
# markup
m0=s.index('<body>')+6;m1=s.index('<script>')
mk=s[m0:m1]
# strip style blocks for scanning
segs=[]
for m in re.finditer(r'<style>.*?</style>',mk,re.S):pass
txt=[]
pos=0
nost=re.sub(r'<style>.*?</style>',lambda m:' '*len(m.group(0)),mk,flags=re.S)
for m in re.finditer(r'>([^<]+)<',nost):
    if HEB.search(m.group(1)):txt.append(m.group(1).strip())
for m in re.finditer(r'(\w[\w-]*)="([^"]*)"',nost):
    if HEB.search(m.group(2)):txt.append(m.group(2))
allv=vals+txt+[re.search(r'<title>(.*?)</title>',s).group(1)]
u=[]
for v in allv:
    if v not in u:u.append(v)
print('unique',len(u),'chars',sum(len(x) for x in u))
json.dump(u,open(os.path.join(HERE,'he_all.json'),'w',encoding='utf-8'),ensure_ascii=False,indent=0)

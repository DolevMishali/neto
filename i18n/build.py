import json
import os
import re
import sys

HERE=os.path.dirname(os.path.abspath(__file__));ROOT=os.path.dirname(HERE)
sys.path.insert(0,HERE)
import dictcheck
from jstok import HEB, Tok
from srcload import load

SRC=os.path.join(ROOT,'src','index.html');OUT=os.path.join(ROOT,'dist','index.html')
s=load(ROOT)
D=json.load(open(os.path.join(HERE,'dict.json'),encoding='utf-8'))
# More languages: i18n/<code>.json, keyed by the same Hebrew source text as dict.json (English).
# RTL holds the right-to-left ones; every other language is laid out left to right.
EXTRA=['ar','ru','am'];RTL={'he','ar'}
XD={c:json.load(open(os.path.join(HERE,c+'.json'),encoding='utf-8')) for c in EXTRA if os.path.exists(os.path.join(HERE,c+'.json'))}
ids={};HE=[];EN=[];XT={c:[] for c in XD};missing=[]
def gid(v):
    if v not in ids:
        ids[v]=len(HE);HE.append(v)
        if v not in D:missing.append(v)
        EN.append(D.get(v,v))
        for c in XD:XT[c].append(XD[c].get(v,v))
    return ids[v]
def brand(i):
    HE[i]='נטו';EN[i]='Neto'
    for c in XD:XT[c][i]='Neto'
def unesc_str(raw):
    body=raw[1:-1]
    return re.sub(r'\\(u\{?[0-9a-fA-F]+\}?|.)',lambda m:{'n':'\n','t':'\t'}.get(m.group(1),m.group(1)) if not m.group(1).startswith('u') else chr(int(m.group(1)[1:].strip('{}'),16)),body)
a=s.index('<script>')+8;b=s.index('</script>',a)
js=s[a:b]
t=Tok(js);t.run()
recs=[r for r in t.recs if HEB.search(js[r[1]:r[2]])]
out=[];pos=0
for kind,st,en,prev in recs:
    raw=js[st:en]
    if kind=='str':
        before=js[max(0,st-6):st].rstrip()
        if before.endswith('KZ(') or before.endswith('KZP('):continue
        v=unesc_str(raw);i=gid(v)
        # object key?
        k=en
        while js[k] in ' \t\n':k+=1
        isKey = js[k]==':' and prev in ('{',',')
        rep=f'[_t({i})]' if isKey else f'_t({i})'
    else:
        v=raw.replace('\\`','`').replace('\\$','$').replace('\\\\','\\');i=gid(v)
        rep='${_t(%d)}'%i
    out.append(js[pos:st]);out.append(rep);pos=en
out.append(js[pos:]);js2=''.join(out)
# markup
m0=s.index('<body>')+6;m1=s.index('<script>')
mk=s[m0:m1]
parts=re.split(r'(<style>.*?</style>)',mk,flags=re.S)
styles=[];shell=[]
for p in parts:
    if p.startswith('<style>'):styles.append(p);continue
    def tx(m):
        t0=m.group(1)
        if not HEB.search(t0):return '>'+t0+'<'
        k=t0.strip()
        if k=='נטו':
            i=gid('נטו\u2060');brand(i)
        else:i=gid(k)
        return '>'+t0.replace(k,'{{%d}}'%i)+'<'
    p=re.sub(r'>([^<]+)<',tx,p)
    def ta(m):
        v=m.group(2)
        if not HEB.search(v):return m.group(0)
        if v=='נטו':
            i=gid('נטו\u2060');brand(i)
        else:i=gid(v)
        return m.group(1)+'="{{%d}}"'%i
    p=re.sub(r'(\w[\w-]*)="([^"]*)"',ta,p)
    shell.append(p)
title=re.search(r'<title>(.*?)</title>',s).group(1);tid=gid(title)
# dictionary checks (see dictcheck.py). --strict fails the build on any problem (CI);
# --prune deletes dictionary entries the source no longer uses.
used=list(ids)  # lookup keys: the brand is keyed 'נטו' + U+2060 (see above)
problems=dictcheck.check(D,used)
if '--prune' in sys.argv and problems['unused']:
    keep={k:v for k,v in D.items() if k in set(used)}
    with open(os.path.join(HERE,'dict.json'),'w',encoding='utf-8',newline='\n') as f:f.write(json.dumps(keep,ensure_ascii=False,indent=0)+'\n')
    print('pruned',len(D)-len(keep),'unused entries');problems['unused']=[]
n_problems=dictcheck.report(problems)
for c in XD:
    pc=dictcheck.check(XD[c],used)
    if '--prune' in sys.argv and pc['unused']:
        keep={k:v for k,v in XD[c].items() if k in set(used)}
        with open(os.path.join(HERE,c+'.json'),'w',encoding='utf-8',newline='\n') as f:f.write(json.dumps(keep,ensure_ascii=False,indent=0)+'\n')
        print(c+': pruned',len(XD[c])-len(keep),'unused entries');pc['unused']=[]
    if any(pc.values()):print('['+c+']')
    n_problems+=dictcheck.report(pc)
def J(x):return json.dumps(x,ensure_ascii=False).replace('</','<\\/')
LANGS=['he','en']+list(XD)
TABLES=''.join(f',{c}:{J(XT[c])}' for c in XD)
boot=f'''const LANGS={J(LANGS)},RTL_LANGS={J(sorted(RTL))};
const LANG=(()=>{{const rd=(r)=>{{try{{return JSON.parse(r||'{{}}')}}catch(e){{return {{}}}}}};let v=String(window.name).startsWith('neto-s:')?rd(window.name.slice(7)):null;if(!v)try{{v=rd(localStorage.getItem('shekel-v1'))}}catch(e){{v={{}}}}if(LANGS.includes(v.lang))return v.lang;if(v.ageSet!=null)return 'he';const m={{he:'he',iw:'he',en:'en',ar:'ar',ru:'ru',am:'am'}};let d=[];try{{d=navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language]}}catch(e){{}}for(const l of d){{const c=m[String(l||'').slice(0,2).toLowerCase()];if(c&&LANGS.includes(c))return c}}return 'he'}})();
const RTL=RTL_LANGS.includes(LANG);
const I18N={{he:{J(HE)},en:{J(EN)}{TABLES}}};
const _t=i=>I18N[LANG][i];
const BK=RTL?'→':'←',FW=RTL?'←':'→';
document.documentElement.lang=LANG;document.documentElement.dir=RTL?'rtl':'ltr';document.title=_t({tid});
document.body.insertAdjacentHTML('afterbegin',document.getElementById('shellT').innerHTML.replace(/\\{{\\{{(\\d+)\\}}\\}}/g,(m,i)=>_t(+i)));
'''
body='<body>\n'+''.join(styles)+'\n<template id="shellT">'+''.join(shell)+'</template>\n'
res=s[:s.index('<body>')]+body+'<script>\n'+boot+js2+s[b:]
os.makedirs(os.path.join(ROOT,'dist'),exist_ok=True)
open(OUT,'w',encoding='utf-8').write(res)
print('ok',len(HE),'strings',len(res),'bytes')
if n_problems and '--strict' in sys.argv:sys.exit(f'i18n: {n_problems} dictionary problem(s), see above')

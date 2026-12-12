import re

HEB=re.compile(r'[\u0590-\u05FF]')
KW={'return','typeof','case','do','else','in','of','new','delete','void','throw','instanceof','yield','await'}
class Tok:
    def __init__(s,src):
        s.src=src;s.recs=[]
    def run(s,i=0,end=None):
        return s.parse(i,False)
    def parse(s,i,inbrace):
        src=s.src;n=len(src);prev='';prevword='';depth=0
        while i<n:
            c=src[i]
            if c in ' \t\r\n':i+=1;continue
            if src.startswith('//',i):
                j=src.find('\n',i);i=n if j<0 else j;continue
            if src.startswith('/*',i):
                j=src.find('*/',i+2);i=j+2;continue
            if c in '\'"':
                j=i+1
                while src[j]!=c:
                    if src[j]=='\\':j+=2
                    else:j+=1
                s.recs.append(('str',i,j+1,prev));i=j+1;prev='"';prevword='';continue
            if c=='`':
                i=s.tpl(i);prev='`';prevword='';continue
            if c=='/':
                regex = prev=='' or prev in '(,=:[!&|?{};+-*%<>~^' or prevword in KW
                if regex:
                    j=i+1;cls=False
                    while True:
                        ch=src[j]
                        if ch=='\\':j+=2;continue
                        if ch=='[':cls=True
                        elif ch==']':cls=False
                        elif ch=='/' and not cls:break
                        elif ch=='\n':raise Exception('regex nl at %d'%i)
                        j+=1
                    j+=1
                    while j<n and src[j].isalpha():j+=1
                    i=j;prev='/';prevword='';continue
                i+=1;prev='/';prevword='';continue
            if c=='{':depth+=1
            if c=='}':
                if inbrace and depth==0:return i+1
                depth-=1
            if c.isalnum() or c in '_$':
                j=i
                while j<n and (src[j].isalnum() or src[j] in '_$'):j+=1
                prevword=src[i:j];prev='a';i=j;continue
            prev=c;prevword='';i+=1
        return i
    def tpl(s,i):
        src=s.src;j=i+1;st=j
        while True:
            ch=src[j]
            if ch=='\\':j+=2;continue
            if ch=='`':
                s.recs.append(('tpl',st,j,None));return j+1
            if src.startswith('${',j):
                s.recs.append(('tpl',st,j,None))
                j=s.parse(j+2,True);st=j;continue
            j+=1

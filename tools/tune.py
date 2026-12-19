import re,sys
p='src/data/cards.js';s=open(p).read()
def stat(cid, cost=None, atk=None, hp=None):
    global s
    m=re.search(r"(U\('%s', '(?:[^'\\]|\\.)*', '\w+', '\w+', )(\d+), (\d+), (\d+)"%cid, s); assert m, cid
    c,a,h=m.group(2),m.group(3),m.group(4)
    s=s[:m.start()]+m.group(1)+f"{cost if cost is not None else c}, {atk if atk is not None else a}, {hp if hp is not None else h}"+s[m.end():]
def rcost(cid,cost):
    global s
    m=re.search(r"(R\('%s', '(?:[^'\\]|\\.)*', '\w+', '\w+', )(\d+)"%cid, s); assert m,cid
    s=s[:m.start()]+m.group(1)+str(cost)+s[m.end():]
def rep(a,b):
    global s
    assert a in s, a
    s=s.replace(a,b)
exec(open(sys.argv[1]).read())
open(p,'w').write(s)

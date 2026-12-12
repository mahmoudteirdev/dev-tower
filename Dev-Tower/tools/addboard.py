import sys,json
# usage: addboard.py file page x y w h title [interactive] [fill]
f,page,x,y,w,h,title=sys.argv[1:8]; extra=sys.argv[8:]
c=json.load(open('project/canvas.json'))
e={"x":int(x),"y":int(y),"w":int(w),"h":int(h),"title":title,"page":page}
if 'i' in extra: e["is_interactive"]=True
if 'fill' in extra: e["expand"]="fill"
c["boards"][f]=e
if f not in c["order"]: c["order"].append(f)
json.dump(c,open('project/canvas.json','w'),ensure_ascii=False)

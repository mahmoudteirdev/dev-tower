# Adds the workspace switcher under the brand in the builder and every built web screen.
import glob
OLD='<div class="ui-brand"><span class="ui-brand-mark"></span>Dev Tower</div>'
WS='<a class="ui-nav" href="Web-Team.dc.html" aria-label="Workspace: Personal. Switch workspace" style="height: 48px; border: 1px solid var(--line); margin-bottom: 8px; color: var(--ink)"><span aria-hidden="true" style="width: 24px; height: 24px; border-radius: 6px; background: var(--surface-raised); border: 1px solid var(--line-control); display: grid; place-items: center; font-size: 12px; font-weight: 600; flex: none">M</span><span style="flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.25"><span class="t-sm" style="font-weight: 500">Personal</span><span class="c-muted" style="font-size: 12px">Studio · 3 workspaces</span></span><svg class="dt-icon" viewBox="0 0 24 24" aria-hidden="true" style="width: 16px; height: 16px"><path d="m7 15 5 5 5-5"/><path d="m7 9 5-5 5 5"/></svg></a>'
n=0
for f in ['/home/claude/tools/build.py']+glob.glob('/home/claude/canvas/project/Web-*.dc.html'):
    t=open(f).read()
    if OLD in t and 'Switch workspace' not in t:
        t=t.replace(OLD,OLD+'\n'+WS,1); open(f,'w').write(t); n+=1
print(n)

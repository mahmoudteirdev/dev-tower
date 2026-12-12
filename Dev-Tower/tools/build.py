import sys, os, re
# usage: build.py <name> <title> <active> <locked 0|1> <crumb> <w> <h>
# reads parts/<name>.html (main content) and parts/<name>.js (Component body), writes project/Web-<name>.dc.html
name, title, active, locked, crumb, w, h = sys.argv[1:8]
locked = locked == '1'
P = '/home/claude/tools/parts/'
body = open(P + name + '.html').read()
js = open(P + name + '.js').read() if os.path.exists(P + name + '.js') else 'renderVals() { return {}; }'

I = {
 'Overview': '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
 'Graph': '<rect x="16" y="16" width="6" height="6" rx="1"/><rect x="2" y="16" width="6" height="6" rx="1"/><rect x="9" y="2" width="6" height="6" rx="1"/><path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3"/><path d="M12 12V8"/>',
 'Projects': '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
 'Backups': '<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
 'Costs': '<path d="M12 2v20"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
 'MCP': '<path d="M12 22v-5M9 8V2M15 8V2M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/>',
 'Security': '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
}
LOCK = '<svg class="dt-icon" viewBox="0 0 24 24" aria-hidden="true" style="margin-left: auto; width: 14px; height: 14px"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>'
targets = {'Overview': 'Web-CommandCenter.dc.html', 'Graph': 'Web-Graph.dc.html', 'Projects': 'Web-Projects.dc.html', 'Backups': 'Web-Backups.dc.html', 'Costs': 'Web-Costs.dc.html', 'MCP': 'Web-MCP.dc.html', 'Security': 'Web-MCP.dc.html', 'Storage': 'Web-Storage.dc.html', 'AI': 'Web-AI.dc.html'}
nav = []
for k, svg in I.items():
    icon = f'<svg class="dt-icon" viewBox="0 0 24 24" aria-hidden="true">{svg}</svg>'
    label = 'Settings' if k == 'Security' else k
    if locked:
        nav.append(f'<span class="ui-nav is-locked" aria-disabled="true">{icon}<span>{label}</span>{LOCK}</span>')
    else:
        cls = 'ui-nav is-active' if k == active else 'ui-nav'
        cur = ' aria-current="page"' if k == active else ''
        nav.append(f'<a class="{cls}" href="{targets[k]}"{cur}>{icon}<span>{label}</span></a>')
nav = '\n'.join(nav)

if locked:
    top_right = '<span class="dt-badge">AAL1 · Not enrolled</span>'
    search = ''
else:
    search = '<dc-import name="CmdK" hint-size="300px,36px"></dc-import>'
    _old = '<button type="button" class="ui-search" aria-label="Search, command K"><svg class="dt-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg><span style="flex: 1; text-align: left">Search projects, keys, hosts</span><span class="ui-kbd">⌘K</span></button>'
    top_right = '<span class="dt-badge dt-badge-ok"><svg class="dt-icon" viewBox="0 0 24 24" aria-hidden="true" style="width: 14px; height: 14px"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/></svg>AAL2</span>__COPILOT__<span aria-label="Account mahmoud" style="width: 28px; height: 28px; border-radius: 999px; background: var(--surface-raised); border: 1px solid var(--line-control); display: grid; place-items: center; font-size: 12px; font-weight: 600">MD</span>'

copilot_btn = '<button type="button" class="dt-btn dt-btn-sm" onClick="{{toggleCopilot}}"><svg class="dt-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2M20 14h2M15 13v2M9 13v2"/></svg>Copilot</button>' if '{{toggleCopilot}}' in js or 'toggleCopilot' in js else ''
top_right = top_right.replace('__COPILOT__', copilot_btn)

html = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
<link rel="stylesheet" href="../canvas/assets/dev-tower.css">
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&amp;family=Geist+Mono:wght@400;500&amp;display=swap">
<style>body{{margin:0}}</style>
</helmet>
<div class="ui-shell" style="min-height: {h}px; position: relative; overflow: hidden">
<a class="ui-skip" href="#main">Skip to content</a>
<nav class="ui-side" aria-label="Primary">
<div class="ui-brand"><span class="ui-brand-mark"></span>Dev Tower</div>
<a class="ui-nav" href="Web-Team.dc.html" aria-label="Workspace: Personal. Switch workspace" style="height: 48px; border: 1px solid var(--line); margin-bottom: 8px; color: var(--ink)"><span aria-hidden="true" style="width: 24px; height: 24px; border-radius: 6px; background: var(--surface-raised); border: 1px solid var(--line-control); display: grid; place-items: center; font-size: 12px; font-weight: 600; flex: none">M</span><span style="flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.25"><span class="t-sm" style="font-weight: 500">Personal</span><span class="c-muted" style="font-size: 12px">Studio · 3 workspaces</span></span><svg class="dt-icon" viewBox="0 0 24 24" aria-hidden="true" style="width: 16px; height: 16px"><path d="m7 15 5 5 5-5"/><path d="m7 9 5-5 5 5"/></svg></a>
{nav}
</nav>
<div class="ui-main" id="main">
<div class="ui-top">
<span class="t-sm c-muted">{crumb}</span>
{search}
<span style="flex: 1"></span>
{top_right}
</div>
{body}
</div>
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
{js}
}}
</script>
</body>
</html>
'''
open(f'/home/claude/canvas/project/Web-{name}.dc.html', 'w').write(html)
print('wrote', len(html))

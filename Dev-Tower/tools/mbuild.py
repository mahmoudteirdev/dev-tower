import sys, os
# nophone
# usage: mbuild.py <name> <title> <activeTab or none>
name, title, active = sys.argv[1:4]
P = '/home/claude/tools/parts/'
body = open(P + 'M-' + name + '.html').read()
js = open(P + 'M-' + name + '.js').read() if os.path.exists(P + 'M-' + name + '.js') else 'renderVals() { return {}; }'
icons = {
 'Pulse': ('M22 12h-4l-3 9L9 3l-3 9H2', 'Mobile-Pulse.dc.html'),
 'Projects': ('M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z', 'Mobile-Projects.dc.html'),
 'Vault': ('M7 11V7a5 5 0 0 1 10 0v4M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z', 'Mobile-Vault.dc.html'),
 'AI': ('M12 8V4H8M6 8h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2ZM2 14h2M20 14h2M15 13v2M9 13v2', 'Mobile-Assistant.dc.html'),
}
tabbar = ''
if active != 'none':
    items = []
    for k, (d, href) in icons.items():
        on = ' is-active' if k == active else ''
        cur = ' aria-current="page"' if k == active else ''
        items.append(f'<a class="tab{on}" href="{href}"{cur}><svg class="dt-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="{d}"/></svg>{k}</a>')
    tabbar = '<nav class="tabbar" aria-label="Tabs">' + ''.join(items) + '</nav>'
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
<div class="phone"{' style="background: #0a0b0d"' if name=='Lock' else ''}>
{body}
{tabbar}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":390,"height":844}}}}'>
class Component extends DCLogic {{
{js}
}}
</script>
</body>
</html>
'''
open(f'/home/claude/canvas/project/Mobile-{name}.dc.html', 'w').write(html)
print('wrote', len(html))

import sys
name, title, h = sys.argv[1:4]
P='/home/claude/tools/auth/'
body=open(P+name+'.html').read(); js=open(P+name+'.js').read()
html=f'''<!doctype html>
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
<div style="min-height: {h}px; background: var(--bg); color: var(--ink); display: flex; flex-direction: column; font-family: var(--font-sans)">
<header class="ui-row" style="padding: 20px 24px"><span class="ui-row" style="font-weight: 600; font-size: 15px"><span class="ui-brand-mark"></span>Dev Tower</span><a href="Site-Docs.dc.html" class="t-sm" style="margin-left: auto">Help</a></header>
<main id="main" class="ui-main" style="flex: 1; display: flex; flex-direction: row; align-items: flex-start; justify-content: center; padding: 6vh 16px 48px">
<div class="dt-panel ui-content" style="width: 440px; max-width: 100%; padding: 32px; gap: 16px; box-sizing: border-box">
{body}
</div>
</main>
<footer class="ui-row t-sm c-muted" style="padding: 16px 24px; gap: 16px; justify-content: center"><span>Passkey + 2FA required on every account</span><a href="Site-Privacy.dc.html">Privacy</a><a href="Site-Status.dc.html">Status</a></footer>
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":1440,"height":{h}}}}}'>
class Component extends DCLogic {{
{js}
}}
</script>
</body>
</html>
'''
open(f'/home/claude/canvas/project/Auth-{name}.dc.html','w').write(html); print('wrote',name,len(html))

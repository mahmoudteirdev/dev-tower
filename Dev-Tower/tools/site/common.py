CSS='../canvas/assets/dev-tower.css'
def mark(size, ink='var(--ink)', beacon='var(--beacon)'):
    return f'<svg aria-hidden="true" width="{size}" height="{size}" viewBox="0 0 64 64" style="display: block; flex: none"><rect x="26" y="4" width="12" height="12" rx="3" fill="{beacon}"/><path d="M19 10h-6M45 10h6" stroke="{beacon}" stroke-width="3" stroke-linecap="round"/><rect x="22" y="22" width="20" height="9" rx="2.5" fill="{ink}"/><rect x="16" y="35" width="32" height="9" rx="2.5" fill="{ink}"/><rect x="10" y="48" width="44" height="11" rx="2.5" fill="{ink}"/></svg>'
SITE_CSS = '''
body{margin:0}
.s-wrap{max-width:1200px;margin:0 auto;padding:0 24px;box-sizing:border-box;width:100%}
.s-nav{display:flex;align-items:center;gap:24px;height:64px;flex-wrap:wrap}
.s-nav a{color:var(--ink-muted);text-decoration:none;font-size:14px}
.s-nav a:hover{color:var(--ink)}
.s-h1{font-size:clamp(36px,5vw,64px);line-height:1.05;font-weight:600;letter-spacing:-0.03em;margin:0;text-wrap:balance}
.s-h2{font-size:clamp(26px,3vw,36px);line-height:1.15;font-weight:600;letter-spacing:-0.02em;margin:0;text-wrap:balance}
.s-lead{font-size:18px;line-height:28px;color:var(--ink-muted);margin:0;max-width:640px;text-wrap:pretty}
.s-sec{padding:72px 0;border-top:1px solid var(--line)}
.s-grid3{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:20px}
.s-card{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:24px;display:flex;flex-direction:column;gap:10px}
.s-eyebrow{font-family:var(--font-mono);font-size:12px;letter-spacing:.06em;color:var(--beacon-ink);text-transform:uppercase}
'''
def head(title):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
<link rel="stylesheet" href="{CSS}">
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&amp;family=Geist+Mono:wght@400;500&amp;display=swap">
<style>{SITE_CSS}</style>
</helmet>
'''
def nav(active=''):
    links=[('Product','Site-Landing.dc.html'),('Security','Site-Security.dc.html'),('Pricing','Site-Pricing.dc.html'),('Docs','Site-Docs.dc.html')]
    l=''.join(f'<a href="{h}"{" aria-current=\"page\" style=\"color: var(--ink)\"" if t==active else ""}>{t}</a>' for t,h in links)
    return f'''<header style="border-bottom: 1px solid var(--line)"><div class="s-wrap s-nav">
  <a class="ui-row" href="Site-Landing.dc.html" style="gap: 10px; color: var(--ink); text-decoration: none; font-weight: 600; font-size: 16px">{mark(26)}Dev Tower</a>
  <nav aria-label="Site" class="ui-row" style="gap: 24px">{l}</nav>
  <span style="flex: 1"></span>
  <a href="Auth-SignIn.dc.html">Sign in</a>
  <a class="dt-btn dt-btn-primary" href="Auth-SignIn.dc.html" style="color: var(--on-beacon)">Start free</a>
</div></header>'''
FOOT='''<footer style="border-top: 1px solid var(--line); padding: 40px 0"><div class="s-wrap ui-row ui-wrap" style="gap: 24px">
  <span class="ui-row" style="gap: 8px; font-weight: 600">MARK Dev Tower</span>
  <span class="t-sm c-muted">The control tower for your side projects.</span>
  <span style="flex: 1"></span>
  <a class="t-sm" href="Site-Security.dc.html">Security</a><a class="t-sm" href="Site-Pricing.dc.html">Pricing</a><a class="t-sm" href="Site-Status.dc.html">Status</a><a class="t-sm" href="Site-Privacy.dc.html">Privacy</a>
</div></footer>'''
def tail(h, js='renderVals() { return {}; }'):
    return f'''</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":1440,"height":{h}}}}}'>
class Component extends DCLogic {{
{js}
}}
</script>
</body>
</html>
'''
def foot(): return FOOT.replace('MARK', mark(20))

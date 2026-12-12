STATES = ['Default', 'Hover', 'Focus', 'Disabled', 'Error', 'Empty', 'Loading']
FOCUS = 'outline: 2px solid var(--focus-ring); outline-offset: 2px;'
HOVER_BG = 'background: var(--surface-raised);'
LOCK = '<svg class="dt-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>'
ALERT = '<svg class="dt-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16h.01"/><path d="M12 8v4"/><path d="M15.312 2a2 2 0 0 1 1.414.586l4.688 4.688A2 2 0 0 1 22 8.688v6.624a2 2 0 0 1-.586 1.414l-4.688 4.688a2 2 0 0 1-1.414.586H8.688a2 2 0 0 1-1.414-.586l-4.688-4.688A2 2 0 0 1 2 15.312V8.688a2 2 0 0 1 .586-1.414l4.688-4.688A2 2 0 0 1 8.688 2z"/></svg>'
COPY = '<svg class="dt-icon" viewBox="0 0 24 24" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>'
NAVI = '<svg class="dt-icon" viewBox="0 0 24 24" aria-hidden="true" style="width: 20px; height: 20px"><rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/></svg>'
PULSE = '<svg class="dt-icon" viewBox="0 0 24 24" aria-hidden="true" style="width: 22px; height: 22px"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>'
NA = '<span class="t-codesm c-subtle">n/a</span>'
def skel(w='100%', h='12px'): return f'<div class="ui-skel" style="width: {w}; height: {h}"></div>'
def note(t, c='c-muted'): return f'<span class="t-codesm {c}">{t}</span>'

def field(inner_style='', val='', ph='acme-prod', extra='', dis=''):
    return f'<div class="dt-field" style="width: 100%"><label>Project name</label><input class="dt-input" style="width: 100%; {inner_style}" placeholder="{ph}" value="{val}" aria-label="Project name"{dis}>{extra}</div>'

rows = []
# Buttons
rows.append(('Button · primary', 'One per view. Verb first.', [
  '<button type="button" class="dt-btn dt-btn-primary">Run backup</button>',
  '<button type="button" class="dt-btn dt-btn-primary" style="filter: brightness(1.06)">Run backup</button>' + note('+6% brightness'),
  f'<button type="button" class="dt-btn dt-btn-primary" style="{FOCUS}">Run backup</button>',
  '<button type="button" class="dt-btn dt-btn-primary" disabled>Run backup</button>',
  '<button type="button" class="dt-btn dt-btn-primary">Retry backup</button>' + note('Label names the retry', 'c-danger'),
  NA,
  '<button type="button" class="dt-btn dt-btn-primary" disabled aria-busy="true"><span class="ui-skel" style="width: 12px; height: 12px; border-radius: 999px; background: var(--line-control)"></span>Running…</button>',
]))
rows.append(('Button · secondary', 'Everything else.', [
  '<button type="button" class="dt-btn">Re-scan</button>',
  f'<button type="button" class="dt-btn" style="{HOVER_BG}">Re-scan</button>',
  f'<button type="button" class="dt-btn" style="{FOCUS}">Re-scan</button>',
  '<button type="button" class="dt-btn" disabled>Re-scan</button>',
  '<button type="button" class="dt-btn" style="border-color: var(--danger); color: var(--danger)">Scan failed</button>',
  NA,
  '<button type="button" class="dt-btn" disabled aria-busy="true">Scanning…</button>',
]))
rows.append(('Button · gated / danger', 'Vault = needs step-up. Danger = destroys.', [
  f'<div class="ui-col" style="gap: 6px; align-items: flex-start"><button type="button" class="dt-btn dt-btn-sm dt-btn-vault">{LOCK}Reveal</button><button type="button" class="dt-btn dt-btn-sm dt-btn-danger">Restore</button></div>',
  f'<div class="ui-col" style="gap: 6px; align-items: flex-start"><button type="button" class="dt-btn dt-btn-sm dt-btn-vault" style="filter: brightness(1.15)">{LOCK}Reveal</button><button type="button" class="dt-btn dt-btn-sm dt-btn-danger" style="filter: brightness(1.06)">Restore</button></div>',
  f'<div class="ui-col" style="gap: 6px; align-items: flex-start"><button type="button" class="dt-btn dt-btn-sm dt-btn-vault" style="{FOCUS}">{LOCK}Reveal</button></div>',
  f'<div class="ui-col" style="gap: 6px; align-items: flex-start"><button type="button" class="dt-btn dt-btn-sm" disabled>{LOCK}Locked 60 s</button><button type="button" class="dt-btn dt-btn-sm" disabled>Restore</button></div>' + note('Until name is typed'),
  note('Step-up failed → dialog shows error', 'c-danger'),
  NA,
  '<button type="button" class="dt-btn dt-btn-sm dt-btn-vault" disabled aria-busy="true">Verifying…</button>',
]))
# Inputs
rows.append(('Text input', 'Label above, help or error below.', [
  field(),
  field('border-color: var(--ink-muted)'),
  field(FOCUS + ' border-color: var(--line-control)', val='acme-'),
  field(dis=' disabled', ph='Locked', inner_style='color: var(--ink-subtle); background: var(--surface-raised); cursor: not-allowed'),
  field('border-color: var(--danger)', val='acme_prod', extra='<span class="t-sm c-danger">Type acme-prod exactly.</span>'),
  field(extra='<span class="t-sm c-muted">Required to confirm.</span>'),
  '<div class="ui-col" style="width: 100%; gap: 6px">' + skel('40%', '10px') + skel('100%', '36px') + '</div>',
]))
rows.append(('Secret field', 'Masked always. Reveal = step-up.', [
  '<div class="dt-secret-value" style="width: 100%">••••••••••</div>',
  f'<div class="dt-secret-value" style="width: 100%; background: var(--surface-raised)">••••••••••</div>' + note('Copy appears'),
  f'<div class="dt-secret-value is-revealed" style="width: 100%; {FOCUS}">sk_live_51…c7L1<span class="dt-secret-timer">28 s</span></div>' + note('After step-up', 'c-vault'),
  f'<div class="dt-secret-value" style="width: 100%">{LOCK}Step-up</div>',
  '<div class="dt-secret-value" style="width: 100%; color: var(--danger)">Decrypt failed</div>',
  '<div class="dt-secret-value" style="width: 100%">— not set</div>' + note('Missing in production', 'c-danger'),
  skel('100%', '28px'),
]))
rows.append(('TOTP code', '6 cells, tabular, paste-friendly.', [
  '<div class="dt-otp" style="gap: 4px"><input aria-label="d1" style="width: 20px; height: 32px; font-size: 14px"><input aria-label="d2" style="width: 20px; height: 32px"><input aria-label="d3" style="width: 20px; height: 32px"><input aria-label="d4" style="width: 20px; height: 32px"></div>' + note('×6 at full size'),
  '<div class="dt-otp" style="gap: 4px"><input aria-label="d1" style="width: 20px; height: 32px; border-color: var(--ink-muted)"><input aria-label="d2" style="width: 20px; height: 32px; border-color: var(--ink-muted)"><input aria-label="d3" style="width: 20px; height: 32px; border-color: var(--ink-muted)"><input aria-label="d4" style="width: 20px; height: 32px; border-color: var(--ink-muted)"></div>',
  f'<div class="dt-otp" style="gap: 4px"><input aria-label="d1" value="4" style="width: 20px; height: 32px; font-size: 14px"><input aria-label="d2" style="width: 20px; height: 32px; {FOCUS}"><input aria-label="d3" style="width: 20px; height: 32px"><input aria-label="d4" style="width: 20px; height: 32px"></div>',
  '<div class="dt-otp" style="gap: 4px; opacity: .6"><input disabled aria-label="d1" style="width: 20px; height: 32px"><input disabled aria-label="d2" style="width: 20px; height: 32px"><input disabled aria-label="d3" style="width: 20px; height: 32px"><input disabled aria-label="d4" style="width: 20px; height: 32px"></div>' + note('Locked 60 s'),
  '<div class="dt-otp" style="gap: 4px"><input aria-label="d1" value="4" style="width: 20px; height: 32px; font-size: 14px; border-color: var(--danger)"><input aria-label="d2" value="8" style="width: 20px; height: 32px; font-size: 14px; border-color: var(--danger)"><input aria-label="d3" value="2" style="width: 20px; height: 32px; font-size: 14px; border-color: var(--danger)"><input aria-label="d4" value="9" style="width: 20px; height: 32px; font-size: 14px; border-color: var(--danger)"></div>' + note('Didn’t match · 2 left', 'c-danger'),
  note('= Default (all blank)'),
  note('Verifying…', 'c-vault'),
]))
# Cards
rows.append(('Card · KPI', 'Number + word. Clickable cards raise on hover.', [
  '<div class="ui-kpi" style="width: 100%; box-sizing: border-box; padding: 12px"><span class="t-label c-muted">Backups</span><span class="t-metric" style="font-size: 22px">13 / 14</span></div>',
  f'<div class="ui-kpi" style="width: 100%; box-sizing: border-box; padding: 12px; {HOVER_BG} border-color: var(--line-control)"><span class="t-label c-muted">Backups</span><span class="t-metric" style="font-size: 22px">13 / 14</span></div>',
  f'<div class="ui-kpi" style="width: 100%; box-sizing: border-box; padding: 12px; {FOCUS}"><span class="t-label c-muted">Backups</span><span class="t-metric" style="font-size: 22px">13 / 14</span></div>',
  '<div class="ui-kpi" style="width: 100%; box-sizing: border-box; padding: 12px"><span class="t-label c-subtle">Backups</span><span class="t-metric c-subtle" style="font-size: 22px">— </span><span class="t-sm c-subtle">Storage not connected</span></div>',
  f'<div class="ui-kpi" style="width: 100%; box-sizing: border-box; padding: 12px; border-color: var(--danger)"><span class="t-label c-danger">Backups</span><span class="t-sm">Couldn’t load</span><button type="button" class="dt-btn dt-btn-sm">Retry</button></div>',
  '<div class="ui-kpi" style="width: 100%; box-sizing: border-box; padding: 12px"><span class="t-label c-muted">Backups</span><span class="t-sm">None yet</span><button type="button" class="dt-btn dt-btn-sm">Run first backup</button></div>',
  '<div class="ui-kpi" style="width: 100%; box-sizing: border-box; padding: 12px">' + skel('50%', '10px') + skel('70%', '24px') + '</div>',
]))
rows.append(('Card · list row', 'Project row in panels and tables.', [
  '<div class="ui-row" style="width: 100%; padding: 8px 10px; border-bottom: 1px solid var(--line)"><code class="t-code">shop-api</code><span class="dt-badge dt-badge-ok" style="margin-left: auto">OK</span></div>',
  f'<div class="ui-row" style="width: 100%; padding: 8px 10px; {HOVER_BG}"><code class="t-code">shop-api</code><span class="dt-badge dt-badge-ok" style="margin-left: auto">OK</span></div>',
  f'<div class="ui-row" style="width: 100%; padding: 8px 10px; {FOCUS}"><code class="t-code">shop-api</code><span class="dt-badge dt-badge-ok" style="margin-left: auto">OK</span></div>',
  '<div class="ui-row" style="width: 100%; padding: 8px 10px"><code class="t-code c-subtle">shop-api</code><span class="dt-badge" style="margin-left: auto">PAUSED</span></div>',
  '<div class="ui-row" style="width: 100%; padding: 8px 10px; box-shadow: inset 2px 0 0 var(--danger)"><code class="t-code">shop-api</code><span class="dt-badge dt-badge-danger" style="margin-left: auto">LEAK</span></div>',
  '<div class="ui-col" style="width: 100%; align-items: center; text-align: center; gap: 4px"><span class="t-sm">No projects</span><code class="dt-code">dt scan</code></div>',
  '<div class="ui-row" style="width: 100%; padding: 8px 10px">' + skel('60%') + '</div>',
]))
# Navigation
def nav(style='', cls='ui-nav', label='Backups', extra=''):
    return f'<a class="{cls}" href="#nav" style="width: 100%; box-sizing: border-box; {style}">{NAVI}<span>{label}</span>{extra}</a>'
rows.append(('Nav item · sidebar', '20 px icon, beacon marker when active.', [
  nav(),
  nav(HOVER_BG + ' color: var(--ink)'),
  nav(FOCUS),
  f'<span class="ui-nav is-locked" style="width: 100%; box-sizing: border-box">{NAVI}<span>Backups</span><span style="margin-left: auto">{LOCK}</span></span>',
  nav(extra='<span class="dt-badge dt-badge-danger dt-badge-plain" style="margin-left: auto; height: 18px; padding: 0 6px">1</span>'),
  nav(cls='ui-nav is-active', extra='') + note('Active (selected)'),
  '<div class="ui-row" style="width: 100%; padding: 0 12px; height: 36px">' + skel('20px', '20px') + skel('60%') + '</div>',
]))
def tab(style='', label='Env', cls='ui-tab', dis=''):
    return f'<button type="button" class="{cls}" style="{style}"{dis}>{label}</button>'
rows.append(('Tabs', 'Underline in beacon on the active tab.', [
  '<div class="ui-tabs" style="width: 100%">' + tab(cls='ui-tab is-active', label='Info') + tab() + '</div>',
  '<div class="ui-tabs" style="width: 100%">' + tab(cls='ui-tab is-active', label='Info') + tab('color: var(--ink)') + '</div>',
  '<div class="ui-tabs" style="width: 100%">' + tab(cls='ui-tab is-active', label='Info') + tab(FOCUS) + '</div>',
  '<div class="ui-tabs" style="width: 100%">' + tab(cls='ui-tab is-active', label='Info') + tab('color: var(--ink-subtle); cursor: not-allowed', dis=' disabled') + '</div>',
  '<div class="ui-tabs" style="width: 100%">' + tab(cls='ui-tab is-active', label='Info') + tab(label='Env <span class="ui-dot c-danger" style="width: 6px; height: 6px; vertical-align: 2px"></span>') + '</div>',
  NA,
  '<div class="ui-tabs" style="width: 100%; padding-bottom: 8px; gap: 12px">' + skel('60px') + skel('60px') + '</div>',
]))
def mtab(style='', cls='tab', extra=''):
    return f'<a class="{cls}" href="#tab" style="width: 72px; {style}">{PULSE}Pulse{extra}</a>'
rows.append(('Mobile tab', '≥ 48 px tall; label always shown.', [
  mtab(),
  mtab('background: var(--surface-raised); border-radius: 10px') + note('Pressed'),
  mtab(FOCUS + ' border-radius: 10px'),
  mtab('color: var(--ink-subtle)') + note('Before AAL2'),
  mtab(extra='<span class="dt-badge dt-badge-danger dt-badge-plain" style="height: 16px; padding: 0 5px; font-size: 11px; position: absolute; margin-left: 22px; margin-top: -30px">2</span>', style='position: relative'),
  NA,
  '<div class="ui-col" style="align-items: center; gap: 4px">' + skel('22px', '22px') + skel('36px', '8px') + '</div>',
]))

head = ''.join(f'<div class="t-label c-muted" style="padding: 10px 12px">{s.upper()}</div>' for s in STATES)
body = []
for name, desc, cells in rows:
    body.append(f'<div style="padding: 14px 12px; border-top: 1px solid var(--line); display: flex; flex-direction: column; gap: 2px"><span class="t-sub">{name}</span><span class="t-sm c-muted">{desc}</span></div>')
    for c in cells:
        body.append(f'<div style="padding: 14px 12px; border-top: 1px solid var(--line); border-left: 1px solid var(--line); display: flex; flex-direction: column; gap: 6px; align-items: flex-start; justify-content: center; min-width: 0">{c}</div>')
matrix = '\n'.join(body)

html = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Step 7 · Component library</title>
<script src="./support.js"></script>
<link rel="stylesheet" href="../canvas/assets/dev-tower.css">
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&amp;family=Geist+Mono:wght@400;500&amp;display=swap">
<style>body{{margin:0}}</style>
</helmet>
<div class="doc" style="width: 1440px; min-height: 1760px">
  <header class="ui-col" style="gap: 12px">
    <div class="doc-kicker"><span class="t-codesm c-muted">Step 07</span><span class="dt-badge dt-badge-plain dt-badge-vault">UI</span></div>
    <h1 class="t-display">Component library</h1>
    <p class="t-body c-muted" style="max-width: 900px">Buttons, inputs, cards and navigation in every state: default, hover, focus, disabled, error, empty and loading. Hover and focus are drawn as they render; “n/a” means the state doesn’t exist for that component. Built from the Dev Tower <code class="dt-code">dt-</code> classes, so screens and library can’t drift apart.</p>
  </header>

  <section class="dt-panel" style="overflow: visible">
    <div style="display: grid; grid-template-columns: 190px repeat(7, minmax(0, 1fr))">
      <div class="t-label c-muted" style="padding: 10px 12px">COMPONENT</div>
      {head}
      {matrix}
    </div>
  </section>

  <section style="display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 24px">
    <div class="ui-card ui-col" style="gap: 8px"><span class="t-sub">Focus</span><span class="t-sm c-muted">2 px <code class="dt-code">focus-ring</code> outline, 2 px offset, on every interactive element in both themes. Never removed, only restyled.</span></div>
    <div class="ui-card ui-col" style="gap: 8px"><span class="t-sub">Disabled</span><span class="t-sm c-muted">Text drops to <code class="dt-code">ink-subtle</code>, border stays. Say why nearby (“Locked 60 s”, “Type the name first”).</span></div>
    <div class="ui-card ui-col" style="gap: 8px"><span class="t-sub">Error and empty</span><span class="t-sm c-muted">State the fact, then the fix, and offer the fix as a button. Empty states name the next action.</span></div>
    <div class="ui-card ui-col" style="gap: 8px"><span class="t-sub">Loading</span><span class="t-sm c-muted">Skeletons in <code class="dt-code">surface-raised</code> at the content’s shape; busy buttons keep their width. Never spin over a secret.</span></div>
  </section>

  <footer class="ui-row ui-wrap" style="justify-content: space-between; gap: 16px; padding: 16px 24px; background: var(--surface); border: 1px solid var(--line); border-radius: 6px">
    <div class="ui-row ui-wrap" style="gap: 24px"><span class="t-label c-muted">OUTPUT</span><span class="ui-row">Component library · 11 components × 7 states <span class="dt-badge dt-badge-ok">DONE</span></span></div>
    <a class="dt-btn" href="Kit-Web.dc.html">Try them live in the UI kit</a>
  </footer>
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":1440,"height":1760}}}}'>
class Component extends DCLogic {{
  renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''
open('/home/claude/canvas/project/Step7-Components.dc.html', 'w').write(html)
print(len(html))

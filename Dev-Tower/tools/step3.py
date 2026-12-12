CSS='../canvas/assets/dev-tower.css'
PITCH_X, PITCH_Y, X0, Y0 = 228, 152, 16, 24
W = 168
SIZES = {'start': 56, 'end': 56, 'step': 72, 'fail': 72, 'gap': 72, 'fix': 72, 'dec': 104}
mk = [0]
def center(c, r): return X0 + W/2 + c*PITCH_X, Y0 + 52 + r*PITCH_Y
def box(n):
    cx, cy = center(n['c'], n['r']); h = SIZES[n['k']]
    return dict(l=cx-W/2, t=cy-h/2, w=W, h=h, cx=cx, cy=cy)
def side_pt(n, s):
    b = box(n)
    return {'left': (b['l'], b['cy']), 'right': (b['l']+b['w'], b['cy']), 'top': (b['cx'], b['t']), 'bottom': (b['cx'], b['t']+b['h'])}[s]
STROKE = 'var(--ink-muted)'
def seg(x1, y1, x2, y2, head, label):
    # (x1,y1) tail, (x2,y2) tip
    mk[0] += 1; m = mk[0]
    hpx = 4 if head else 0
    if y1 == y2:
        n = abs(x2-x1); left = min(x1, x2); top = y1-4
        d = f'M 0 4 L {n-hpx} 4' if x2 > x1 else f'M {n} 4 L {hpx} 4'
        wh = (n, 8)
    else:
        n = abs(y2-y1); left = x1-4; top = min(y1, y2)
        d = f'M 4 0 L 4 {n-hpx}' if y2 > y1 else f'M 4 {n} L 4 {hpx}'
        wh = (8, n)
    acc = f'role="img" aria-label="{label}"' if head else 'aria-hidden="true"'
    defs = f'<defs><marker id="dc-arrow-head-filled-s3-{m}" orient="auto" markerWidth="5" markerHeight="5" refX="2" refY="2" overflow="visible"><path d="M0 0 L4 2 L0 4 Z" fill="#a3abb6" stroke="none" style="stroke: none; fill: #a3abb6; fill: context-stroke"/></marker></defs>' if head else ''
    me = f' marker-end="url(#dc-arrow-head-filled-s3-{m})"' if head else ''
    return (f'<svg {acc} width="{wh[0]:g}" height="{wh[1]:g}" viewBox="0 0 {wh[0]:g} {wh[1]:g}" preserveAspectRatio="none" style="position: absolute; left: {left:g}px; top: {top:g}px; width: {wh[0]:g}px; height: {wh[1]:g}px; overflow: visible; fill: none; stroke: {STROKE}; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round">{defs}<path d="{d}"{me}></path></svg>')
def shorten(x1, y1, x2, y2):
    if y1 == y2: return (x2-1 if x2 > x1 else x2+1), y2
    return x2, (y2-1 if y2 > y1 else y2+1)
def edge(nodes, a, sa, b, sb, lab, names):
    A, B = nodes[a], nodes[b]
    x1, y1 = side_pt(A, sa); x2, y2 = side_pt(B, sb)
    aria = f'From {names[a]} to {names[b]}' + (f', if {lab}' if lab else '')
    out = []; labels = []
    if x1 == x2 or y1 == y2:
        tx, ty = shorten(x1, y1, x2, y2); out.append(seg(x1, y1, tx, ty, True, aria))
    else:
        ex, ey = (x2, y1) if sa in ('left', 'right') else (x1, y2)
        out.append(seg(x1, y1, ex, ey, False, ''))
        tx, ty = shorten(ex, ey, x2, y2); out.append(seg(ex, ey, tx, ty, True, aria))
    if lab:
        w = max(24, 8*len(lab)+8)
        if sa == 'right': labels.append((x1+10, y1-26, w, lab))
        elif sa == 'left': labels.append((x1-10-w, y1-26, w, lab))
        elif sa == 'bottom': labels.append((x1+12, y1+8, w, lab))
        else: labels.append((x1+12, y1-24, w, lab))
    return out, labels
STYLE = {
 'start': 'background: var(--surface-raised); border: 1px solid var(--line-control); border-radius: 999px; font-weight: 600',
 'end': 'background: var(--ok-soft); color: var(--ink); border: 1px solid var(--ok); border-radius: 999px; font-weight: 600',
 'step': 'background: var(--surface); border: 1px solid var(--line-control); border-radius: 6px',
 'fail': 'background: var(--danger-soft); border: 1px solid var(--danger); border-radius: 6px',
 'gap': 'background: var(--warn-soft); border: 1px dashed var(--warn); border-radius: 6px',
 'fix': 'background: var(--ok-soft); border: 1px dashed var(--ok); border-radius: 6px',
 'dec': 'background: var(--vault-soft); clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%); padding: 0 30px; font-weight: 600',
}
def flow(nodes, edges, rows, cols=6):
    names = {k: v['t'].replace('<br>', ' ').replace('“', '').replace('”', '') for k, v in nodes.items()}
    H = Y0 + 52 + (rows-1)*PITCH_Y + 52 + 24
    Wd = X0*2 + (cols-1)*PITCH_X + W
    arrows = []; labs = []
    for e in edges:
        a, l = edge(nodes, *e, names); arrows += a; labs += l
    cards = []
    for k, n in nodes.items():
        b = box(n)
        cards.append(f'<div style="position: absolute; left: {b["l"]:g}px; top: {b["t"]:g}px; width: {b["w"]}px; height: {b["h"]}px; box-sizing: border-box; padding: 8px 12px; display: flex; align-items: center; justify-content: center; text-align: center; font-size: 13px; line-height: 18px; color: var(--ink); {STYLE[n["k"]]}"><span>{n["t"]}</span></div>')
    lt = [f'<div style="position: absolute; left: {x:g}px; top: {y:g}px; width: {w}px; text-align: center; font-size: 12px; line-height: 16px; font-weight: 600; color: var(--ink-muted)">{t}</div>' for x, y, w, t in labs]
    return f'<div style="position: relative; width: {Wd}px; height: {H}px; background: var(--bg); background-image: radial-gradient(var(--line) 1px, transparent 1px); background-size: 16px 16px; border: 1px solid var(--line); border-radius: 6px">' + ''.join(arrows) + ''.join(cards) + ''.join(lt) + '</div>', H

N = lambda k, c, r, t: dict(k=k, c=c, r=r, t=t)
F = []
# Flow 1: reaching the app
n1 = {'s': N('start',0,0,'Open Dev Tower'), 'in': N('dec',1,0,'Signed in?'), 'aal': N('dec',1,1,'AAL2?'), 'cc': N('end',1,2,'Command Center'),
      'gate': N('step',0,1,'Security gate<br>Passkey + 2FA + codes'), 'both': N('dec',0,2,'Both factors?'), 'lock': N('fail',0,3,'Locked to<br>/onboarding/security'),
      'pk': N('step',2,0,'Sign in with Passkey'), 'pkok': N('dec',3,0,'Passkey OK?'), 'totp': N('step',3,1,'Enter 2FA code'),
      'rc': N('step',4,0,'Enter a recovery code'), 'rcok': N('dec',4,1,'Code valid?'), 'reen': N('step',4,2,'Re-enroll Passkey<br>other sessions end'),
      'none': N('fix',5,1,'No codes left:<br>72-hour recovery')}
e1 = [('s','right','in','left',''),('in','bottom','aal','top','yes'),('aal','bottom','cc','top','yes'),('aal','left','gate','right','no'),
      ('gate','bottom','both','top',''),('both','right','cc','left','yes'),('both','bottom','lock','top','no'),
      ('in','right','pk','left','no'),('pk','right','pkok','left',''),('pkok','bottom','totp','top','yes'),('totp','left','aal','right',''),
      ('pkok','right','rc','left','no'),('rc','bottom','rcok','top',''),('rcok','bottom','reen','top','yes'),('reen','left','cc','right',''),('rcok','right','none','left','no')]
F.append(('A','Reach the app','Sign in, the mandatory gate and account recovery.', flow(n1, e1, 4)))
# Flow 2: step-up
n2 = {'s': N('start',0,0,'Reveal, restore<br>or mint token'), 'prod': N('dec',1,0,'Restore to<br>production?'), 'type': N('step',1,1,'Type the<br>project name'),
      'dlg': N('step',2,1,'Step-up dialog<br>Passkey or code'), 'ok': N('dec',3,1,'Verified?'), 'run': N('step',4,1,'Action runs once'), 'end': N('end',5,1,'Audited · values<br>re-mask in 30 s'),
      'three': N('dec',3,2,'3rd failure?'), 'err': N('step',2,2,'Show error,<br>tries left'), 'lock': N('fail',4,2,'Lock 60 s<br>+ security alert'),
      'lost': N('fix',3,0,'Can’t verify?<br>Use a recovery code')}
e2 = [('s','right','prod','left',''),('prod','bottom','type','top','yes'),('prod','right','dlg','top','no'),('type','right','dlg','left',''),
      ('dlg','right','ok','left',''),('ok','right','run','left','yes'),('run','right','end','left',''),('ok','bottom','three','top','no'),
      ('three','left','err','right','no'),('err','top','dlg','bottom',''),('three','right','lock','left','yes'),('ok','top','lost','bottom','stuck')]
F.append(('B','Step-up before a risky action','Reveal a value, restore a database or create an MCP token.', flow(n2, e2, 3)))
# Flow 3: backup
n3 = {'s': N('start',0,0,'Nightly schedule<br>or Run now'), 'dump': N('step',1,0,'Dump, gzip,<br>AES-256-GCM'), 'dok': N('dec',2,0,'Dump OK?'),
      'dfail': N('fix',2,1,'Run detail:<br>causes + retry'), 'up': N('step',3,0,'Upload to<br>S3 + Drive'), 'hash': N('dec',4,0,'Hashes match?'),
      'ver': N('end',5,0,'Verified'), 'one': N('dec',4,1,'One target OK?'), 'part': N('step',5,1,'Partial: alert,<br>retry failed target'),
      'both': N('fix',4,2,'Both failed: keep<br>encrypted copy 24 h')}
e3 = [('s','right','dump','left',''),('dump','right','dok','left',''),('dok','bottom','dfail','top','no'),('dok','right','up','left','yes'),
      ('up','right','hash','left',''),('hash','right','ver','left','yes'),('hash','bottom','one','top','no'),('one','right','part','left','yes'),('one','bottom','both','top','no')]
F.append(('C','Encrypted backup','From the schedule to a verified copy at each destination.', flow(n3, e3, 3)))
# Flow 4: pairing
n4 = {'s': N('start',0,0,'Scan the QR<br>from the web'), 'exp': N('dec',1,0,'Code still<br>valid?'), 'new': N('fix',1,1,'Expired: New code<br>on the web'),
      'aal': N('dec',2,0,'Account AAL2?'), 'blk': N('fail',2,1,'Pairing blocked<br>finish on the web'), 'face': N('step',3,0,'Confirm with<br>Face ID'),
      'bio': N('dec',4,0,'Biometrics<br>set up?'), 'fb': N('fix',4,1,'No biometrics:<br>passcode + 2FA'), 'done': N('end',5,0,'Paired → Pulse')}
e4 = [('s','right','exp','left',''),('exp','bottom','new','top','no'),('exp','right','aal','left','yes'),('aal','bottom','blk','top','no'),
      ('aal','right','face','left','yes'),('face','right','bio','left',''),('bio','bottom','fb','top','no'),('bio','right','done','left','yes')]
F.append(('D','Pair a phone','QR from Settings › Security on the web, then biometrics.', flow(n4, e4, 2)))
# Flow 5: MCP call
n5 = {'s': N('start',0,0,'Agent calls<br>a Dev Tower tool'), 'tok': N('dec',1,0,'Token valid?'), 'e401': N('fix',1,1,'Expired: clear error<br>+ notice on web'),
      'scope': N('dec',2,0,'In scope?'), 'den': N('fail',2,1,'Denied<br>+ audit row'), 'red': N('step',3,0,'Secret Redactor<br>strips values'),
      'ret': N('step',4,0,'Return keys, hosts,<br>statuses'), 'aud': N('end',5,0,'Audit row')}
e5 = [('s','right','tok','left',''),('tok','bottom','e401','top','no'),('tok','right','scope','left','yes'),('scope','bottom','den','top','no'),
      ('scope','right','red','left','yes'),('red','right','ret','left',''),('ret','right','aud','left','')]
F.append(('E','Agent asks through MCP','Claude, Antigravity or Cursor calling the MCP server.', flow(n5, e5, 2)))

flows_html = ''.join(f'''<section class="ui-col" style="gap: 12px">
    <div class="ui-row"><span class="t-codesm c-beacon">{k}</span><h3 class="t-heading">{t}</h3><span class="t-sm c-muted">{d}</span></div>
    {h}
  </section>''' for k, t, d, (h, H) in F)
total_flow_h = sum(H + 60 for *_, (h, H) in F)

def navgroup(title, items, note=''):
    lis = ''.join(f'<div class="ui-row t-sm" style="padding: 4px 0; padding-left: {16 if i.startswith("  ") else 0}px"><span class="c-subtle">{"└" if i.startswith("  ") else "▸"}</span><span>{i.strip()}</span></div>' for i in items)
    return f'<div class="dt-panel" style="padding: 12px 14px; display: flex; flex-direction: column; gap: 2px"><span class="t-label c-muted" style="margin-bottom: 4px">{title}</span>{lis}{f"<span class=\'t-sm c-muted\' style=\'margin-top: 6px\'>{note}</span>" if note else ""}</div>'
nav = ''.join([
 navgroup('PUBLIC', ['Sign in / create account','Recover with a code','Approve CLI sign-in','Error pages: 404, 401, offline']),
 navgroup('GATE · BELOW AAL2', ['Security gate','  Passkey','  2FA TOTP','  Recovery codes'], 'Every other route redirects here.'),
 navgroup('APP · PRIMARY NAV', ['Overview (Command Center)','  First run (empty)','Graph','Projects','  Project: Overview · Env · Backups · Runbooks','Backups','  Restore drill','MCP hub','Settings','  Security · Storage · AI']),
 navgroup('EVERYWHERE IN THE APP', ['⌘K command palette','Copilot drawer','Step-up dialog','Alerts in the risk radar'], 'Overlays never replace the page.'),
 navgroup('MOBILE · TABS', ['Pulse','  Incident detail','Projects','Vault','AI','Settings (from Pulse)'], 'Before AAL2: sign in → pairing blocked.'),
 navgroup('MOBILE · ENTRY', ['Sign in','Pair with QR']),
])
hier = [('Command Center','Risks to act on','Health numbers','Project list','Copilot'),
        ('Project workspace','Leak / drift alert','Env matrix (masked)','Status per key','Backups, runbooks'),
        ('Graph','Shared-host alert','Project → DB rows','Details drawer','Filters'),
        ('Backups','Broken destination','Snapshots + hashes','Restore drill','Schedule'),
        ('Mobile Pulse','Health number','Alerts needing you','Last backup','Tabs')]
hrows = ''.join(f'<tr><td class="t-sub">{a}</td><td class="t-sm">{b}</td><td class="t-sm">{c}</td><td class="t-sm c-muted">{d}</td><td class="t-sm c-muted">{e}</td></tr>' for a,b,c,d,e in hier)
Y, M, NO = '<span class="c-ok">●</span>', '<span class="c-warn">◐</span>', '<span class="c-subtle">—</span>'
feat = [('Dependency graph',Y+' full',M+' list',Y+' dt scan',Y+' topology.get'),('Env diff',Y+' masked',M+' keys only',Y+' dt env diff',M+' keys only'),
        ('Reveal a value',Y+' step-up',M+' copy, never shown',Y+' dt env pull, step-up',NO+' never'),('Run a backup',Y,Y+' remote',Y+' dt backup run',M+' status only'),
        ('Restore drill',Y,NO,NO,NO),('Alerts',Y+' risk radar',Y+' push',NO,NO),('Copilot',Y+' drawer',Y+' tab',NO,NO),('Security setup',Y+' gate',M+' blocks pairing',M+' needs AAL2',M+' needs a token')]
frows = ''.join(f'<tr><td class="t-sub">{a}</td><td class="t-sm">{b}</td><td class="t-sm">{c}</td><td class="t-sm">{d}</td><td class="t-sm">{e}</td></tr>' for a,b,c,d,e in feat)
gaps = [('A','No recovery codes left','The 72-hour email recovery is only a sentence on the Recover page.','New screen “Recovery without codes”: two email confirmations, a countdown and a cancel link.'),
 ('B','Passkey lost mid-session','The step-up dialog offers Passkey or a code, with no way out if neither works.','“Can’t verify? Use a recovery code” added to every step-up dialog.'),
 ('C','Database unreachable during backup','Only an alert; nothing tells you why or what to check.','New “Backup run” screen: redacted log, three likely causes with links, Retry.'),
 ('C','Both destinations fail','Unclear whether the encrypted local copy is kept, and for how long.','Same screen, critical state: encrypted copy kept 24 h with its hash and expiry.'),
 ('D','Expired pairing code','The phone says it expired but not how to get a new one.','Mobile explains where to get a new code; web Security tab now has “Pair a phone” with New code.'),
 ('D','No biometrics on the phone','No path for phones without Face ID or Touch ID.','Pairing falls back to device passcode + 2FA code (Tweak: No biometrics).'),
 ('E','Expired MCP token','What the agent receives (and shows the person) isn’t defined.','MCP hub shows the expired token, the exact error the agent got, and Renew.')]
grows = ''.join(f'<tr style="vertical-align: top"><td><code class="t-code">{f}</code></td><td class="t-sub">{t}</td><td class="t-sm">{w}</td><td class="t-sm c-muted">{r}</td><td><span class="dt-badge dt-badge-ok">FIXED</span></td></tr>' for f,t,w,r in gaps)
H_TOTAL = 150 + 32 + 560 + 32 + 420 + 32 + total_flow_h + 32*5 + 430 + 96 + 80
html = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Step 3 · Information architecture</title>
<script src="./support.js"></script>
<link rel="stylesheet" href="{CSS}">
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&amp;family=Geist+Mono:wght@400;500&amp;display=swap">
<style>body{{margin:0}}</style>
</helmet>
<div class="doc" style="width: 1440px; min-height: {H_TOTAL}px">
  <header class="ui-col" style="gap: 12px">
    <div class="doc-kicker"><span class="t-codesm c-muted">Step 03</span><span class="dt-badge dt-badge-plain dt-badge-beacon">UX</span></div>
    <h1 class="t-display">Information architecture</h1>
    <p class="t-body c-muted" style="max-width: 900px">Navigation, content hierarchy, features by surface, and five user-flow flowcharts with their decision points. Dashed boxes are the seven gaps these flowcharts exposed. All seven are now designed; the table at the end says where.</p>
  </header>

  <section class="ui-col" style="gap: 12px">
    <div class="ui-row"><span class="t-codesm c-beacon">01</span><h2 class="t-heading">Navigation map</h2><span class="t-sm c-muted">22 screens · see the Sitemap board on “IA &amp; flows” for routes</span></div>
    <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; align-items: start">{nav}</div>
  </section>

  <section style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; align-items: start">
    <div class="ui-col" style="gap: 12px">
      <div class="ui-row"><span class="t-codesm c-beacon">02</span><h2 class="t-heading">Content hierarchy</h2></div>
      <div class="dt-panel"><table class="ui-table"><thead><tr><th>Screen</th><th>1st</th><th>2nd</th><th>3rd</th><th>Last</th></tr></thead><tbody>{hrows}</tbody></table></div>
      <span class="t-sm c-muted">Rule: what needs action comes before inventory, on every surface.</span>
    </div>
    <div class="ui-col" style="gap: 12px">
      <div class="ui-row"><span class="t-codesm c-beacon">03</span><h2 class="t-heading">Features by surface</h2></div>
      <div class="dt-panel"><table class="ui-table"><thead><tr><th>Feature</th><th>Web</th><th>Mobile</th><th>CLI</th><th>MCP</th></tr></thead><tbody>{frows}</tbody></table></div>
      <span class="t-sm c-muted">● full · ◐ partial · — not offered. Values are never shown on mobile or through MCP.</span>
    </div>
  </section>

  <section class="ui-col" style="gap: 32px">
    <div class="ui-row ui-wrap" style="gap: 16px"><span class="t-codesm c-beacon">04</span><h2 class="t-heading">User-flow flowcharts</h2>
      <span class="ui-row t-sm c-muted"><span style="width: 18px; height: 12px; border-radius: 999px; border: 1px solid var(--line-control); background: var(--surface-raised)"></span>start</span>
      <span class="ui-row t-sm c-muted"><span style="width: 16px; height: 12px; border: 1px solid var(--line-control); border-radius: 3px"></span>step</span>
      <span class="ui-row t-sm c-muted"><span style="width: 14px; height: 14px; background: var(--vault-soft); clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%)"></span>decision</span>
      <span class="ui-row t-sm c-muted"><span style="width: 16px; height: 12px; border: 1px solid var(--danger); background: var(--danger-soft); border-radius: 3px"></span>blocked</span>
      <span class="ui-row t-sm c-muted"><span style="width: 16px; height: 12px; border: 1px dashed var(--ok); background: var(--ok-soft); border-radius: 3px"></span>gap, now fixed</span>
      <span class="ui-row t-sm c-muted"><span style="width: 18px; height: 12px; border-radius: 999px; border: 1px solid var(--ok); background: var(--ok-soft)"></span>end</span>
    </div>
    {flows_html}
  </section>

  <section class="ui-col" style="gap: 12px">
    <div class="ui-row"><span class="t-codesm c-beacon">05</span><h2 class="t-heading">Gaps the flowcharts exposed</h2><span class="dt-badge dt-badge-ok">7 FIXED</span></div>
    <div class="dt-panel"><table class="ui-table" style="table-layout: fixed">
      <colgroup><col style="width: 60px"><col style="width: 240px"><col><col><col style="width: 90px"></colgroup>
      <thead><tr><th>Flow</th><th>Gap</th><th>What’s missing</th><th>Now designed</th><th>Status</th></tr></thead><tbody>{grows}</tbody></table></div>
  </section>
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":1440,"height":{H_TOTAL}}}}}'>
class Component extends DCLogic {{
  renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''
open('/home/claude/canvas/project/Step3-IA.dc.html','w').write(html)
print(H_TOTAL, [H for *_, (h, H) in F], X0*2 + 5*PITCH_X + W)

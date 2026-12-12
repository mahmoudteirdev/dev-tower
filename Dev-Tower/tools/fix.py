import sys,json
LOCK='<svg class="dt-icon" viewBox="0 0 24 24" aria-hidden="true" style="width: 12px; height: 12px; vertical-align: -1px"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>'
p=sys.argv[1]; s=open(p).read().replace('🔒',LOCK); open(p,'w').write(s)

constructor(props) { super(props); this.state = { f: 'All', h: 'Any', q: '' }; }
renderVals() {
  const s = this.state;
  const P = [
    { name: 'mahmoud-dev', host: 'Vercel', db: 'Neon, Upstash Redis', keys: '14', drift: '3 keys', driftCls: 'c-warn', backup: '4 min ago', status: 'DRIFT', badge: 'dt-badge-warn', k: 'issues' },
    { name: 'shop-api', host: 'Cloudflare', db: 'Supabase', keys: '9', drift: 'None', driftCls: 'c-muted', backup: 'Failed · 02:00', status: 'LEAK', badge: 'dt-badge-danger', k: 'issues' },
    { name: 'blog-cms', host: 'Vercel', db: 'Neon (shared)', keys: '6', drift: 'None', driftCls: 'c-muted', backup: '1 h ago', status: 'SHARED HOST', badge: 'dt-badge-danger', k: 'issues' },
    { name: 'acme-prod', host: 'Vercel', db: 'Neon', keys: '18', drift: 'None', driftCls: 'c-muted', backup: '4 min ago', status: 'HEALTHY', badge: 'dt-badge-ok', k: 'healthy' },
    { name: 'link-shortener', host: 'Cloudflare', db: 'Upstash Redis', keys: '4', drift: 'None', driftCls: 'c-muted', backup: '6 h ago', status: 'HEALTHY', badge: 'dt-badge-ok', k: 'healthy' },
    { name: 'status-page', host: 'Vercel', db: 'Supabase', keys: '5', drift: 'None', driftCls: 'c-muted', backup: '2026-12-06 02:00 UTC', status: 'STALE', badge: 'dt-badge-warn', k: 'issues' }
  ];
  const fk = { All: () => true, Issues: (p) => p.k === 'issues', Healthy: (p) => p.k === 'healthy', 'Backup stale': (p) => p.status === 'STALE' || p.backup.startsWith('Failed') };
  const rows = P.filter(fk[s.f]).filter((p) => s.h === 'Any' || p.host === s.h).filter((p) => p.name.includes(s.q.toLowerCase()));
  return {
    rows, hasRows: rows.length > 0, noRows: rows.length === 0, q: s.q,
    summary: '6 projects · 9 databases · last scan 4 min ago',
    filters: Object.keys(fk).map((label) => ({ label, n: String(P.filter(fk[label]).length), on: s.f === label ? 'is-on' : '', pick: () => this.setState({ f: label }) })),
    hosts: ['Any', 'Vercel', 'Cloudflare'].map((label) => ({ label, on: s.h === label ? 'is-on' : '', pick: () => this.setState({ h: label }) })),
    onQ: (e) => this.setState({ q: e.target.value }), clear: () => this.setState({ f: 'All', h: 'Any', q: '' })
  };
}

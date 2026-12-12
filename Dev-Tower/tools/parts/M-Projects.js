constructor(props) { super(props); this.state = { open: 'shop-api', q: '', run: {} }; }
renderVals() {
  const s = this.state;
  const P = [
    { name: 'mahmoud-dev', chain: 'Vercel → Neon, Upstash', status: 'DRIFT', badge: 'dt-badge-warn', backup: '4 min ago · verified', drift: '3 keys' },
    { name: 'shop-api', chain: 'Cloudflare → Supabase', status: 'LEAK', badge: 'dt-badge-danger', backup: 'Drive failed · S3 ok', drift: 'None' },
    { name: 'blog-cms', chain: 'Vercel → Neon', status: 'HEALTHY', badge: 'dt-badge-ok', backup: '1 h ago · verified', drift: 'None' },
    { name: 'acme-prod', chain: 'Vercel → Neon', status: 'HEALTHY', badge: 'dt-badge-ok', backup: '4 min ago · verified', drift: 'None' },
    { name: 'link-shortener', chain: 'Cloudflare → Upstash', status: 'HEALTHY', badge: 'dt-badge-ok', backup: '6 h ago · verified', drift: 'None' },
    { name: 'status-page', chain: 'Vercel → Supabase', status: 'STALE', badge: 'dt-badge-warn', backup: '2026-12-06 02:00 UTC', drift: 'None' }
  ];
  const rows = P.filter((p) => p.name.includes(s.q.toLowerCase())).map((p) => {
    const st = s.run[p.name];
    return { ...p, open: s.open === p.name, busy: st === 'busy',
      runLabel: st === 'busy' ? 'Running…' : st === 'done' ? 'Backup verified' : 'Run backup',
      toggle: () => this.setState({ open: s.open === p.name ? null : p.name }),
      run: () => { if (st) return; this.setState({ run: { ...s.run, [p.name]: 'busy' } }); setTimeout(() => this.setState({ run: { ...this.state.run, [p.name]: 'done' } }), 1400); } };
  });
  return { rows, empty: rows.length === 0, q: s.q, count: P.length + ' projects', onQ: (e) => this.setState({ q: e.target.value }) };
}

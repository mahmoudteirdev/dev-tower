constructor(props) { super(props); this.state = { filter: 'All', q: '', copilot: true, provider: 'Claude' }; }
renderVals() {
  const s = this.state;
  const all = [
    { name: 'mahmoud-dev', host: 'Vercel', db: 'Neon Postgres, Upstash Redis', svc: 'Stripe, Resend', backup: '4 min ago', status: 'DRIFT', badge: 'dt-badge-warn' },
    { name: 'shop-api', host: 'Cloudflare', db: 'Supabase', svc: 'Stripe', backup: 'Failed · 02:00', status: 'LEAK', badge: 'dt-badge-danger' },
    { name: 'blog-cms', host: 'Vercel', db: 'Neon Postgres', svc: 'Algolia', backup: '1 h ago', status: 'HEALTHY', badge: 'dt-badge-ok' },
    { name: 'acme-prod', host: 'Vercel', db: 'Neon Postgres', svc: 'Clerk, Sentry', backup: '4 min ago', status: 'HEALTHY', badge: 'dt-badge-ok' },
    { name: 'link-shortener', host: 'Cloudflare', db: 'Upstash Redis', svc: '—', backup: '6 h ago', status: 'HEALTHY', badge: 'dt-badge-ok' },
    { name: 'status-page', host: 'Vercel', db: 'Supabase', svc: 'Resend', backup: '2026-12-06 02:00 UTC', status: 'HEALTHY', badge: 'dt-badge-ok' }
  ];
  const rows = all.filter((r) => (s.filter === 'All' || (s.filter === 'Healthy' ? r.status === 'HEALTHY' : r.status !== 'HEALTHY')) && r.name.includes(s.q.toLowerCase()));
  return {
    rows, hasRows: rows.length > 0, noRows: rows.length === 0, q: s.q,
    filters: ['All', 'Healthy', 'Issues'].map((label) => ({ label, on: s.filter === label ? 'is-on' : '', pick: () => this.setState({ filter: label }) })),
    onQ: (e) => this.setState({ q: e.target.value }),
    clear: () => this.setState({ q: '', filter: 'All' }),
    copilot: s.copilot, toggleCopilot: () => this.setState({ copilot: !s.copilot }),
    provider: s.provider,
    providers: ['Claude', 'Gemini', 'OpenAI'].map((label) => ({ label, on: s.provider === label ? 'is-on' : '', pick: () => this.setState({ provider: label }) }))
  };
}

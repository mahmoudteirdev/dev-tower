constructor(props) { super(props); this.state = { sel: 'ep-cool-42', filter: 'All' }; }
renderVals() {
  const s = this.state;
  const DB = {
    'ep-cool-42': { kind: 'NEON POSTGRES', kindName: 'Neon Postgres', host: 'ep-cool-42.neon.tech', region: 'aws-eu-central-1', size: '1.4 GiB', backup: '4 min ago · verified', keys: ['DATABASE_URL', 'DIRECT_URL'] },
    'tough-gull-81': { kind: 'UPSTASH REDIS', kindName: 'Upstash Redis', host: 'tough-gull-81.upstash.io', region: 'eu-west-1', size: '84 MiB', backup: '1 h ago · verified', keys: ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'] },
    'shop-db': { kind: 'SUPABASE', kindName: 'Supabase', host: 'qzhx.supabase.co', region: 'eu-central-1', size: '3.1 GiB', backup: 'Failed · 02:00', keys: ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'] },
    'ep-bold-7': { kind: 'NEON POSTGRES', kindName: 'Neon Postgres', host: 'ep-bold-7.neon.tech', region: 'aws-us-east-2', size: '612 MiB', backup: '4 min ago · verified', keys: ['DATABASE_URL'] },
    'fond-mole-12': { kind: 'UPSTASH REDIS', kindName: 'Upstash Redis', host: 'fond-mole-12.upstash.io', region: 'us-east-1', size: '12 MiB', backup: '6 h ago · verified', keys: ['KV_REST_API_URL', 'KV_REST_API_TOKEN'] },
    'status-db': { kind: 'SUPABASE', kindName: 'Supabase', host: 'mkpw.supabase.co', region: 'eu-west-2', size: '240 MiB', backup: '2026-12-06 02:00 UTC', keys: ['SUPABASE_URL'] }
  };
  const P = [
    { name: 'mahmoud-dev', hostKind: 'VERCEL', host: 'mahmoud-dev.vercel.app', dbs: ['ep-cool-42', 'tough-gull-81'], svc: ['Stripe', 'Resend'], issue: true },
    { name: 'blog-cms', hostKind: 'VERCEL', host: 'blog-cms.vercel.app', dbs: ['ep-cool-42'], svc: ['Algolia'], issue: true },
    { name: 'shop-api', hostKind: 'CLOUDFLARE', host: 'shop-api.workers.dev', dbs: ['shop-db'], svc: ['Stripe'], issue: true },
    { name: 'acme-prod', hostKind: 'VERCEL', host: 'acme.app', dbs: ['ep-bold-7'], svc: ['Clerk', 'Sentry'], issue: false },
    { name: 'link-shortener', hostKind: 'CLOUDFLARE', host: 'lnk.workers.dev', dbs: ['fond-mole-12'], svc: [], issue: false },
    { name: 'status-page', hostKind: 'VERCEL', host: 'status.acme.app', dbs: ['status-db'], svc: ['Resend'], issue: false }
  ];
  const users = (id) => P.filter((p) => p.dbs.includes(id)).map((p) => p.name);
  const rows = P.filter((p) => s.filter === 'All' || p.issue).map((p) => ({
    ...p,
    op: !s.sel || p.dbs.includes(s.sel) ? '1' : '0.4',
    edge: p.dbs.includes('ep-cool-42') ? 'is-shared' : '',
    svc: p.svc.length ? p.svc : ['None'],
    dbs: p.dbs.map((id) => ({ id, kind: DB[id].kind, shared: users(id).length > 1, sel: s.sel === id,
      cls: (s.sel === id ? 'is-selected ' : '') + (users(id).length > 1 ? 'is-shared' : ''),
      pick: () => this.setState({ sel: s.sel === id ? null : id }) }))
  }));
  const sel = s.sel ? { id: s.sel, ...DB[s.sel], projects: users(s.sel), shared: users(s.sel).length > 1 } : { id: '', projects: [], keys: [], shared: false };
  return {
    rows, sel, hasSel: !!s.sel, padR: s.sel ? '444px' : '24px',
    close: () => this.setState({ sel: null }),
    pickShared: () => this.setState({ sel: 'ep-cool-42' }),
    filters: ['All', 'Issues only'].map((label) => ({ label, on: s.filter === label ? 'is-on' : '', pick: () => this.setState({ filter: label }) }))
  };
}

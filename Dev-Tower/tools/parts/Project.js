constructor(props) { super(props); this.state = { proj: 'mahmoud-dev', tab: 'Env matrix & diff', asking: null, open: null, secs: 30, hf: 'All' }; }
componentWillUnmount() { clearInterval(this.t); }
renderVals() {
  const s = this.state;
  const M = '••••••••';
  const row = (key, vals, real, status) => ({ key, vals, real, status });
  const D = {
    'mahmoud-dev': { name: 'mahmoud-dev', chain: 'Vercel → Neon Postgres, Upstash Redis → Stripe, Resend', host: 'Vercel', dbs: 'Neon, Upstash Redis', badge: 'dt-badge-warn', status: 'DRIFT', leak: false, backupState: 'VERIFIED', driveCls: 'is-done', summary: '3 keys differ · 1 missing', rows: [
      row('DATABASE_URL', [M, M, M, 'set'], ['postgres://app@localhost:5432/app', 'postgres://app@ep-cool-42-pre.neon.tech/app', 'postgres://app@ep-cool-42.neon.tech/app', '—'], 'same'),
      row('STRIPE_SECRET_KEY', [M, M, M, 'set'], ['sk_test_51Hx…a9Q2', 'sk_test_51Hx…a9Q2', 'sk_live_51Hx…c7L1', '—'], 'differs'),
      row('UPSTASH_REDIS_REST_TOKEN', [M, M, M, 'set'], ['AX1k…3Fq', 'AX1k…3Fq', 'AY7p…9Wd', '—'], 'differs'),
      row('RESEND_API_KEY', [M, '—', M, 'set'], ['re_9Kp…tR', '—', 're_2Xq…mB', '—'], 'missing'),
      row('NEXT_PUBLIC_APP_URL', [M, M, M, 'set'], ['http://localhost:3000', 'https://mahmoud-dev-git-main.vercel.app', 'https://mahmoud.dev', '—'], 'differs'),
      row('SENTRY_DSN', [M, M, M, 'set'], ['https://4f…@o1.ingest.sentry.io/7', 'https://4f…@o1.ingest.sentry.io/7', 'https://4f…@o1.ingest.sentry.io/7', '—'], 'same')
    ] },
    'shop-api': { name: 'shop-api', chain: 'Cloudflare → Supabase → Stripe', host: 'Cloudflare Workers', dbs: 'Supabase', badge: 'dt-badge-danger', status: 'LEAK', leak: true, backupState: 'FAILED', driveCls: 'is-failed', summary: 'In sync · 1 leak', rows: [
      row('SUPABASE_URL', [M, M, M, 'set'], ['https://qzhx.supabase.co', 'https://qzhx.supabase.co', 'https://qzhx.supabase.co', '—'], 'same'),
      row('SUPABASE_SERVICE_ROLE_KEY', [M, M, M, 'set'], ['eyJh…lq8', 'eyJh…lq8', 'eyJh…lq8', '—'], 'same'),
      row('STRIPE_WEBHOOK_SECRET', [M, M, M, 'set'], ['whsec_1a…', 'whsec_1a…', 'whsec_1a…', '—'], 'same')
    ] }
  };
  const p0 = D[s.proj];
  const st = { same: ['Same', 'dt-badge-plain', 'is-same', ''], differs: ['Differs', 'dt-badge-warn', 'is-diff', 'is-row-diff'], missing: ['Missing', 'dt-badge-danger', 'is-missing', 'is-row-missing'] };
  const rows = p0.rows.map((r) => {
    const open = s.open === r.key; const x = st[r.status];
    const v = open ? r.real.map((y, i) => (i === 3 ? r.vals[3] : y)) : r.vals;
    const cls = r.vals.map((y, i) => (y === '—' ? 'is-missing' : i === 3 ? 'is-same' : open ? '' : x[2] === 'is-missing' ? 'is-same' : x[2]));
    return { key: r.key, v1: v[0], v2: v[1], v3: v[2], v4: v[3], c1: cls[0], c2: cls[1], c3: cls[2], c4: cls[3], status: x[0], badge: x[1], rowCls: x[3], open, masked: !open,
      ask: () => this.setState({ asking: r.key }) };
  });
  const p = { ...p0, rows, noLeak: !p0.leak, keyCount: String(p0.rows.length) };
  const tabsL = ['Overview', 'Env matrix & diff', 'Backups', 'Runbooks', 'History'];
  const H = {
    'mahmoud-dev': [
      ['Today 14:02', 'Mahmoud', 'web · Passkey', 'Revealed STRIPE_SECRET_KEY (30 s)', 'Production', 'Security', '—'],
      ['Today 02:04', 'Dev Tower', 'nightly job', 'Backup verified on S3 and Drive', 'Production', 'Backups', '9f2c…e41a'],
      ['Yesterday 18:40', 'Mahmoud', 'dt CLI · MacBook', 'Changed STRIPE_SECRET_KEY', 'Production', 'Env', '51Hx…c7L1 → 51Hx…d2Q8'],
      ['Yesterday 18:39', 'Mahmoud', 'dt CLI · MacBook', 'Added RESEND_API_KEY', 'Local', 'Env', 'new · re_9…tR'],
      ['2026-12-05 11:12', 'cursor · work', 'MCP token', 'Read env key names (no values)', 'Preview', 'Security', '—'],
      ['2026-12-03 09:30', 'Mahmoud', 'web', 'Changed NEXT_PUBLIC_APP_URL', 'Preview', 'Env', 'http…3000 → http…l.app']
    ],
    'shop-api': [
      ['Today 14:20', 'Mahmoud', 'web · Passkey', 'Closed leak incident (2 keys rotated)', 'Production', 'Security', '—'],
      ['Today 14:18', 'Mahmoud', 'web · Passkey', 'Rotated SUPABASE_SERVICE_ROLE_KEY in 3 environments', 'Production', 'Env', 'eyJh…lq8 → eyJh…7mA'],
      ['Today 14:11', 'Mahmoud', 'web · Passkey', 'Rotated STRIPE_SECRET_KEY in 3 environments', 'Production', 'Env', 'sk_l…c7L1 → sk_l…9vQe'],
      ['Today 02:05', 'Dev Tower', 'nightly job', 'Backup partial: Drive 403', 'Production', 'Backups', 'c41e…7a3f'],
      ['2026-11-29 22:47', 'dt scan', 'MacBook', 'Detected .env.local in commit a91f3c2', 'Local', 'Security', '—']
    ]
  };
  return {
    p, secs: s.secs,
    hFilters: ['All', 'Env', 'Backups', 'Security'].map((label) => ({ label, on: s.hf === label ? 'is-on' : '', pick: () => this.setState({ hf: label }) })),
    history: (H[s.proj] || []).filter((h) => s.hf === 'All' || h[5] === s.hf).map(([when, who, via, what, env, kind, fp]) => ({ when, who, via, what, env, fp, envCls: { Production: 'dt-badge-production', Preview: 'dt-badge-preview', Local: 'dt-badge-local' }[env] || '' })),

    projects: Object.keys(D).map((k) => ({ label: k, badge: D[k].badge, status: D[k].status, on: s.proj === k ? 'is-on' : '', pick: () => { clearInterval(this.t); this.setState({ proj: k, open: null }); } })),
    tabs: tabsL.map((label) => ({ label, on: s.tab === label ? 'is-active' : '', sel: s.tab === label ? 'true' : 'false', pick: () => this.setState({ tab: label }) })),
    tOverview: s.tab === 'Overview', tEnv: s.tab === 'Env matrix & diff', tBackups: s.tab === 'Backups', tRunbooks: s.tab === 'Runbooks', tHistory: s.tab === 'History',
    asking: !!s.asking, askKey: s.asking || '',
    cancel: () => this.setState({ asking: null }),
    verify: () => {
      clearInterval(this.t);
      this.setState({ open: s.asking, asking: null, secs: 30 });
      this.t = setInterval(() => { const n = this.state.secs - 1; if (n <= 0) { clearInterval(this.t); this.setState({ open: null, secs: 30 }); } else this.setState({ secs: n }); }, 1000);
    }
  };
}

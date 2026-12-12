constructor(props) { super(props); this.state = { open: 'backup', filter: 'All', retry: 'idle' }; }
renderVals() {
  const s = this.state;
  const A = [
    { id: 'backup', crit: true, dot: 'c-danger', title: 'Backup failed · shop-api', body: 'Google Drive upload · 403', detail: 'The Drive token expired on 2026-12-07. The AWS S3 copy uploaded and verified.', retryable: true },
    { id: 'leak', crit: true, dot: 'c-danger', title: 'Leak · shop-api', body: '.env.local not in .gitignore', detail: '.env.local was pushed in 3 commits. Treat its 3 keys as public and rotate them now.', retryable: false, leak: true },
    { id: 'drift', crit: false, dot: 'c-warn', title: 'Drift · mahmoud-dev', body: '3 keys differ from preview', detail: 'STRIPE_SECRET_KEY, UPSTASH_REDIS_REST_TOKEN and NEXT_PUBLIC_APP_URL differ between preview and production.', retryable: false }
  ];
  const alerts = A.filter((a) => s.filter === 'All' || a.crit).map((a) => ({ ...a, leak: !!a.leak, open: s.open === a.id, chev: s.open === a.id ? 'm18 15-6-6-6 6' : 'm6 9 6 6 6-6',
    toggle: () => this.setState({ open: s.open === a.id ? null : a.id }),
    retryLabel: s.retry === 'idle' ? 'Retry Drive upload' : s.retry === 'busy' ? 'Retrying…' : 'Uploaded · verified',
    retry: () => { if (s.retry !== 'idle') return; this.setState({ retry: 'busy' }); setTimeout(() => this.setState({ retry: 'done' }), 1400); } }));
  return {
    alerts, empty: alerts.length === 0,
    filters: ['All', 'Critical'].map((label) => ({ label, on: s.filter === label ? 'is-on' : '', pick: () => this.setState({ filter: label }) }))
  };
}

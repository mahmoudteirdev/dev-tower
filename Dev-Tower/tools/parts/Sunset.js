constructor(props) { super(props); this.state = { step: 1, pick: { vercel: 'Delete', redis: 'Delete', dns: 'Delete', repo: 'Archive' }, bk: 'idle', keep: '1 year', done: ['mcp1', 'mcp2'], typed: '', sched: false }; }
componentWillUnmount() { clearTimeout(this.t); }
renderVals() {
  const s = this.state;
  const I = [
    { id: 'vercel', name: 'blog-cms', kind: 'Vercel project', note: 'Last deploy Sep 6 · 0 requests in 61 days', cost: '$0', opts: ['Delete', 'Keep'] },
    { id: 'db', name: 'ep-cool-42', kind: 'Neon Postgres', note: 'Shared with mahmoud-dev. Kept: deleting it would break that app.', noteCls: 'c-warn', cost: 'shared', opts: ['Keep'], fixed: 'Keep' },
    { id: 'redis', name: 'blog-cache', kind: 'Upstash Redis', note: '41 MB · pay-as-you-go', cost: '$9/mo', opts: ['Delete', 'Keep'] },
    { id: 'dns', name: 'blog.mahmoud.dev', kind: 'DNS record', note: 'CNAME to Vercel. The domain itself stays yours.', cost: '—', opts: ['Delete', 'Keep'] },
    { id: 'repo', name: 'mahmoud/blog-cms', kind: 'GitHub repo', note: 'Archiving makes it read-only. History stays.', cost: '—', opts: ['Archive', 'Keep'] },
    { id: 'cf', name: 'blog-images', kind: 'Cloudflare R2 bucket', note: '2.3 GB of uploads. Copied into the final backup first.', cost: '$10/mo', opts: ['Delete', 'Keep'] }
  ];
  const choice = (i) => i.fixed || s.pick[i.id] || 'Delete';
  const st = (n, name, help) => ({ name, help, mark: s.step > n ? '✓' : String(n), cls: s.step > n ? 'is-done' : s.step === n ? 'is-current' : '', badge: s.step > n ? 'dt-badge-ok' : s.step === n ? 'dt-badge-vault' : '', state: s.step > n ? 'DONE' : s.step === n ? 'NOW' : 'NEXT' });
  const K = [
    { id: 'mcp1', name: 'MCP token · blog-agent', where: 'Dev Tower', auto: true },
    { id: 'mcp2', name: 'Deploy hook · vercel-blog', where: 'Dev Tower', auto: true },
    { id: 'gh', name: 'GITHUB_TOKEN', where: 'GitHub · fine-grained', prov: 'GitHub' },
    { id: 'up', name: 'UPSTASH_REDIS_REST_TOKEN', where: 'Upstash', prov: 'Upstash' },
    { id: 'r2', name: 'R2_SECRET_ACCESS_KEY', where: 'Cloudflare', prov: 'Cloudflare' },
    { id: 'res', name: 'RESEND_API_KEY', where: 'Resend', prov: 'Resend' }
  ];
  const left = K.filter((k) => !s.done.includes(k.id)).length;
  const dels = I.filter((i) => choice(i) !== 'Keep').map((i) => `${choice(i)} ${i.kind} ${i.name}`);
  const keepN = I.filter((i) => choice(i) === 'Keep').length;
  return {
    badge: s.step === 5 ? 'ARCHIVED' : s.sched ? 'DELETES SCHEDULED' : 'IDLE 61 DAYS', badgeCls: s.step === 5 ? 'dt-badge-ok' : s.sched ? 'dt-badge-warn' : 'dt-badge-plain',
    steps: [st(1, 'Review', 'Decide per resource'), st(2, 'Final backup', 'Back up and restore-test'), st(3, 'Revoke keys', 'Nothing left alive'), st(4, 'Delete', 'Runs after 24 h'), st(5, 'Archive', 'Keep the history')],
    at1: s.step === 1, at2: s.step === 2, at3: s.step === 3, at4: s.step === 4, at5: s.step === 5,
    items: I.map((i) => ({ ...i, noteCls: i.noteCls || 'c-muted', opts: i.opts.map((label) => ({ label, sel: choice(i) === label ? 'true' : 'false', cls: choice(i) === label ? (label === 'Delete' ? 'dt-btn-danger' : 'dt-btn-primary') : '', off: !!i.fixed, pick: () => this.setState({ pick: { ...s.pick, [i.id]: label } }) })) })),
    summary: `${dels.length} to delete or archive · ${keepN} kept`,
    go2: () => this.setState({ step: 2 }),
    bk: [
      { what: 'Dump ep-cool-42 (blog-cms schema only)', meta: s.bk === 'idle' ? 'waiting' : '48 MB', mark: s.bk === 'idle' ? '○' : '✓', cls: s.bk === 'idle' ? 'c-subtle' : 'c-ok' },
      { what: 'Copy blog-images bucket', meta: s.bk === 'idle' ? 'waiting' : '2.3 GB', mark: s.bk === 'idle' ? '○' : '✓', cls: s.bk === 'idle' ? 'c-subtle' : 'c-ok' },
      { what: 'Restore into a scratch database and compare row counts', meta: s.bk === 'done' ? '18,402 rows match' : s.bk === 'busy' ? 'running…' : 'waiting', mark: s.bk === 'done' ? '✓' : '○', cls: s.bk === 'done' ? 'c-ok' : 'c-subtle' }
    ],
    keep: ['1 year', '3 years', 'Forever'].map((label) => ({ label, sel: s.keep === label ? 'true' : 'false', cls: s.keep === label ? 'dt-btn-primary' : '', pick: () => this.setState({ keep: label }) })),
    bkBusy: s.bk === 'busy', bkLabel: s.bk === 'done' ? 'Continue' : s.bk === 'busy' ? 'Backing up…' : 'Run final backup',
    go3: () => { if (s.bk === 'done') return this.setState({ step: 3 }); this.setState({ bk: 'busy' }); clearTimeout(this.t); this.t = setTimeout(() => this.setState({ bk: 'done' }), 1400); },
    keys: K.map((k) => ({ ...k, auto: !!k.auto, hasLink: !k.auto, prov: k.prov || '', on: s.done.includes(k.id), toggle: () => k.auto ? null : this.setState({ done: s.done.includes(k.id) ? s.done.filter((x) => x !== k.id) : [...s.done, k.id] }) })),
    keysLeft: left > 0, keysHint: left ? `${left} still alive` : 'All keys revoked', go4: () => this.setState({ step: 4 }),
    dels, typed: s.typed, onType: (e) => this.setState({ typed: e.target.value }), cantSchedule: s.typed.trim() !== 'blog-cms',
    notScheduled: !s.sched, scheduledNow: s.sched, schedule: () => this.setState({ sched: true }), unschedule: () => this.setState({ sched: false, typed: '' }),
    go5: () => this.setState({ step: 5 })
  };
}

constructor(props) { super(props); this.state = { k: { STRIPE_SECRET_KEY: 0, SUPABASE_SERVICE_ROLE_KEY: 0 }, asking: null, ignored: true, guard: false, resolved: false }; }
renderVals() {
  const s = this.state;
  const P = { STRIPE_SECRET_KEY: ['Stripe · live mode', 'Stripe'], SUPABASE_SERVICE_ROLE_KEY: ['Supabase · qzhx', 'Supabase'] };
  const set = (key, v) => this.setState({ k: { ...this.state.k, [key]: v } });
  const keys = Object.keys(P).map((key) => { const v = s.k[key]; return {
    key, provider: P[key][0], short: P[key][1],
    notRotated: v === 0, rotated: v >= 1, canUpdate: v === 1, waitUpdate: v === 0, updated: v >= 2, waitVerify: v < 2, verified: v >= 2,
    rotate: () => set(key, 1), update: () => this.setState({ asking: key }) }; });
  const done = Object.values(s.k).filter((v) => v >= 2).length;
  const stage = s.resolved ? 6 : done === 2 ? 5 : Object.values(s.k).some((v) => v >= 1) ? 3 : 2;
  const st = (n, name, help) => ({ name, help, mark: stage > n ? '✓' : String(n), cls: stage > n ? 'is-done' : stage === n ? 'is-current' : '' });
  return {
    sev: s.resolved ? 'RESOLVED' : 'ACTIVE LEAK', sevCls: s.resolved ? 'dt-badge-ok' : 'dt-badge-danger',
    steps: [st(1, 'Find exposure', 'Scan Git history and remotes'), st(2, 'Rotate', 'New key at each provider'), st(3, 'Update', 'All environments, with step-up'), st(4, 'Verify', 'New ≠ leaked, old is dead'), st(5, 'Clean up', 'Ignore, guard, optional purge')],
    keys, doneCount: String(done),
    asking: !!s.asking, askKey: s.asking || '',
    cancel: () => this.setState({ asking: null }),
    confirmUpdate: () => { const key = s.asking; this.setState({ asking: null, k: { ...s.k, [key]: 2 } }); },
    ignored: s.ignored, guard: s.guard, toggleIgnored: () => this.setState({ ignored: !s.ignored }), toggleGuard: () => this.setState({ guard: !s.guard }),
    cantResolve: done < 2 || !s.ignored || s.resolved,
    resolveLabel: s.resolved ? 'Incident closed' : 'Close incident',
    resolveHint: s.resolved ? 'Recorded in History with every step and timestamp.' : done < 2 ? 'Both keys must be rotated and verified first.' : 'Creates a record in the project’s History.',
    resolve: () => this.setState({ resolved: true })
  };
}

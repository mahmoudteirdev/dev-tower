constructor(props) { super(props); this.state = { st: { STRIPE_SECRET_KEY: 0, DATABASE_URL: 0, RESEND_API_KEY: 0 }, ask: null, resolved: false }; }
componentWillUnmount() { clearTimeout(this.t); }
renderVals() {
  const s = this.state;
  const K = [['STRIPE_SECRET_KEY', 'Stripe', 'Roll the key in Stripe → Developers → API keys.'], ['DATABASE_URL', 'Neon', 'Reset the role password in Neon, then copy the new URL.'], ['RESEND_API_KEY', 'Resend', 'Create a new key, then delete the old one.']];
  const label = ['TODO', 'ROTATED', 'CHECKING', 'DEAD ✓'];
  const cls = ['dt-badge-danger', 'dt-badge-warn', 'dt-badge-vault', 'dt-badge-ok'];
  const done = K.filter(([n]) => s.st[n] === 3).length;
  const set = (n, v) => this.setState({ st: { ...this.state.st, [n]: v } });
  const ask = K.find(([n]) => n === s.ask);
  return {
    badge: s.resolved ? 'dt-badge-ok' : 'dt-badge-danger', badgeLabel: s.resolved ? 'RESOLVED' : 'URGENT',
    doneCount: String(done),
    keys: K.map(([name, prov, help]) => { const v = s.st[name]; return { name, state: label[v], cls: cls[v], help: v === 3 ? 'Old value rejected by ' + prov + '. New one live everywhere.' : help, todo: v < 2 || v === 2,
      btn: v === 0 ? `Open ${prov} ↗` : v === 1 ? 'Paste new value' : 'Checking old key…', btnCls: v === 1 ? 'dt-btn-primary' : '',
      next: () => { if (v === 0) set(name, 1); else if (v === 1) this.setState({ ask: name }); } }; }),
    faceId: !!s.ask, askKey: s.ask || '', askProv: ask ? ask[1] : '',
    cancel: () => this.setState({ ask: null }),
    confirm: () => { const n = s.ask; this.setState({ ask: null, st: { ...s.st, [n]: 2 } }); clearTimeout(this.t); this.t = setTimeout(() => set(n, 3), 1200); },
    cantResolve: done < 3 || s.resolved, resolveLabel: s.resolved ? 'Resolved' : 'Mark keys as handled',
    resolveHint: s.resolved ? 'History cleanup waits for you on the web.' : done < 3 ? `${3 - done} key${3 - done === 1 ? '' : 's'} still live` : 'Every old key is dead.',
    resolve: () => this.setState({ resolved: true })
  };
}

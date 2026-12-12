constructor(props) { super(props); this.state = { inc: { secrets: true, audit: true, chats: false }, ex: 'idle', exSecretsVerified: false, typed: '', exported: false, asking: false, sched: null }; }
componentWillUnmount() { clearTimeout(this.t); }
renderVals() {
  const s = this.state;
  const scheduled = s.sched === null ? !!this.props.scheduled : s.sched;
  const P = [
    { id: 'map', name: 'Projects, hosting and database map', help: 'JSON, including dependencies and history.', fixed: true },
    { id: 'names', name: 'Env key names per environment', help: 'Which keys exist where. No values.', fixed: true },
    { id: 'secrets', name: 'Secret values', help: 'Encrypted with your Recovery Kit key. Needs step-up.' },
    { id: 'audit', name: 'Audit log', help: 'Every reveal, restore, sign-in and token, as CSV.' },
    { id: 'chats', name: 'Copilot conversations', help: 'Already redacted. Markdown.' }
  ];
  const needStepUp = s.inc.secrets;
  const start = () => { clearTimeout(this.t); this.setState({ ex: 'busy' }); this.t = setTimeout(() => this.setState({ ex: 'ready' }), 1500); };
  const ok = s.typed.trim().toLowerCase() === 'delete mahmoud' && s.exported;
  return {
    parts: P.map((p) => ({ ...p, fixed: !!p.fixed, on: p.fixed ? true : !!s.inc[p.id], toggle: () => p.fixed ? null : this.setState({ inc: { ...s.inc, [p.id]: !s.inc[p.id] }, ex: 'idle' }) })),
    exportBadge: s.ex === 'ready' ? 'READY' : 'ANY PLAN', exIdle: s.ex === 'idle', exBusy: s.ex === 'busy', exReady: s.ex === 'ready',
    exportLabel: needStepUp ? 'Verify and prepare export' : 'Prepare export', exportBtnCls: needStepUp ? 'dt-btn-vault' : 'dt-btn-primary',
    exportHint: needStepUp ? 'Includes secret values, so we ask for your Passkey first.' : 'No secret values, so no step-up needed.',
    startExport: start,
    delBadge: scheduled ? 'SCHEDULED' : '7-DAY GRACE', delBadgeCls: scheduled ? 'dt-badge-danger' : 'dt-badge-plain',
    notScheduled: !scheduled, scheduled,
    typed: s.typed, onType: (e) => this.setState({ typed: e.target.value }), exported: s.exported, toggleExported: () => this.setState({ exported: !s.exported }),
    cantDelete: !ok, ask: () => ok && this.setState({ asking: true }), asking: s.asking,
    cancel: () => this.setState({ asking: false }), confirm: () => this.setState({ asking: false, sched: true }),
    cancelDelete: () => this.setState({ sched: false, typed: '', exported: false })
  };
}

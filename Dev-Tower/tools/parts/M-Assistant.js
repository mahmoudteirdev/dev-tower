constructor(props) { super(props); this.state = { confirming: false, run: -1 }; }
componentWillUnmount() { clearInterval(this.t); }
renderVals() {
  const s = this.state;
  const steps = ['dump', 'gzip', 'AES-256-GCM', 'SHA-256', 'AWS S3'];
  return {
    confirming: s.confirming, showRun: s.run >= 0, runDone: s.run >= steps.length,
    runLabel: s.run >= steps.length ? 'VERIFIED' : 'RUNNING', runBadge: s.run >= steps.length ? 'dt-badge-ok' : 'dt-badge-beacon',
    pipe: steps.map((label, i) => ({ label, cls: i < s.run ? 'is-done' : '' })),
    askRun: () => this.setState({ confirming: true }), cancel: () => this.setState({ confirming: false }),
    run: () => { clearInterval(this.t); this.setState({ confirming: false, run: 0 }); this.t = setInterval(() => { const n = this.state.run + 1; this.setState({ run: n }); if (n >= steps.length) clearInterval(this.t); }, 600); }
  };
}

constructor(props) { super(props); this.state = { code: '', bad: false, ok: false }; }
renderVals() {
  const s = this.state;
  return {
    s1: !s.ok, s2: s.ok, code: s.code, bad: s.bad, codeStyle: s.bad ? 'border-color: var(--danger)' : '',
    onCode: (e) => this.setState({ code: e.target.value, bad: false }),
    submit: () => (/^[A-Z0-9]{4}-[A-Z0-9]{4}$/i.test(s.code.trim()) ? this.setState({ ok: true }) : this.setState({ bad: true }))
  };
}

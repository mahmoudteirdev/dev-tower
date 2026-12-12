constructor(props) { super(props); this.state = { step: 1, a: '', b: '', bad: false, secs: 120 }; }
componentWillUnmount() { clearInterval(this.t); }
renderVals() {
  const s = this.state;
  const W = ['orbit','lantern','copper','meadow','signal','harbor','quartz','ember','violet','canyon','thistle','raven','summit','pixel','glacier','marble','cobalt','fjord','saffron','tundra','willow','beacon','prism','anchor'];
  const st = (n, name, help) => ({ name, help, mark: s.step > n ? '✓' : String(n), cls: s.step > n ? 'is-done' : s.step === n ? 'is-current' : '', badge: s.step > n ? 'dt-badge-ok' : s.step === n ? 'dt-badge-vault' : '', state: s.step > n ? 'DONE' : s.step === n ? 'NOW' : 'NEXT' });
  return {
    badge: s.step > 3 ? 'CONFIRMED' : 'NOT SAVED', badgeCls: s.step > 3 ? 'dt-badge-ok' : 'dt-badge-warn',
    steps: [st(1, 'Create', 'Step-up, then 24 words appear once.'), st(2, 'Save offline', 'Print it or store it in your password manager.'), st(3, 'Confirm', 'Type two words back so we know it’s readable.')],
    at1: s.step === 1, at2: s.step === 2, at3: s.step === 3, at4: s.step === 4,
    words: W.map((word, i) => ({ n: String(i + 1).padStart(2, '0'), word })), secs: s.secs,
    a: s.a, b: s.b, bad: s.bad, errStyle: s.bad ? 'border-color: var(--danger)' : '',
    onA: (e) => this.setState({ a: e.target.value, bad: false }), onB: (e) => this.setState({ b: e.target.value, bad: false }),
    create: () => { this.setState({ step: 2, secs: 120 }); clearInterval(this.t); this.t = setInterval(() => { const n = this.state.secs - 1; if (n <= 0) clearInterval(this.t); this.setState({ secs: Math.max(0, n) }); }, 1000); },
    next: () => { clearInterval(this.t); this.setState({ step: 3 }); },
    check: () => (s.a.trim().toLowerCase() === 'meadow' && s.b.trim().toLowerCase() === 'cobalt') ? this.setState({ step: 4 }) : this.setState({ bad: true }),
    restart: () => this.setState({ step: 1, a: '', b: '', bad: false })
  };
}

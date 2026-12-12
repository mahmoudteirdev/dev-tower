constructor(props) { super(props); this.state = { tab: 'Sign in', step: 0 }; }
renderVals() {
  const s = this.state;
  return {
    tabs: ['Sign in', 'Create account'].map((label) => ({ label, on: s.tab === label ? 'is-active' : '', sel: s.tab === label ? 'true' : 'false', pick: () => this.setState({ tab: label, step: 0 }) })),
    isIn: s.tab === 'Sign in', isUp: s.tab === 'Create account',
    needTotp: s.step === 1, passkeyLabel: s.step === 1 ? 'Passkey verified' : 'Sign in with Passkey',
    passkey: () => this.setState({ step: 1 })
  };
}

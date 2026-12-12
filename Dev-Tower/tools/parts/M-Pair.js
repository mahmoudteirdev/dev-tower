constructor(props) { super(props); this.state = { st: 'scan', tries: 0 }; }
renderVals() {
  const s = this.state.st, noBio = !!this.props.noBiometrics;
  return {
    scanning: s === 'scan', matched: s === 'match', done: s === 'done', expired: s === 'expired', noBio,
    frame: s === 'scan' ? '#ffffff' : s === 'expired' ? 'var(--warn)' : 'var(--ok)',
    status: { scan: 'Looking for a pairing code… codes expire after 120 s.', expired: 'Code expired 2 min ago.', match: 'Code found · expires in 94 s', done: 'Paired. This phone is listed in Settings › Security on the web.' }[s],
    benefit: noBio ? 'This phone has no Face ID or Touch ID, so the vault will unlock with your device passcode plus a 2FA code.' : 'This phone gets Pulse, alerts, Face ID vault unlock and remote backups. Values stay masked.',
    confirmLabel: noBio ? 'Confirm with passcode + code' : 'Confirm with Face ID',
    simulate: () => this.setState({ st: this.props.codeExpired && this.state.tries === 0 ? 'expired' : 'match', tries: this.state.tries + 1 }),
    rescan: () => this.setState({ st: 'scan' }),
    confirm: () => this.setState({ st: 'done' })
  };
}

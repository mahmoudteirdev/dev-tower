constructor(props) { super(props); this.state = { on: { leaks: true, backups: true, drift: false, digest: true }, unpair: false }; }
renderVals() {
  const s = this.state;
  const T = [['leaks', 'Leaks and shared hosts', 'Always immediate'], ['backups', 'Failed backups', 'Immediate'], ['drift', 'Env drift', 'Can wait for the digest'], ['digest', 'Daily digest', '08:30 your time']];
  return {
    toggles: T.map(([k, label, help]) => ({ label, help, aria: s.on[k] ? 'true' : 'false', bg: s.on[k] ? 'var(--beacon)' : 'var(--surface-sunken)', x: s.on[k] ? '24px' : '3px', toggle: () => { this.setState({ on: { ...s.on, [k]: !s.on[k] } }); } })),
    unpairLabel: s.unpair ? 'Tap again to unpair · signs out now' : 'Unpair this phone',
    unpair: () => this.setState({ unpair: !s.unpair })
  };
}

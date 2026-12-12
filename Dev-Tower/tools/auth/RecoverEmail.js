constructor(props) { super(props); this.state = { cancelled: false }; }
renderVals() {
  const ready = this.props.stage === 'Ready';
  const S = [
    ['Request received', 'From Hebron, PS · Chrome on macOS', 'done'],
    ['Confirm from your email', 'mahmoud@dev.example · confirmed', 'done'],
    ['Confirm from your backup email', 'm•••@proton.me · ' + (ready ? 'confirmed' : 'waiting'), ready ? 'done' : 'now'],
    ['72-hour wait', ready ? 'Finished' : 'Started 0 h 48 min ago', ready ? 'done' : 'now']
  ];
  return {
    waiting: !ready && !this.state.cancelled, ready,
    steps: S.map(([name, help, st], i) => ({ name, help, mark: st === 'done' ? '✓' : String(i + 1), cls: st === 'done' ? 'is-done' : 'is-current', badge: st === 'done' ? 'dt-badge-ok' : 'dt-badge-vault', state: st === 'done' ? 'DONE' : 'WAITING' })),
    cancelLabel: this.state.cancelled ? 'Cancelled' : 'Cancel recovery', cancel: () => this.setState({ cancelled: true })
  };
}

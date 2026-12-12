constructor(props) { super(props); this.state = { drive: 'expired', s3: 'idle', sched: 'Nightly', keep: '30 days' }; }
renderVals() {
  const s = this.state;
  return {
    driveExpired: s.drive !== 'ok', driveBadge: s.drive === 'ok' ? 'dt-badge-ok' : 'dt-badge-danger', driveStatus: s.drive === 'ok' ? 'CONNECTED' : 'EXPIRED',
    reconnectLabel: s.drive === 'busy' ? 'Waiting for Google…' : 'Reconnect Google Drive',
    reconnect: () => { if (s.drive === 'busy') return; this.setState({ drive: 'busy' }); setTimeout(() => this.setState({ drive: 'ok' }), 1500); },
    s3Test: s.s3 === 'idle' ? 'Passed 2 h ago' : s.s3 === 'busy' ? 'Uploading 1 KiB test file…' : 'Passed just now · read back and verified',
    testS3: () => { this.setState({ s3: 'busy' }); setTimeout(() => this.setState({ s3: 'done' }), 1200); },
    sched: ['Hourly', 'Nightly', 'Weekly'].map((label) => ({ label, on: s.sched === label ? 'is-on' : '', pick: () => this.setState({ sched: label }) })),
    keep: ['7 days', '30 days', '90 days'].map((label) => ({ label, on: s.keep === label ? 'is-on' : '', pick: () => this.setState({ keep: label }) }))
  };
}

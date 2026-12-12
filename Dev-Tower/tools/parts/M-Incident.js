constructor(props) { super(props); this.state = { st: 'open', acked: false }; }
renderVals() {
  const s = this.state;
  const tl = [['02:00', 'Backup started'], ['02:03', 'Encrypted · 3.1 GiB · sha256:c41e…7a3f'], ['02:04', 'AWS S3 upload verified'], ['02:05', 'Google Drive 403 · alert sent']];
  if (s.acked) tl.push(['now', 'Acknowledged by you']);
  if (s.st === 'done') tl.push(['now', 'Drive upload retried and verified']);
  return {
    open: s.st !== 'done', badge: s.st === 'done' ? 'dt-badge-ok' : 'dt-badge-danger', stateLabel: s.st === 'done' ? 'RESOLVED' : 'OPEN',
    driveCls: s.st === 'done' ? 'is-done' : 'is-failed', driveLabel: s.st === 'done' ? 'Drive ✓' : 'Drive ✕',
    timeline: tl.map(([at, what]) => ({ at, what })),
    retryLabel: s.st === 'busy' ? 'Retrying…' : 'Retry Drive upload',
    retry: () => { if (s.st !== 'open') return; this.setState({ st: 'busy' }); setTimeout(() => this.setState({ st: 'done' }), 1400); },
    ackLabel: s.acked ? 'Acknowledged' : 'Acknowledge', ack: () => this.setState({ acked: true })
  };
}

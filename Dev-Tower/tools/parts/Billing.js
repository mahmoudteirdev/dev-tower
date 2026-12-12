constructor(props) { super(props); this.state = { down: false }; }
renderVals() {
  const st = this.props.state || 'Paid up';
  const failed = st === 'Payment failed', trial = st === 'Trial ending';
  const inv = [
    { date: 'Dec 9, 2026', what: 'Studio · Dec 9 – Jan 8', amt: '$29.00', status: failed ? 'FAILED' : 'PAID', cls: failed ? 'dt-badge-danger' : 'dt-badge-ok' },
    { date: 'Nov 9, 2026', what: 'Studio · Nov 9 – Dec 8', amt: '$29.00', status: 'PAID', cls: 'dt-badge-ok' },
    { date: 'Oct 9, 2026', what: 'Studio + 1 seat, prorated', amt: '$33.10', status: 'PAID', cls: 'dt-badge-ok' },
    { date: 'Sep 9, 2026', what: 'Pro → Studio upgrade', amt: '$17.00', status: 'PAID', cls: 'dt-badge-ok' },
    { date: 'Aug 9, 2026', what: 'Pro · Aug 9 – Sep 8', amt: '$12.00', status: 'PAID', cls: 'dt-badge-ok' }
  ];
  const u = (what, val, pct) => ({ what, val, pct: String(pct), color: pct >= 90 ? 'var(--warn)' : 'var(--beacon)' });
  return {
    trial: trial, failed: failed,
    planBadge: trial ? 'TRIAL · 3 DAYS LEFT' : failed ? 'PAYMENT DUE' : 'ACTIVE', planBadgeCls: trial ? 'dt-badge-vault' : failed ? 'dt-badge-danger' : 'dt-badge-ok',
    renew: trial ? 'Trial started Nov 25. No card on file yet.' : failed ? 'Payment for Dec 9 is overdue. Retrying Dec 11.' : 'Renews Jan 9, 2027 for $29.00 on the Visa ending 4242.',
    usage: [u('Seats', '2 of 3', 67), u('Client workspaces', '2 · no limit', 20), u('Projects', '9 · no limit', 30), u('Restore drills', 'weekly · 4 of 4 passed', 100)].map((x, i) => i === 3 ? { ...x, color: 'var(--ok)' } : x),
    invoices: trial ? [] : inv, noInvoices: trial,
    down: this.state.down, askDown: () => this.setState({ down: true }), keep: () => this.setState({ down: false })
  };
}
